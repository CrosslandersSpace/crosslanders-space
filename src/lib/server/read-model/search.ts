import { languagesFor, LOCALES, type Locale } from '../../contracts/locales.ts';
import { isUnspaced, plainKey, searchKey } from '../../contracts/search-key.ts';
import {
	CLASSIFICATION_KINDS,
	ITEM_KINDS,
	type AcquisitionMethod,
	type EntityRef,
	type ItemKind,
	type LabelRow,
	type WebEntity,
	type WebItem,
	type WebProjection
} from '../../contracts/web.ts';
import { methodsOf } from '../../item-facts.ts';
import { SURFACES, type Surface } from '../../contracts/systems.ts';
import { candidatesIn, nearest, nearRule, type NearName, type NearQuery } from './near.ts';
import { namelessKeys } from './outline.ts';
import { notStated, notStatedKind, SEARCH_TYPES, type Conditions, type SearchType } from '../../search-address.ts';

/** Categories and the way to get something are conditions for items: nothing else meets them. */
export type NameQuery = Omit<Conditions, 'shop' | 'order'> & {
	/** `kind`: in the order of ITEM_KINDS, what has none last; within a kind as without an order. */
	order?: 'name' | 'kind';
	/** Only these items. */
	only?: readonly string[];
	types: readonly SearchType[];
	locale: Locale;
	offset: number;
	limit: number;
	/** Only which things are found, with `match` null and `twin` false: much less to look up for a long list of them. */
	bare?: boolean;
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
/** How many items of a kind can be found, and how many of them have each category, by its key, or none of a kind of categories that others have. */
export type KindCount = { kind: ItemKind; total: number; categories: Record<string, number> };
/** `labels`: `<kind>|<label>` of the categories of `count` items, without the label where it cannot be shown. `keys`: of `categoriesOf`. */
export function countKinds(items: Iterable<{ kind: ItemKind; labels: string[]; count: number }>, keys: Map<string, string>): KindCount[] {
	const found = new Map<ItemKind, KindCount>();
	/** How many say anything of a kind of categories. */
	const saysOf = new Map<ItemKind, Map<string, number>>();
	for (const { kind, labels, count } of items) {
		const one = found.get(kind) ?? { kind, total: 0, categories: {} };
		found.set(kind, one);
		one.total += count;
		for (const key of new Set(labels.flatMap((l) => keys.get(l) ?? []))) one.categories[key] = (one.categories[key] ?? 0) + count;
		const stated = saysOf.get(kind) ?? new Map<string, number>();
		saysOf.set(kind, stated);
		for (const of of new Set(labels.map((l) => l.slice(0, l.indexOf('|'))))) stated.set(of, (stated.get(of) ?? 0) + count);
	}
	for (const one of found.values()) for (const [of, count] of saysOf.get(one.kind)!) if (count < one.total) one.categories[notStated(of)] = one.total - count;
	return ITEM_KINDS.flatMap((kind) => found.get(kind) ?? []);
}
export type Found = { total: number; hits: NameHit[] };
/**
 * The search as the pages see it. A database can take the place of the index in memory: it has to
 * keep the order (`placeOf`, then ID; or the key of the name that the reader sees, by code points, then ID). What has no name in any language comes after the names, if there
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
	/** Names that are written nearly like a text that finds nothing. They are no results. */
	near(query: NearQuery): Promise<NearName[]>;
	/** Of the items. */
	categories(): Promise<Category[]>;
	/** Of the items, in the order of the catalog. None: the release does not say what they are. */
	kinds(): Promise<KindCount[]>;
	/** On which the game client places some item. None: nobody read that for this release. */
	sides(): Promise<Surface[]>;
	/** Whether the release has settings by which some item takes a dye. */
	dyes(): Promise<boolean>;
}

/** How well a name fits: it is the text, begins with it, has it at the beginning of a word, or somewhere. */
const FITS = ['whole', 'beginning', 'word', 'part'] as const;
/**
 * The order of the results, for each of FITS: by the name that the reader sees, by an English one, by one of
 * another language. A part of a word is last: most of them have nothing to do with the text.
 */
export const PLACES = [0, 1, 2, 3, 5, 7, 4, 6, 8, 9, 10, 11] as const;
/** What stands between words, so that `Lamp` begins a word in `Night-Lamp`. */
export const BETWEEN_WORDS = `-'"(),.:;!?/&+~[]`;

