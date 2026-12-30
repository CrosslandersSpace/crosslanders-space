import { languagesFor, LOCALES, type Locale } from '../contracts/locales.ts';
import { isUnspaced, searchKey } from '../contracts/search-key.ts';
import type { Surface } from '../contracts/systems.ts';
import type { EntityRef, KindRow, LabelRow, TextRow, WebEntity, WebProjection } from '../contracts/web.ts';
import type { EntityFacts, PageSource, ResultFacts, WordsWanted } from '../server/read-model/source.ts';
import { SEARCH_TYPES } from '../search-address.ts';
import { entityKey, inLocale } from '../server/read-model/lists.ts';
import { candidatesIn, loose, nearest, nearRule } from '../server/read-model/near.ts';
import { entityFactsOf, resultFactsOf } from '../server/read-model/memory.ts';
import { entriesOf, findIn, shownOf, sidesIn, type Category, type Entry, type KindCount, type Name, type NameSearch, type Own } from '../server/read-model/search.ts';

/**
 * The search in small files, for who opens the site with one. What all searches need is short; the names are cut by
 * pairs of neighbouring characters, so that one search asks for one of these files, whatever its language. The rules
 * of the search stay those of `search.ts`: only what cannot fit is left out before.
 */

/** So many files that most are far smaller than a picture, and a deployment still has room for them. */
export const PARTS = 2500;

/** What a result says of a thing besides its name. `held`: its own name is not for readers. */
type Line = Omit<ResultFacts, 'ref'> & Omit<EntityFacts, 'ref'> & { held: boolean };
/** `methods` are those of its line. `name`: which of `things` it is called by, -1 for none. */
type FiledEntry = Pick<Entry, 'ref' | 'kind' | 'dyed' | 'withheld'> & { name: number; line: Line } & { [Part in 'categories' | 'stated' | 'uses' | 'sides']: string[] };
/** Each value once, and for each row which of them it has. Packed, rows in this form are a tenth as long as one by one. */
type Column<T> = { values: T[]; rows: number[] };
const columnOf = <T>(all: T[]): Column<T> => {
	const known = new Map<string, number>();
	const values: T[] = [];
	const rows = all.map((value) => {
		const key = JSON.stringify(value);
		if (!known.has(key)) known.set(key, values.push(value) - 1);
		return known.get(key)!;
	});
	return { values, rows };
};
/** Numbers that grow are short as steps. */
const steps = (all: number[]) => all.map((n, i) => n - (all[i - 1] ?? 0));
const fromSteps = (all: number[]) => {
	let at = 0;
	return all.map((n) => (at += n));
};
/** The parts of an entry that vary together. */
const GROUPS = {
	what: ({ ref: { type }, kind, dyed, withheld, line: { errand, held } }: FiledEntry) => ({ type, kind, dyed, withheld, errand, held }),
	classes: ({ categories, stated, line }: FiledEntry) => ({ categories, stated, labels: line.categories }),
	ways: ({ line: { methods } }: FiledEntry) => ({ methods }),
	uses: ({ uses }: FiledEntry) => ({ uses }),
	sides: ({ sides }: FiledEntry) => ({ sides }),
	quest: ({ line: { quest } }: FiledEntry) => ({ quest }),
	output: ({ line: { output } }: FiledEntry) => ({ output })
};
type Groups = { [G in keyof typeof GROUPS]: Column<ReturnType<(typeof GROUPS)[G]>> };
/** What all searches need, whatever their language. */
export type SearchFile = {
	/** In steps, as `names`: which of `things` each is called by, -1 for none. */
	ids: number[];
	names: number[];
	groups: Groups;
	/** What has a name. */
	things: { ids: number[]; types: Column<EntityRef['type']> };
	categories: Category[];
	kinds: KindCount[];
	common: string[];
	/** How long each part is, so that the shortest is asked for. */
	lengths: number[];
};
/** The names that a reader of this language sees, one for each of `things`: `[text, language]` if it is another one. */
export type SeenFile = { names: (string | [string, number])[]; labels: LabelRow[]; kinds: KindRow[] };
/** A name, its key if that is more than the name in small letters, then pairs: a thing, and the languages in which it is called so, as bits. */
export type PartRow = [text: string, key: string | 0, ...number[]];

