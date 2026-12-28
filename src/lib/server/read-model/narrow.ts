import { alike } from '../../alike.ts';
import type { Locale } from '../../contracts/locales.ts';
import { NO_TEXT, WAYS, type FilteredList, type FilterOption, type Mark, type ReadFilter, type Way } from '../../filters.ts';
import { MAX_RESULTS, type SearchType } from '../../search-address.ts';
import type { NearName } from './near.ts';
import { byGroup, type OutlineRow, type Relation } from './outline.ts';
import type { NameHit } from './search.ts';
import type { PageSource } from './source.ts';

/** What a filter does to a list, for its form and its words. */
export type Filter = Pick<ReadFilter, 'text' | 'tooLong' | 'ignored'> & {
	list: FilteredList;
	/** null: entries of this list have no names to look for. */
	way: Way | null;
	/** Something narrows the list. */
	active: boolean;
	chosen: Mark[];
	/** Marks that would leave something, in the order of their groups. */
	options: FilterOption[];
	/** So many more have no name, and could not be told apart. */
	unnamed: number;
	/** Entries that are found only by a name in another language, the first ones of them. */
	foreign: { total: number; first: { ref: NameHit['ref']; match: NonNullable<NameHit['match']> }[] };
	/** With all conditions, of all records of the list. */
	found: number;
	all: number;
	/** What the text finds by the other half of the same relation: named, or only meeting a condition. */
	other: { way: Way; found: number } | null;
	/** If no name has the text in it: names written nearly like it that find something in this list, without its marks. */
	near: NearName[];
};
/** `ids`: what is left, in the order to be shown; null: nothing narrows the list. */
export type Narrowed = { filter: Filter; ids: string[] | null };

/** By name: the type whose names are searched. Else what the things found are to the record. */
const BY: Record<Way, { type: SearchType; relation: Relation | null; named: boolean }> = {
	name: { type: 'item', relation: null, named: true },
	material: { type: 'item', relation: 'recipe_material', named: true },
	material_condition: { type: 'item', relation: 'recipe_material', named: false },
	liked: { type: 'item', relation: 'gift_liked', named: true },
	liked_condition: { type: 'item', relation: 'gift_liked', named: false },
	disliked: { type: 'item', relation: 'gift_disliked', named: true },
	disliked_condition: { type: 'item', relation: 'gift_disliked', named: false },
	reward: { type: 'item', relation: 'errand_reward', named: true },
	reward_condition: { type: 'item', relation: 'errand_reward', named: false },
	goal: { type: 'item', relation: 'errand_goal', named: true },
	goal_condition: { type: 'item', relation: 'errand_goal', named: false },
	merchant: { type: 'character', relation: 'shop_merchant', named: true },
	offer: { type: 'item', relation: 'shop_offer', named: true },
	cost: { type: 'item', relation: 'shop_cost', named: true },
	cost_condition: { type: 'item', relation: 'shop_cost', named: false },
	recipient: { type: 'character', relation: 'offering_recipient', named: true }
};
/** The same words for another relation. */
const OTHER: Partial<Record<FilteredList, Partial<Record<Way, Relation>>>> = {
	buildings: { material: 'building_material', material_condition: 'building_material' },
	tournaments: { reward: 'tournament_reward', reward_condition: 'tournament_reward' }
};
const by = (list: FilteredList, way: Way) => ({ ...BY[way], relation: OTHER[list]?.[way] ?? BY[way].relation });
/** Lists that are narrowed by marks alone. */
type Nameless = 'tutorials' | 'events';
const NAMES_OF: Record<Exclude<FilteredList, Nameless>, SearchType> = {
	recipes: 'recipe',
	people: 'character',
	errands: 'quest',
	shops: 'character',
	resources: 'item',
	harvest: 'item',
	goods: 'item',
	sales: 'item',
	buildings: 'item',
	offerings: 'item',
	tournaments: 'tournament',
	landmarks: 'landmark',
	emotes: 'item'
};
const waysOf = (list: FilteredList): readonly Way[] => WAYS[list];
const otherHalf = (list: FilteredList, way: Way): Way | null =>
	waysOf(list).find((w) => w !== way && by(list, w).relation !== null && by(list, w).relation === by(list, way).relation) ?? null;