export type Name = { locale: Locale; text: string; key: string };
/** What can be found, with what it can be narrowed by. */
export type Entry = {
	ref: NameHit['ref'];
	categories: Set<string>;
	/** The kinds of categories of which it has any, also one that cannot be shown. */
	stated: Set<string>;
	methods: Set<AcquisitionMethod>;
	uses: Set<string>;
	kind: ItemKind | null;
	sides: Set<Surface>;
	dyed: boolean;
	/** Its name, or the one of what a recipe makes, is not for readers. */
	withheld: boolean;
};
/** The names of an entry, or those of what a recipe makes. None: it is found by its number. */
export type Own = {
	names: Map<Locale, Name>;
	/** All keys: one look tells whether any of them can fit. A key has no line ends, so nothing reaches over two. */
	keys: string;
};
type Searched = Extract<WebEntity, { type: SearchType }>;
const isSearched = (e: WebEntity): e is Searched => (SEARCH_TYPES as readonly string[]).includes(e.type);

const keyOf = ({ type, id }: EntityRef) => `${type}|${id}`;

/** The name that a reader sees. `key`: made when it is asked for. */
export type Shown = { locale: Locale; text: string; twin: boolean };

/** Without a name, but wanted: behind all that has one. */
export const BY_NUMBER = PLACES.length;

const spaced = (key: string) => [...key].map((c) => (BETWEEN_WORDS.includes(c) ? ' ' : c)).join('');
/** The place of a name that has the text in it. `seen`: it is the one that the reader sees. */
function placeOf({ key, locale }: Name, wanted: string, seen: boolean): number {
	const fits: (typeof FITS)[number] =
		key === wanted ? 'whole' : key.startsWith(wanted) ? 'beginning' : isUnspaced(wanted) || spaced(key).includes(` ${spaced(wanted)}`) ? 'word' : 'part';
	return PLACES[FITS.indexOf(fits) * 3 + (seen ? 0 : locale === 'en' ? 1 : 2)]!;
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
	const slug = (text: string | undefined) => (text === undefined ? '' : plainKey(text).replaceAll(' ', '-'));
	const found = new Map<string, Omit<Category, 'key'>>();
	const unnamed: { group: string; label: number; id: string }[] = [];
	for (const { kind, label, nameless, id } of used) {
		if (!nameless && !texts.has(label)) continue;
		found.set(`${kind}|${label}`, { kind, label, nameless });
		if (nameless) unnamed.push({ group: kind, label, id });
	}
	const named = [...found.values()].filter((c) => !c.nameless).sort((a, b) => a.label - b.label);
	/** The game divides the year in several ways. A season that has the same name in some language is one choice, also where another language has two words. */
	const firstOf = ({ kind, label }: (typeof named)[number]) =>
		kind !== 'season' ? label : named.find((o) => o.kind === kind && [...texts.get(o.label)!].some(([locale, text]) => texts.get(label)!.get(locale) === text))!.label;
	const namedAlike = Map.groupBy(named, (one) => {
		const { kind } = one;
		const words = texts.get(firstOf(one))!;
		return `${kind}:${slug(words.get('en') ?? LOCALES.map((l) => words.get(l)).find((t) => t !== undefined))}`;
	});
	const keys = namelessKeys(unnamed);
	for (const [key, group] of namedAlike)
		for (const { kind, label } of group) {
			// Two of one kind with the same name are told apart by their name in another language.
			const words = texts.get(label)!;
			const other = LOCALES.find((l) => l !== 'en' && words.has(l));
			keys.set(`${kind}|${label}`, group.length > 1 && kind !== 'season' ? `${key}~${slug(other && words.get(other))}` : key);
		}
	const categories = [...found]
		.map(([id, category]) => ({ key: keys.get(id)!, ...category }))
		.filter(({ key }, i, all) => all.findIndex((c) => c.key === key) === i)
		.sort((a, b) => CLASSIFICATION_KINDS.indexOf(a.kind) - CLASSIFICATION_KINDS.indexOf(b.kind) || Number(a.nameless) - Number(b.nameless) || a.label - b.label);
	return { categories, keys };
}

/** The sides that were read in the client. */
const sidesOf = (e: WebEntity) =>
	(e.type === 'item' ? (e.systems?.placement?.value ?? []) : []).flatMap((p) => (p.surfaceState === 'read_in_client' && p.surface ? p.surface : []));

