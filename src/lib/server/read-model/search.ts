import { LOCALES, type Locale } from '../../contracts/locales.ts';
import {
	CLASSIFICATION_KINDS,
	type AcquisitionMethod,
	type WebItem,
	type WebProjection
} from '../../contracts/web.ts';
import type { Conditions } from '../../search-address.ts';

export type ItemQuery = Conditions & { locale: Locale; offset: number; limit: number };
export type ItemHit = {
	id: string;
	/** The name that was found, if it is not the one the reader sees. */
	match: { locale: Locale; text: string } | null;
	/** Another item has the same name in this language. */
	twin: boolean;
};
export type Category = {
	/** The same in every release as long as the name is the same. A label number is not. */
	key: string;
	kind: WebItem['classification'][number]['kind'];
	label: number;
};
/**
 * The search as the pages see it. A database can take the place of the index in memory: it has to
 * keep the order (exact, beginning, part, then ID) and to answer from one release.
 */
export interface ItemSearch {
	/** `total` counts all hits. The order is complete, so offsets neither repeat nor skip an item. */
	find(query: ItemQuery): Promise<{ total: number; hits: ItemHit[] }>;
	categories(): Promise<Category[]>;
}

/** Printable ASCII with single spaces inside. */
const PLAIN = /^[!-~]+(?: [!-~]+)*$/;

/**
 * The form in which names are compared; it is never shown. Only widths, compatibility forms, case and
 * spaces are made equal, as Unicode defines them. No accents are removed and no readings are guessed.
 */
export function searchKey(text: string, locale?: Locale): string {
	// Most names: nothing but case can differ.
	if (locale !== 'tr' && PLAIN.test(text)) return text.toLowerCase();
	const compatible = text.normalize('NFKC');
	// Turkish has two letters i. Lower case by the general rule would mix them up.
	const cased = locale === 'tr' ? compatible.replaceAll('İ', 'i').replaceAll('I', 'ı') : compatible;
	return cased
		.toLowerCase()
		.replaceAll('ß', 'ss')
		.replaceAll('ς', 'σ')
		.normalize('NFKC')
		.replace(/[\p{Cc}\s]+/gu, ' ')
		.trim();
}

type Name = { locale: Locale; text: string; key: string };
type Entry = {
	id: string;
	/** Every name of the item, one of each spelling. */
	names: Name[];
	/** All keys, one per line: most items are ruled out by one look. */
	keys: string;
	categories: Set<string>;
	methods: Set<AcquisitionMethod>;
};
type Shown = Name & { twin: boolean };

const NOT_FOUND = 3;
/** 0: the whole name, 1: its beginning, 2: a part of it. */
function rank(name: string, wanted: string): number {
	const at = name.indexOf(wanted);
	return at < 0 ? NOT_FOUND : at > 0 ? 2 : name.length === wanted.length ? 0 : 1;
}

function categoriesOf({ entities, labels }: Pick<WebProjection, 'entities' | 'labels'>) {
	const texts = new Map<number, Map<Locale, string>>();
	for (const { label, locale, text } of labels) {
		const known = texts.get(label) ?? new Map<Locale, string>();
		texts.set(label, known.set(locale, text));
	}
	const slug = (text: string | undefined) => (text === undefined ? '' : searchKey(text).replaceAll(' ', '-'));
	const found = new Map<string, Omit<Category, 'key'>>();
	for (const e of entities)
		if (e.type === 'item')
			for (const { kind, label } of e.classification)
				if (label.state === 'resolved' && texts.has(label.label))
					found.set(`${kind}|${label.label}`, { kind, label: label.label });
	const namedAlike = Map.groupBy(found.values(), ({ kind, label }) => {
		const words = texts.get(label)!;
		return `${kind}:${slug(words.get('en') ?? LOCALES.map((l) => words.get(l)).find((t) => t !== undefined))}`;
	});
	const keys = new Map<string, string>();
	for (const [key, group] of namedAlike)
		for (const { kind, label } of group)
			// Two of one kind with the same name are told apart by their name in another language.
			keys.set(`${kind}|${label}`, group.length > 1 ? `${key}~${slug(texts.get(label)!.get('ja'))}` : key);
	return { found, keys };
}

