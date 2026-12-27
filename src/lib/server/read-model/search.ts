import { languagesFor, LOCALES, type Locale } from '../../contracts/locales.ts';
import { searchKey } from '../../contracts/search-key.ts';
import {
	CLASSIFICATION_KINDS,
	type AcquisitionMethod,
	type EntityRef,
	type LabelRow,
	type WebEntity,
	type WebItem,
	type WebProjection
} from '../../contracts/web.ts';
import { namelessKeys } from './outline.ts';
import { SEARCH_TYPES, type Conditions, type SearchType } from '../../search-address.ts';

/** Categories and the way to get something are conditions for items: nothing else meets them. */
export type NameQuery = Conditions & {
	types: readonly SearchType[];
	locale: Locale;
	offset: number;
	limit: number;
};
export type NameHit = {
	ref: EntityRef & { type: SearchType };
	/** The name that was found, if it is not the one the reader sees. */
	match: { locale: Locale; text: string } | null;
	/** Another one of the same type has the same name in this language. */
	twin: boolean;
};
export type Category = {
	/** The same in every release as long as the name is the same. A label number is not. */
	key: string;
	kind: WebItem['classification'][number]['kind'];
	label: number;
	/** It has no name in any language. */
	nameless: boolean;
};
/** `id`: the lowest of the items that have it. */
export type UsedCategory = Omit<Category, 'key'> & { id: string };
export type Found = { total: number; hits: NameHit[] };
/**
 * The search as the pages see it. A database can take the place of the index in memory: it has to
 * keep the order (exact, beginning, part, then ID). What has no name in any language comes after the names, if there
 * is no text or if the text is its number. A name that is not for readers finds nothing, and neither does its number.
 */
export interface NameSearch {
	/** The one release of all answers. Only good to tell whether two searches are in the same one. */
	readonly release: string;
	/**
	 * `total` counts all hits. The order is complete, because no two types share an ID, so offsets
	 * neither repeat nor skip anything within one release. A recipe has no name of its own: it is found by its product.
	 */
	find(query: NameQuery): Promise<Found>;
	/** Of the items. */
	categories(): Promise<Category[]>;
}

type Name = { locale: Locale; text: string; key: string };
type Entry = {
	ref: NameHit['ref'];
	/** Every name, one of each spelling. None: it is found by its number. */
	names: Name[];
	own: Map<Locale, Name>;
	/** The keys, each between line ends: one look tells how well the best of them fits. */
	keys: string;
	turkish: string;
	categories: Set<string>;
	methods: Set<AcquisitionMethod>;
	/** Its name, or the one of what a recipe makes, is not for readers. */
	withheld: boolean;
};
type Searched = Extract<WebEntity, { type: SearchType }>;
const isSearched = (e: WebEntity): e is Searched => (SEARCH_TYPES as readonly string[]).includes(e.type);

const keyOf = ({ type, id }: EntityRef) => `${type}|${id}`;

type Shown = Name & { twin: boolean };

const NOT_FOUND = 4;
/** Without a name, but wanted. */
const BY_NUMBER = 3;
/** A key has no line ends, so it never reaches over two of them. */
const lines = (names: Name[]) => `\n${names.map((n) => n.key).join('\n')}\n`;
/** The best in these lines. 0: a whole name, 1: the beginning of one, 2: a part of one. */
function rank(keys: string, wanted: string): number {
	if (!keys.includes(wanted)) return NOT_FOUND;
	if (!keys.includes(`\n${wanted}`)) return 2;
	return keys.includes(`\n${wanted}\n`) ? 0 : 1;
}

/**
 * The categories in the order they are offered, and the key of each `<kind>|<label>`. `used` has the
 * categories of the items in the order of the export, as often as they come.
 */
export function categoriesOf(used: Iterable<UsedCategory>, labels: LabelRow[]) {
	const texts = new Map<number, Map<Locale, string>>();
	for (const { label, locale, text } of labels) {
		const known = texts.get(label) ?? new Map<Locale, string>();
		texts.set(label, known.set(locale, text));
	}
	const slug = (text: string | undefined) => (text === undefined ? '' : searchKey(text).replaceAll(' ', '-'));
	const found = new Map<string, Omit<Category, 'key'>>();
	const unnamed: { group: string; label: number; id: string }[] = [];
	for (const { kind, label, nameless, id } of used) {
		if (!nameless && !texts.has(label)) continue;
		found.set(`${kind}|${label}`, { kind, label, nameless });
		if (nameless) unnamed.push({ group: kind, label, id });
	}
	const namedAlike = Map.groupBy([...found.values()].filter((c) => !c.nameless), ({ kind, label }) => {
		const words = texts.get(label)!;
		return `${kind}:${slug(words.get('en') ?? LOCALES.map((l) => words.get(l)).find((t) => t !== undefined))}`;
	});
	const keys = namelessKeys(unnamed);
	for (const [key, group] of namedAlike)
		for (const { kind, label } of group) {
			// Two of one kind with the same name are told apart by their name in another language.
			const words = texts.get(label)!;
			const other = LOCALES.find((l) => l !== 'en' && words.has(l));
			keys.set(`${kind}|${label}`, group.length > 1 ? `${key}~${slug(other && words.get(other))}` : key);
		}
	const categories = [...found]
		.map(([id, category]) => ({ key: keys.get(id)!, ...category }))
		.filter(({ key }, i, all) => all.findIndex((c) => c.key === key) === i)
		.sort((a, b) => CLASSIFICATION_KINDS.indexOf(a.kind) - CLASSIFICATION_KINDS.indexOf(b.kind) || Number(a.nameless) - Number(b.nameless) || a.label - b.label);
	return { categories, keys };
}