/** Some setting has a place for a dye. What only is a dye takes none. */
export const takesDye = (e: WebEntity) =>
	e.type === 'item' &&
	(e.systems?.dye ?? []).some(({ dyeing: { value } }) => value && (value.accepts.length > 0 || value.accent.length > 0 || value.parts.some((p) => p.accepts.length > 0)));

/** By code points, as the store does it. `<` compares halves of characters. */
function byCodePoints(a: string, b: string): number {
	const [left, right] = [[...a], [...b]];
	const at = left.findIndex((c, i) => c !== right[i]);
	if (at < 0) return left.length - right.length;
	return at >= right.length ? 1 : left[at]!.codePointAt(0)! - right[at]!.codePointAt(0)!;
}

export type Entries = {
	/** In the order of their numbers. */
	entries: Entry[];
	/** By the entry: which thing has its names. A recipe has those of what it makes. */
	nameOf: Map<Entry, string>;
	categories: Category[];
	kinds: KindCount[];
};
/** What a search needs of a release besides the names. */
export function entriesOf(projection: Pick<WebProjection, 'entities' | 'labels'>): Entries {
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
	const nameOf = new Map<Entry, string>();
	for (const e of projection.entities) {
		if (!isSearched(e)) continue;
		const entry: Entry = {
			ref: { type: e.type, id: e.id },
			categories: new Set(
				(e.type === 'item' ? e.classification : []).flatMap(({ kind, label }) =>
					'label' in label ? (keys.get(`${kind}|${label.label}`) ?? []) : []
				)
			),
			stated: new Set((e.type === 'item' ? e.classification : []).map((c) => c.kind)),
			withheld: withheld.has(e.type === 'recipe' && e.output.state === 'resolved' ? e.output.ref.id : e.id),
			methods: new Set(e.type === 'item' ? methodsOf(e) : []),
			uses: new Set((e.type === 'item' ? e.uses : []).map((u) => u.use)),
			kind: (e.type === 'item' && e.kind) || null,
			sides: new Set(sidesOf(e)),
			dyed: takesDye(e)
		};
		entries.push(entry);
		if (e.type !== 'recipe') nameOf.set(entry, keyOf(e));
		else if (e.output.state === 'resolved') nameOf.set(entry, keyOf(e.output.ref));
	}
	entries.sort((a, b) => Number(a.ref.id) - Number(b.ref.id));
	const kinds = countKinds(
		projection.entities.flatMap((e) => (e.type === 'item' && e.kind && !withheld.has(e.id) ? { kind: e.kind, labels: e.classification.map(({ kind, label }) => `${kind}|${'label' in label ? label.label : ''}`), count: 1 } : [])),
		keys
	);
	return { entries, nameOf, categories, kinds };
}

/** What a reader sees of each entry that has a name, as on every page. */
export function shownOf(entries: Entry[], nameIn: (entry: Entry) => { locale: Locale; text: string } | undefined): Map<Entry, Shown> {
	const result = new Map<Entry, Shown>();
	const first = new Map<string, Shown>();
	for (const entry of entries) {
		const name = nameIn(entry);
		if (!name) continue;
		const alike = `${entry.ref.type}|${name.text}`;
		const other = first.get(alike);
		if (other) other.twin = true;
		const mine = { locale: name.locale, text: name.text, twin: other !== undefined };
		if (!other) first.set(alike, mine);
		result.set(entry, mine);
	}
	return result;
}