const lettersOf = (key: string) => [...loose(key)];
const isPair = (sign: string) => !sign.includes(' ');
const pairsIn = (letters: string[]) => letters.slice(1).map((c, i) => letters[i]! + c);
/**
 * Any of these will do for a search: each stands for all names with the key in them. A pair that very many names have
 * is `common`; where two of them follow one another their three letters are a sign too, which far fewer names have.
 * None: the key is too short.
 */
function signsFor(key: string, common: Map<string, number>): string[] {
	const letters = lettersOf(key);
	const pairs = pairsIn(letters);
	const signs = [...pairs.filter(isPair), ...pairs.slice(1).flatMap((pair, i) => (common.has(pairs[i]!) && common.has(pair) ? pairs[i]! + letters[i + 2]! : []))];
	return signs.length > 0 ? signs : letters.filter(isUnspaced);
}
/** By what the names with this key are cut: also by each single character where words have no spaces. */
const signsOf = (key: string, common: Map<string, number>) => new Set([...signsFor(key, common), ...lettersOf(key).filter(isUnspaced)]);
/** In more names than this a pair is common. */
export const COMMON = 1500;
/** A common pair has a file to itself, so that no rare one is in a long file. */
function partOf(sign: string, common: Map<string, number>): number {
	const own = common.get(sign);
	if (own !== undefined) return own;
	let hash = 2166136261;
	for (const c of sign) hash = Math.imul(hash ^ c.codePointAt(0)!, 16777619);
	return common.size + (((hash ^ (hash >>> 13)) >>> 0) % (PARTS - common.size));
}
const numbered = (pairs: string[]) => new Map(pairs.map((pair, i) => [pair, i]));

export function partsOf(projection: WebProjection, entities: WebEntity[], most = COMMON) {
	const { entries, nameOf, categories, kinds } = entriesOf({ entities, labels: projection.labels });
	const byKey = new Map(entities.map((e) => [entityKey(e), e]));
	const names = Map.groupBy(projection.texts.filter((t) => t.field === 'name' && t.part === null), (t) => entityKey(t.ref));
	const keys = [...new Set(nameOf.values())].filter((k) => names.has(k));
	const place = new Map(keys.map((k, i) => [k, i]));

	const rows = new Map<string, PartRow>();
	for (const [thing, key] of keys.entries()) {
		const languages = new Map<string, number>();
		for (const { locale, text } of names.get(key)!) languages.set(text, (languages.get(text) ?? 0) | (1 << LOCALES.indexOf(locale)));
		for (const [text, bits] of languages) {
			const known = searchKey(text);
			if (!rows.has(text)) rows.set(text, [text, known === text.toLowerCase() ? 0 : known]);
			rows.get(text)!.push(thing, bits);
		}
	}
	const often = new Map<string, number>();
	for (const row of rows.values()) for (const pair of new Set(pairsIn(lettersOf(keyIn(row))).filter(isPair))) often.set(pair, (often.get(pair) ?? 0) + 1);
	// Never so many that nothing is left for the others.
	const common = numbered([...often].filter(([, n]) => n > most).map(([pair]) => pair).sort().slice(0, PARTS / 2));
	const parts: PartRow[][] = Array.from({ length: PARTS }, () => []);
	for (const row of rows.values()) for (const part of new Set([...signsOf(keyIn(row), common)].map((sign) => partOf(sign, common)))) parts[part]!.push(row);

	const filed = entries.map((entry): FiledEntry => {
		const e = byKey.get(entityKey(entry.ref))!;
		const { ref, kind, dyed, withheld } = entry;
		const line = { ...resultFactsOf(e), ...entityFactsOf(e), held: e.nameWithheld === true };
		return { ref, kind, dyed, withheld, categories: [...entry.categories], stated: [...entry.stated], uses: [...entry.uses], sides: [...entry.sides], name: place.get(nameOf.get(entry) ?? '') ?? -1, line };
	});
	const things = keys.map((k) => ({ type: k.slice(0, k.indexOf('|')) as EntityRef['type'], id: k.slice(k.indexOf('|') + 1) }));
	const search: SearchFile = {
		ids: steps(filed.map((e) => Number(e.ref.id))),
		names: steps(filed.map((e) => e.name)),
		groups: Object.fromEntries(Object.entries(GROUPS).map(([group, of]) => [group, columnOf(filed.map(of as (e: FiledEntry) => unknown))])) as Groups,
		things: { ids: steps(things.map((t) => Number(t.id))), types: columnOf(things.map((t) => t.type)) },
		categories,
		kinds,
		common: [...common.keys()],
		lengths: parts.map((p) => (p.length === 0 ? 0 : JSON.stringify(p).length))
	};
	const labels = labelsOf(search);
	const seen = (locale: Locale): SeenFile => ({
		names: keys.map((key) => {
			const all = names.get(key)!;
			const { locale: its, text } = languagesFor(locale).flatMap((l) => all.find((n) => n.locale === l) ?? [])[0]!;
			return its === locale ? text : [text, LOCALES.indexOf(its)];
		}),
		labels: firstOf(projection.labels.filter((l) => labels.has(l.label)), locale, (l) => String(l.label)),
		kinds: firstOf(projection.kinds, locale, (k) => k.questKind)
	});
	return { search, seen, parts };
}
const keyIn = ([text, key]: PartRow) => (key === 0 ? text.toLowerCase() : key);
/** What has a name in the file of names that a reader sees, in its order. */
export const namedIn = ({ things }: SearchFile): EntityRef[] => fromSteps(things.ids).map((id, i) => ({ type: things.types.values[things.types.rows[i]!]!, id: String(id) }));
const nameIn = ({ names }: SeenFile, thing: number, locale: Locale) => {
	const name = names[thing];
	return name === undefined ? undefined : typeof name === 'string' ? { locale, text: name } : { locale: LOCALES[name[1]]!, text: name[0] };
};
/** The same names as rows of a release. */
export const seenNames = (search: SearchFile, seen: SeenFile, locale: Locale): TextRow[] =>
	namedIn(search).map((ref, thing) => ({ ref, part: null, field: 'name', ...nameIn(seen, thing, locale)! }));