/** Reads all names once. Only what the projection has as a name can be found, so no withheld text. */
export function createNameSearch(
	projection: Pick<WebProjection, 'entities' | 'texts' | 'labels'>,
	release = 'sample'
): NameSearch {
	const names = new Map<string, Map<Locale, Name>>();
	for (const { ref, part, field, locale, text } of projection.texts) {
		if (field !== 'name' || part !== null) continue;
		const name = { locale, text, key: searchKey(text, locale) };
		const known = names.get(keyOf(ref));
		if (known) known.set(locale, name);
		else names.set(keyOf(ref), new Map([[locale, name]]));
	}
	const namesOf = (e: Searched) =>
		names.get(e.type !== 'recipe' ? keyOf(e) : e.output.state === 'resolved' ? keyOf(e.output.ref) : '');
	const { categories, keys } = categoriesOf(
		projection.entities.flatMap((e) =>
			e.type === 'item'
				? e.classification.flatMap(({ kind, label }) =>
						'label' in label ? { kind, label: label.label, nameless: label.state === 'no_text', id: e.id } : []
					)
				: []
		),
		projection.labels
	);
	const withheld = new Set(projection.entities.flatMap((e) => (e.nameWithheld ? e.id : [])));
	const entries: Entry[] = [];
	for (const e of projection.entities) {
		if (!isSearched(e)) continue;
		const own = namesOf(e) ?? new Map<Locale, Name>();
		const spellings = new Map<string, Name>();
		for (const locale of LOCALES) {
			const name = own.get(locale);
			if (!name) continue;
			// Turkish names are compared by a rule of their own, so they are never merged.
			const spelling = `${locale === 'tr' ? 'tr' : ''}|${name.key}`;
			if (name.key && !spellings.has(spelling)) spellings.set(spelling, name);
		}
		entries.push({
			ref: { type: e.type, id: e.id },
			own,
			names: [...spellings.values()],
			keys: lines([...spellings.values()].filter((n) => n.locale !== 'tr')),
			turkish: lines([...spellings.values()].filter((n) => n.locale === 'tr')),
			categories: new Set(
				(e.type === 'item' ? e.classification : []).flatMap(({ kind, label }) =>
					'label' in label ? (keys.get(`${kind}|${label.label}`) ?? []) : []
				)
			),
			withheld: withheld.has(e.type === 'recipe' && e.output.state === 'resolved' ? e.output.ref.id : e.id),
			methods: new Set((e.type === 'item' ? e.acquisition : []).map((a) => a.method))
		});
	}
	entries.sort((a, b) => Number(a.ref.id) - Number(b.ref.id));

	/** What a reader of a language sees, as on every page. */
	const shownIn = new Map<Locale, Map<Entry, Shown>>();
	const shown = (locale: Locale) => {
		let result = shownIn.get(locale);
		if (result) return result;
		result = new Map();
		const first = new Map<string, Shown>();
		for (const entry of entries) {
			const { ref, own } = entry;
			const name = languagesFor(locale).flatMap((l) => own.get(l) ?? [])[0];
			if (!name) continue;
			const alike = `${ref.type}|${name.key}`;
			const other = first.get(alike);
			if (other) other.twin = true;
			const mine = { ...name, twin: other !== undefined };
			if (!other) first.set(alike, mine);
			result.set(entry, mine);
		}
		shownIn.set(locale, result);
		return result;
	};

	const find = ({ text, types, categories: wanted, method, locale, offset, limit }: NameQuery) => {
		const key = searchKey(text);
		// Names in Turkish are compared by the Turkish key, all others by the general one.
		const turkish = searchKey(text, 'tr');
		const rankOf = (name: Name) => rank(lines([name]), name.locale === 'tr' ? turkish : key);
		const visible = shown(locale);
		const ranked: Entry[][] = [[], [], [], []];
		for (const entry of entries) {
			if (!types.includes(entry.ref.type)) continue;
			if (method && !entry.methods.has(method)) continue;
			if (!wanted.every((c) => entry.categories.has(c))) continue;
			const best = !visible.has(entry)
				? !entry.withheld && (key === '' || key === entry.ref.id)
					? BY_NUMBER
					: NOT_FOUND
				: key === ''
					? 0
					: Math.min(rank(entry.keys, key), rank(entry.turkish, turkish));
			ranked[best]?.push(entry);
		}
		const all = ranked.flat();
		return {
			total: all.length,
			hits: all.slice(offset, offset + limit).map((entry): NameHit => {
				const seen = visible.get(entry);
				if (!seen) return { ref: entry.ref, match: null, twin: false };
				const best = key === '' ? NOT_FOUND : Math.min(...entry.names.map(rankOf));
				// Of equally good names the one the reader sees is the match.
				const name = best < rankOf(seen) ? entry.names.find((n) => rankOf(n) === best) : undefined;
				return { ref: entry.ref, match: name ? { locale: name.locale, text: name.text } : null, twin: seen.twin };
			})
		};
	};
	return {
		release,
		find: async (query) => find(query),
		categories: async () => categories
	};
}