/** Reads all names once. Only what the projection has as a name can be found, so no withheld text. */
export function createItemSearch(
	projection: Pick<WebProjection, 'entities' | 'texts' | 'labels'>
): ItemSearch {
	const names = new Map<string, Map<Locale, Name>>();
	for (const { ref, part, field, locale, text } of projection.texts) {
		if (ref.type !== 'item' || field !== 'name' || part !== null) continue;
		const name = { locale, text, key: searchKey(text, locale) };
		const known = names.get(ref.id);
		if (known) known.set(locale, name);
		else names.set(ref.id, new Map([[locale, name]]));
	}
	const { found, keys } = categoriesOf(projection);
	const entries: Entry[] = [];
	for (const e of projection.entities) {
		const own = e.type === 'item' && names.get(e.id);
		if (!own) continue;
		const spellings = new Map<string, Name>();
		for (const locale of LOCALES) {
			const name = own.get(locale);
			if (!name) continue;
			// Turkish names are compared by a rule of their own, so they are never merged.
			const spelling = `${locale === 'tr' ? 'tr' : ''}|${name.key}`;
			if (name.key && !spellings.has(spelling)) spellings.set(spelling, name);
		}
		if (spellings.size === 0) continue;
		entries.push({
			id: e.id,
			names: [...spellings.values()],
			keys: Array.from(spellings.values(), (n) => n.key).join('\n'),
			categories: new Set(
				e.classification.flatMap(({ kind, label }) =>
					label.state === 'resolved' ? (keys.get(`${kind}|${label.label}`) ?? []) : []
				)
			),
			methods: new Set(e.acquisition.map((a) => a.method))
		});
	}
	entries.sort((a, b) => Number(a.id) - Number(b.id));

	/** What a reader of a language sees: that language, else English, else Japanese, as on every page. */
	const shownIn = new Map<Locale, Map<string, Shown>>();
	const shown = (locale: Locale) => {
		let result = shownIn.get(locale);
		if (result) return result;
		result = new Map();
		const first = new Map<string, Shown>();
		for (const { id } of entries) {
			const own = names.get(id)!;
			const name = own.get(locale) ?? own.get('en') ?? own.get('ja');
			// An item without a name to show is on no list of names.
			if (!name) continue;
			const other = first.get(name.key);
			if (other) other.twin = true;
			const mine = { ...name, twin: other !== undefined };
			if (!other) first.set(name.key, mine);
			result.set(id, mine);
		}
		shownIn.set(locale, result);
		return result;
	};

	const categories = [...found]
		.map(([id, category]) => ({ key: keys.get(id)!, ...category }))
		.filter(({ key }, i, all) => all.findIndex((c) => c.key === key) === i)
		.sort((a, b) => CLASSIFICATION_KINDS.indexOf(a.kind) - CLASSIFICATION_KINDS.indexOf(b.kind) || a.label - b.label);

	const find = ({ text, categories: wanted, method, locale, offset, limit }: ItemQuery) => {
		const key = searchKey(text);
		const turkish = searchKey(text, 'tr');
		const rankOf = (name: Name) => rank(name.key, name.locale === 'tr' ? turkish : key);
		const visible = shown(locale);
		const ranked: { entry: Entry; name: Name }[][] = [[], [], []];
		for (const entry of entries) {
			if (key !== '' && !entry.keys.includes(key) && !entry.keys.includes(turkish)) continue;
			if (method && !entry.methods.has(method)) continue;
			if (!wanted.every((c) => entry.categories.has(c))) continue;
			const seen = visible.get(entry.id);
			if (!seen) continue;
			let best = key === '' ? 0 : NOT_FOUND;
			let name = entry.names[0]!;
			if (key !== '')
				for (const n of entry.names) {
					const r = rankOf(n);
					if (r < best) {
						best = r;
						name = n;
					}
					if (best === 0) break;
				}
			if (best < NOT_FOUND) ranked[best]!.push({ entry, name });
		}
		const all = ranked.flat();
		return {
			total: all.length,
			hits: all.slice(offset, offset + limit).map(({ entry, name }): ItemHit => {
				const seen = visible.get(entry.id)!;
				// Of equally good names the one the reader sees is the match.
				const same = key === '' || rankOf(seen) === rankOf(name);
				return { id: entry.id, match: same ? null : { locale: name.locale, text: name.text }, twin: seen.twin };
			})
		};
	};
	return {
		find: async (query) => find(query),
		categories: async () => categories
	};
}