const labelsOf = ({ categories, groups }: SearchFile) => new Set([...categories.map((c) => c.label), ...groups.classes.values.flatMap((c) => c.labels.flatMap((l) => ('label' in l ? l.label : [])))]);
/** Each text in the first language that has it, which stays in its row. */
export const firstOf = <Row extends { locale: Locale }>(rows: Row[], locale: Locale, of: (row: Row) => string): Row[] =>
	[...inLocale(rows, locale, of).values()].map(({ fallback, ...row }) => ({ ...row, locale: fallback ?? locale }) as unknown as Row);

/** So much at once is no better than all names in one file. */
const TOO_LONG = 1_500_000;
export type Parts = {
	search(): Promise<SearchFile>;
	seen(locale: Locale): Promise<SeenFile>;
	part(number: number): Promise<PartRow[]>;
	/** Of all things of these types, for each a place for each of LOCALES. Only for a text that is too short for the parts. */
	names(types: EntityRef['type'][]): Promise<[type: EntityRef['type'], id: string, texts: (string | null)[]][]>;
};

export type SearchSource = Pick<PageSource, 'search' | 'resultFacts' | 'facts' | 'words' | 'names'> & { /** Of what can be searched for, by `type|id`. */ lineOf(key: string): Line | undefined };
/** What the pages of results ask of a source. Anything else, and anything about other things, is answered by `whole`. */
export async function searchSource(files: Parts, locale: Locale, whole: () => Promise<PageSource>, /** Asked before the whole. */ next: Pick<PageSource, 'facts' | 'words' | 'resultFacts'> | null = null): Promise<SearchSource> {
	const [file, seen] = await Promise.all([files.search(), files.seen(locale)]);
	const nameOf = new Map<Entry, number>();
	const lines = new Map<string, Line & { name: number }>();
	const [ids, called] = [file.ids, file.names].map(fromSteps) as [number[], number[]];
	const things = namedIn(file);
	const { groups } = file;
	// The same sets for all entries that have the same.
	const classes = groups.classes.values.map((c) => ({ categories: new Set(c.categories), stated: new Set(c.stated) }));
	const methods = groups.ways.values.map((w) => new Set(w.methods));
	const uses = groups.uses.values.map((u) => new Set(u.uses));
	const sides = groups.sides.values.map((s) => new Set(s.sides as Surface[]));
	const entries = ids.map((id, i): Entry => {
		const at = <T>({ values, rows }: Column<T>) => values[rows[i]!]!;
		const { type, kind, dyed, withheld, errand, held } = at(groups.what);
		const entry: Entry = { ref: { type, id: String(id) }, kind, dyed, withheld, ...classes[groups.classes.rows[i]!]!, methods: methods[groups.ways.rows[i]!]!, uses: uses[groups.uses.rows[i]!]!, sides: sides[groups.sides.rows[i]!]! };
		nameOf.set(entry, called[i]!);
		lines.set(entityKey(entry.ref), { name: called[i]!, kind, errand, held, categories: at(groups.classes).labels, methods: at(groups.ways).methods, quest: at(groups.quest).quest, output: at(groups.output).output });
		return entry;
	});
	const nameAt = (thing: number) => nameIn(seen, thing, locale);
	const common = numbered(file.common);
	const visible = shownOf(entries, (entry) => nameAt(nameOf.get(entry)!));

	const every = new Map<string, Promise<PartRow[]>>();
	/** Of what is called by what: a recipe has the name of what it makes. */
	const everyRow = (types: readonly EntityRef['type'][]) => {
		const wanted = [...new Set(entries.flatMap((e) => (types.includes(e.ref.type) ? (things[nameOf.get(e)!]?.type ?? []) : [])))].sort();
		const key = wanted.join();
		const known = every.get(key);
		if (known) return known;
		const made = files.names(wanted).then((names) => {
			const place = new Map(things.map((ref, i) => [entityKey(ref), i]));
			return names.flatMap(([type, id, texts]) => {
				const thing = place.get(entityKey({ type, id }));
				return thing === undefined ? [] : texts.flatMap((text, i): PartRow[] => (text === null ? [] : [[text, searchKey(text), thing, 1 << i]]));
			});
		});
		every.set(key, made);
		made.catch(() => every.delete(key));
		return made;
	};
	/** The names that can have one of these texts in them, each once, and others. */
	const rowsWith = async (keys: string[], types: readonly EntityRef['type'][]): Promise<Iterable<PartRow>> => {
		const wanted = new Set<number>();
		for (const key of keys) {
			const parts = signsFor(key, common).map((sign) => partOf(sign, common));
			if (parts.length === 0) return everyRow(types);
			wanted.add(parts.reduce((a, b) => (file.lengths[b]! < file.lengths[a]! ? b : a)));
		}
		const there = [...wanted].filter((p) => file.lengths[p]! > 0);
		if (there.length > 1 && there.reduce((sum, p) => sum + file.lengths[p]!, 0) > TOO_LONG) return everyRow(types);
		// Without the network the parts are out of reach, but the file of all names can be here already.
		const found = await Promise.all(there.map((p) => files.part(p))).catch(() => null);
		return found === null ? everyRow(types) : new Map(found.flat().map((row) => [row[0], row])).values();
	};
	const namesIn = ([text, , ...rest]: PartRow, key: string) =>
		Array.from({ length: rest.length / 2 }, (_, i) => ({ thing: rest[2 * i]!, names: LOCALES.flatMap((l, bit): Name[] => (rest[2 * i + 1]! & (1 << bit) ? [{ locale: l, text, key }] : [])) }));

	const search: NameSearch = {
		release: 'sample',
		find: async (query) => {
			if (query.locale !== locale) return (await whole()).search.find(query);
			const key = searchKey(query.text);
			const own = new Map<number, Own>();
			if (key !== '')
				for (const row of await rowsWith([key], query.types)) {
					const its = keyIn(row);
					if (!its.includes(key)) continue;
					for (const { thing, names } of namesIn(row, its)) {
						const known = own.get(thing) ?? { names: new Map(), keys: its };
						for (const name of names) known.names.set(name.locale, name);
						own.set(thing, known);
					}
				}
			return findIn(entries, visible, (entry) => own.get(nameOf.get(entry)!), query);
		},
		near: async ({ text, types, ...where }) => {
			const rule = nearRule(searchKey(text));
			if (!rule) return [];
			const wanted = new Set(entries.flatMap((e) => (types.includes(e.ref.type) ? nameOf.get(e)! : [])));
			const all = [...(await rowsWith(rule.parts.map((p) => p.text), types))].flatMap((row) =>
				namesIn(row, keyIn(row)).flatMap(({ thing, names }) => (wanted.has(thing) ? names.map((n) => ({ ...n, id: things[thing]!.id })) : []))
			);
			return nearest(candidatesIn(all, rule), rule, where);
		},
		categories: async () => file.categories,
		kinds: async () => file.kinds,
		sides: async () => sidesIn(entries),
		dyes: async () => entries.some((e) => e.dyed)
	};

	const labels = inLocale(seen.labels, locale, (l) => String(l.label));
	const ownLabels = labelsOf(file);
	const kinds = inLocale(seen.kinds, locale, (k) => k.questKind);
	const areKnown = (refs: EntityRef[]) => refs.every((ref) => lines.has(entityKey(ref)));
	const factsAt = (refs: EntityRef[]) =>
		refs.map(({ type, id }) => {
			const { kind, categories, methods, quest } = lines.get(entityKey({ type, id }))!;
			return { ref: { type, id }, kind, categories, methods, quest };
		});
	return {
		search,
		lineOf: (key) => lines.get(key),
		resultFacts: async (refs) => {
			if (!areKnown(refs)) {
				const [here, others] = [refs.filter((r) => lines.has(entityKey(r))), refs.filter((r) => !lines.has(entityKey(r)))];
				const all = new Map([...(await factsAt(here)), ...(await (next ?? (await whole())).resultFacts(others))].map((f) => [entityKey(f.ref), f]));
				return refs.flatMap((r) => all.get(entityKey(r)) ?? []);
			}
			return factsAt(refs);
		},

		facts: async (refs) => {
			if (!areKnown(refs)) return (next ?? (await whole())).facts(refs);
			return refs.map(({ type, id }) => {
				const { errand, output } = lines.get(entityKey({ type, id }))!;
				return { ref: { type, id }, errand, output };
			});
		},
		words: async (wanted: WordsWanted, its) => {
			if (its !== locale || wanted.own.length > 0 || !areKnown(wanted.named) || !wanted.labels.every((l) => ownLabels.has(l))) return (next ?? (await whole())).words(wanted, its);
			return {
				texts: wanted.named.flatMap(({ type, id }) => {
					// A recipe has no name of its own.
					const name = type === 'recipe' ? undefined : nameAt(lines.get(entityKey({ type, id }))!.name);
					return name ? [{ ref: { type, id }, part: null, field: 'name' as const, text: name.text, fallback: name.locale === locale ? null : name.locale }] : [];
				}),
				templates: [],
				labels: wanted.labels.flatMap((l) => labels.get(String(l)) ?? []),
				kinds: wanted.kinds.flatMap((k) => kinds.get(k) ?? []),
				withheld: wanted.named.flatMap((ref) => (lines.get(entityKey(ref))!.held ? ref.id : [])),
				notShown: []
			};
		},
		names: async (filter, its, offset, limit) => {
			const { type, questKind, giver } = filter;
			// A recipe has no name of its own, and the others are not in this file.
			if (type === 'recipe' || !(SEARCH_TYPES as readonly string[]).includes(type)) return (await whole()).names(filter, its, offset, limit);
			const ids = filter.ids && new Set(filter.ids);
			const all = [...lines].filter(([key, { quest }]) =>
				key.startsWith(`${type}|`) &&
				(questKind === undefined || quest?.questKind === questKind) &&
				(giver === undefined || (quest?.giver.state === 'resolved' && quest.giver.ref.id === giver)) &&
				(!ids || ids.has(key.slice(type.length + 1))));
			const { named = [], nameless = [], held = [] } = Object.groupBy(all, ([, line]) => (line.held ? 'held' : line.name < 0 ? 'nameless' : 'named'));
			const listed = [...named, ...nameless].map(([key]) => key.slice(type.length + 1));
			return { total: listed.length, named: named.length, withheld: held.length, ids: listed.slice(offset, offset + limit), notShown: [] };
		}
	};
}