const FOREIGN = 20;
const isNameless = (k: Mark) => ('name' in k && k.name.state === 'no_text') || ('word' in k && k.word === NO_TEXT);

/** What the text finds: a set of IDs in the order to be shown. */
async function findText(source: PageSource, list: Exclude<FilteredList, Nameless>, way: Way, text: string, locale: Locale, rows: OutlineRow[]) {
	const { type, relation, named } = by(list, way);
	const types = [relation ? type : NAMES_OF[list]];
	const { hits } = await source.search.find({ text, types, categories: [], method: null, locale, offset: 0, limit: MAX_RESULTS, bare: relation !== null });
	const ids = hits.map((h) => h.ref.id);
	if (ids.length === 0) {
		const inList = new Set(rows.map((r) => r.id));
		const fits = async (things: string[]) =>
			new Set(relation ? (await source.held(relation, things)).flatMap((h) => (h.named === named && inList.has(h.id) ? h.thing : [])) : things.filter((id) => inList.has(id)));
		// Every recipe is in its list, and its name is that of another thing.
		return { ids, other: [], hits, near: await source.search.near({ text, types, locale, ...(!types.includes('recipe') && { fits }) }) };
	}
	if (!relation) return { ids, other: [], hits, near: [] };
	const holders = await source.holders(relation, ids);
	const of = (which: boolean) => {
		const found = new Set(holders.filter((h) => h.named === which).map((h) => h.id));
		return rows.flatMap(({ id }) => (found.has(id) ? id : []));
	};
	return { ids: of(named), other: of(!named), hits: [], near: [] };
}

/** `within`: only these are in the list at all, if it is limited by something else already. */
export async function narrow(
	source: PageSource,
	list: FilteredList,
	read: ReadFilter,
	locale: Locale,
	within: Set<string> | null = null
): Promise<Narrowed> {
	const all = (await source.outline(list)).filter((r) => within === null || within.has(r.id));
	const known = new Map(all.flatMap((r) => r.marks.map((k) => [k.key, k])));
	const chosen = read.marks.flatMap((key) => known.get(key) ?? []);
	const way = read.way && waysOf(list).includes(read.way) ? read.way : (waysOf(list)[0] ?? null);
	const text = way ? read.text : '';
	const tooLong = way !== null && read.tooLong;
	const active = text !== '' || chosen.length > 0;
	const found = text === '' || tooLong || way === null || list === 'tutorials' || list === 'events' ? null : await findText(source, list, way, text, locale, all);

	const byId = new Map(all.map((r) => [r.id, r]));
	const inOrder = tooLong ? [] : found ? found.ids.flatMap((id) => byId.get(id) ?? []) : all;
	const fits = (r: OutlineRow, marks: Mark[]) => marks.every((k) => r.marks.some((o) => o.key === k.key));
	const left = inOrder.filter((r) => fits(r, chosen));

	const counts = new Map<string, number>();
	const groups = new Set([...known.values()].map((k) => k.group));
	for (const group of groups) {
		const others = chosen.filter((k) => k.group !== group);
		for (const r of inOrder)
			if (fits(r, others)) for (const k of r.marks) if (k.group === group) counts.set(k.key, (counts.get(k.key) ?? 0) + 1);
	}
	const same = alike([...known.values()], (k) => k.group, isNameless);
	const useful = [...known.values()].sort(byGroup).filter((k) => counts.has(k.key));
	const options = useful.flatMap((k) => (same.has(k) ? [] : { ...k, count: counts.get(k.key)! }));
	const foreign = (found?.hits ?? []).flatMap(({ ref, match }) => (match && left.some((r) => r.id === ref.id) ? { ref, match } : []));
	const otherWay = found && way && otherHalf(list, way);
	return {
		filter: {
			list,
			way,
			text,
			tooLong,
			ignored: read.ignored || chosen.length < read.marks.length || (read.way !== null && read.way !== way) || (way === null && read.text !== ''),
			active,
			chosen,
			options,
			unnamed: useful.length - options.length,
			foreign: { total: foreign.length, first: foreign.slice(0, FOREIGN) },
			found: left.length,
			all: all.length,
			other: otherWay ? { way: otherWay, found: found.other.filter((id) => fits(byId.get(id)!, chosen)).length } : null,
			near: found?.near ?? []
		},
		ids: active || tooLong ? left.map((r) => r.id) : null
	};
}