/** `ownOf`: all names of an entry that have the text in them, and any others; none if there is none with it. */
export function findIn(
	entries: Entry[],
	visible: Map<Entry, Shown>,
	ownOf: (entry: Entry) => Own | undefined,
	{ text, types, categories: wanted, method, kind, use, side, dyed, only, order, offset, limit, bare = false }: NameQuery
): Found {
	const key = searchKey(text);
	const ranked: { entry: Entry; name: Name | null }[][] = Array.from({ length: BY_NUMBER + 1 }, () => []);
	const these = only && new Set(only);
	for (const entry of entries) {
		if (!types.includes(entry.ref.type)) continue;
		if (these && !(entry.ref.type === 'item' && these.has(entry.ref.id))) continue;
		if (method && !entry.methods.has(method)) continue;
		if (kind && entry.kind !== kind) continue;
		if (use && !entry.uses.has(use)) continue;
		if (side && !entry.sides.has(side)) continue;
		if (dyed && !entry.dyed) continue;
		if (!wanted.every((c) => entry.categories.has(c) || (notStatedKind(c) !== null && !entry.stated.has(notStatedKind(c)!)))) continue;
		const seen = visible.get(entry);
		if (!seen) {
			if (!entry.withheld && (key === '' || key === entry.ref.id)) ranked[BY_NUMBER]!.push({ entry, name: null });
			continue;
		}
		if (key === '') {
			ranked[0]!.push({ entry, name: null });
			continue;
		}
		const own = ownOf(entry);
		if (!own?.keys.includes(key)) continue;
		let place: number = BY_NUMBER;
		let best: Name | null = null;
		for (const locale of LOCALES) {
			const name = own.names.get(locale);
			if (!name?.key.includes(key)) continue;
			const its = placeOf(name, key, name.locale === seen.locale);
			if (its < place) [place, best] = [its, name];
		}
		ranked[place]!.push({ entry, name: best!.locale === seen.locale ? null : best });
	}
	const nameless = ranked[BY_NUMBER]!;
	const byName = () =>
		ranked
			.slice(0, BY_NUMBER)
			.flat()
			.map((one) => ({ ...one, seen: searchKey(visible.get(one.entry)!.text) }))
			.sort((a, b) => byCodePoints(a.seen, b.seen) || Number(a.entry.ref.id) - Number(b.entry.ref.id));
	const kindOf = ({ entry }: { entry: Entry }) => (entry.kind ? ITEM_KINDS.indexOf(entry.kind) : ITEM_KINDS.length);
	const all = order === 'name' ? [...byName(), ...nameless] : order === 'kind' ? ranked.flat().sort((a, b) => kindOf(a) - kindOf(b)) : ranked.flat();
	return {
		total: all.length,
		hits: all.slice(offset, offset + limit).map(({ entry, name }): NameHit => ({
			ref: entry.ref,
			match: bare ? null : name && { locale: name.locale, text: name.text },
			twin: !bare && (visible.get(entry)?.twin ?? false)
		}))
	};
}

/** Reads all names once. Only what the projection has as a name can be found, so no withheld text. */
export function createNameSearch(
	projection: Pick<WebProjection, 'entities' | 'texts' | 'labels'>,
	release = 'sample'
): NameSearch {
	const names = new Map<string, Map<Locale, Name>>();
	for (const { ref, part, field, locale, text } of projection.texts) {
		if (field !== 'name' || part !== null) continue;
		const name = { locale, text, key: searchKey(text) };
		const known = names.get(keyOf(ref));
		if (known) known.set(locale, name);
		else names.set(keyOf(ref), new Map([[locale, name]]));
	}
	const { entries, nameOf, categories, kinds } = entriesOf(projection);
	const own = new Map(entries.flatMap((entry): [Entry, Own][] => {
		const all = names.get(nameOf.get(entry) ?? '');
		return all ? [[entry, { names: all, keys: [...all.values()].map((n) => n.key).join('\n') }]] : [];
	}));

	const shownIn = new Map<Locale, Map<Entry, Shown>>();
	const shown = (locale: Locale) => {
		let result = shownIn.get(locale);
		if (!result) shownIn.set(locale, (result = shownOf(entries, (entry) => languagesFor(locale).flatMap((l) => own.get(entry)?.names.get(l) ?? [])[0])));
		return result;
	};
	const near = async ({ text, types, ...where }: NearQuery): Promise<NearName[]> => {
		const rule = nearRule(searchKey(text));
		if (!rule) return [];
		// Each thing once, although a recipe has the name of what it makes.
		const things = new Set(entries.flatMap((e) => (types.includes(e.ref.type) ? (nameOf.get(e) ?? []) : [])));
		const all = [...things].flatMap((key) => [...(names.get(key)?.values() ?? [])].map((n) => ({ ...n, id: key.slice(key.indexOf('|') + 1) })));
		return nearest(candidatesIn(all, rule), rule, where);
	};
	return {
		release,
		find: async (query) => findIn(entries, shown(query.locale), (entry) => own.get(entry), query),
		near,
		categories: async () => categories,
		kinds: async () => kinds,
		sides: async () => sidesIn(entries),
		dyes: async () => entries.some((e) => e.dyed)
	};
}
export const sidesIn = (entries: Entry[]) => SURFACES.filter((s) => entries.some((e) => e.sides.has(s)));
