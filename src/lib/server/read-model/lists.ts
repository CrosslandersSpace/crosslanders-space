import { languagesFor, type Locale } from '../../contracts/locales.ts';
import { isStandIn } from '../../item-facts.ts';
import { connectionsOf, linkedQuest } from '../../contracts/quest-relations.ts';
import { REFERENCE_KINDS, type ReferenceKind } from '../../contracts/references.ts';
import type { View } from '../../contracts/views.ts';
import {
	ACQUISITION_METHODS,
	QUEST_KINDS,
	USES,
	type Acquisition,
	type EntityRef,
	type ItemUse,
	type Target,
	type TextRow,
	type WebItem,
	type WebQuest,
	type WebShop,
	type WithheldTexts
} from '../../contracts/web.ts';
import type { BacklinkGroups, CharacterPage, CurrencyList, GoalPage, InLocale, ItemPage, KindList, Paging, Place, QuestPage, RelationGroup } from './read.ts';
import type { Backlink, Backlinks, CharacterDetail, CollectionOutline, Cut, ItemDetail, Made, ProgressionOutline, QuestDetail, Window } from './source.ts';

/* How lists are ordered, grouped and cut into pages, wherever the records come from. */

export const LINKS_PER_PAGE = 50;
export const RECORDS_PER_PAGE = 10;
/** Of a list of short entries. */
export const ROWS_PER_PAGE = 50;
const OFFERS_PER_PAGE = 100;
/** With all that stands inside the cards of a page. */
const COLLECTIONS_PER_PAGE = 70;
export const RELATIONS_PER_PAGE = 50;
/** An errand takes many lines. */
export const ERRANDS_PER_PAGE = 20;
/** Of an aim in the list of errands: if more things fit, the list has a few of them and their number, and the page of the errand has them all. */
export const MATCHES_IN_LIST = 40;
export const MATCHES_OF_MANY = 4;
/** Progressions that belong to no character. */
const PROGRESSION_VIEW = { house: 'G08', guild: 'G09', festival: 'G10' } as const;

/** IDs are digits, and can be too long to be a number. */
export const inIdOrder = (a: string, b: string) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
export const entityKey = (ref: EntityRef) => `${ref.type}|${ref.id}`;

/** View → its progressions. What has neither a character nor a known kind comes last on the last view. */
export function progressionLists<P extends ProgressionOutline>(all: P[]): Map<View['id'], P[]> {
	// The levels of somebody who is withdrawn are not of an unknown kind: they have no place.
	const free = all.filter((p) => p.character.state !== 'resolved' && p.character.state !== 'not_shown');
	const viewOfKind = (p: P) =>
		Object.hasOwn(PROGRESSION_VIEW, p.progressionKind)
			? PROGRESSION_VIEW[p.progressionKind as keyof typeof PROGRESSION_VIEW]
			: null;
	const lists = Map.groupBy(
		[...free.filter(viewOfKind), ...free.filter((p) => !viewOfKind(p))],
		(p): View['id'] => viewOfKind(p) ?? PROGRESSION_VIEW.festival
	);
	return lists;
}
/** Where each progression is shown. */
export function placesOf(all: ProgressionOutline[]): Map<string, Place> {
	const places = new Map<string, Place>();
	for (const { id, character } of all)
		if (character.state === 'resolved')
			places.set(id, { progression: id, view: 'G05', entityId: character.ref.id, page: 1 });
	for (const [view, list] of progressionLists(all))
		list.forEach(({ id }, i) =>
			places.set(id, { progression: id, view, entityId: null, page: Math.floor(i / RECORDS_PER_PAGE) + 1 })
		);
	return places;
}

/** One row per key: in the first language that has it. */
export function inLocale<Row extends { locale: Locale }>(
	rows: Row[],
	locale: Locale,
	keyOf: (row: Row) => string
): Map<string, InLocale<Row>> {
	const rank = new Map(languagesFor(locale).map((l, i) => [l, i]));
	const best = new Map<string, Row>();
	for (const row of rows) {
		const key = keyOf(row);
		const known = best.get(key);
		if (!known || rank.get(row.locale)! < rank.get(known.locale)!) best.set(key, row);
	}
	return new Map([...best].map(([key, { locale: written, ...rest }]) => [key, { ...rest, fallback: written === locale ? null : written }]));
}

export const textKey = ({ ref, part, field }: Pick<TextRow, 'ref' | 'part' | 'field'>) =>
	JSON.stringify([ref.type, ref.id, part?.kind, part?.position, field]);

/** null: there is no such page. */
export function slice<T>(all: T[], page: number, size: number): { rows: T[]; paging: Paging } | null {
	const paging = pagingOf(all.length, page, size);
	return paging && { rows: all.slice((page - 1) * size, page * size), paging };
}
/** null: there is no such page. An empty list has one page. */
export function pagingOf(total: number, page: number, size: number): Paging | null {
	const pages = Math.max(1, Math.ceil(total / size));
	return page > pages ? null : { page, pages };
}

const NOT_STATED: Target = { state: 'not_given' };
/** A shop without any currency is listed too: then the export does not state one. */
type WithCurrencies = Pick<WebShop, 'currencies'>;
const currenciesOf = (shop: WithCurrencies) => (shop.currencies.length > 0 ? shop.currencies : [NOT_STATED]);
const currencyKey = (t: Target) => (t.state === 'resolved' ? t.ref.id : t.state);

/** The shops by currency, most common first; a gap comes last. */
export function currencyLists(shops: WithCurrencies[]): CurrencyList[] {
	const lists = new Map<string, CurrencyList>();
	for (const shop of shops)
		for (const [key, currency] of new Map(currenciesOf(shop).map((t) => [currencyKey(t), t]))) {
			const list = lists.get(key) ?? { key, currency, shops: 0 };
			list.shops++;
			lists.set(key, list);
		}
	const gap = (l: CurrencyList) => Number(l.currency.state !== 'resolved');
	return [...lists.values()].sort((a, b) => gap(a) - gap(b) || b.shops - a.shops);
}
export const shopsWith = <Shop extends WithCurrencies>(shops: Shop[], key: string) =>
	shops.filter((s) => currenciesOf(s).some((t) => currencyKey(t) === key));

/** The quests by kind. Quests without a known kind have lists too, at the end. */
export function kindLists(counts: Partial<Record<WebQuest['questKind'], number>>): KindList[] {
	return [...QUEST_KINDS, 'unknown' as const, 'not_given' as const].flatMap((questKind) => {
		const quests = counts[questKind] ?? 0;
		return quests > 0 ? [{ key: questKind, questKind, quests }] : [];
	});
}

/**
 * Shops differ from two offers to more than a hundred, so a page ends when either limit is reached.
 * A shop is never split. null: there is no such page.
 */
export function sliceShops<Shop extends { stock: { length: number } }>(
	shops: Shop[],
	page: number,
	{ records = RECORDS_PER_PAGE, offers = OFFERS_PER_PAGE } = {}
): { rows: Shop[]; paging: Paging } | null {
	const pages: Shop[][] = [[]];
	let count = 0;
	for (const shop of shops) {
		const last = pages.at(-1)!;
		if (last.length > 0 && (last.length === records || count + shop.stock.length > offers)) {
			pages.push([shop]);
			count = shop.stock.length;
		} else {
			last.push(shop);
			count += shop.stock.length;
		}
	}
	const rows = pages[page - 1];
	return rows ? { rows, paging: { page, pages: pages.length } } : null;
}

/** Merchants with a name first, as in the list of people. Whoever cuts the list or links into it takes this order. */
export const namedShopsFirst = <Shop extends { named: boolean }>(shops: Shop[]): Shop[] => [...shops.filter((s) => s.named), ...shops.filter((s) => !s.named)];

/** What stands in the list of collections as one card, with all that stands inside it. */
export type CollectionCard = { id: string; parts: CollectionCard[] };
/** `part`: what has to be opened on that page to see it, a group inside a category. */
export type CollectionSpot = { page: number; part: string | null };
/**
 * The list of collections: a group stands inside its category and a set inside its group. What belongs to nothing that
 * is there has a card of its own. Whoever links into the list asks here for the place.
 */
export function collectionCards(all: CollectionOutline[]): { pages: CollectionCard[][]; spots: Map<string, CollectionSpot> } {
	const kinds = new Map(all.map((c) => [c.id, c.kind]));
	const aboveOf = ({ kind, categories, groups }: CollectionOutline) => {
		const above = kind === 'group' ? (['category', categories] as const) : kind === 'set' ? (['group', groups] as const) : null;
		return above?.[1]?.flatMap((t) => (t.state === 'resolved' && kinds.get(t.ref.id) === above[0] ? t.ref.id : []))[0] ?? null;
	};
	const inside = Map.groupBy(all, aboveOf);
	const cardOf = ({ id }: CollectionOutline): CollectionCard => ({ id, parts: (inside.get(id) ?? []).map(cardOf) });
	const sizeOf = (card: CollectionCard): number => 1 + card.parts.reduce((n, part) => n + sizeOf(part), 0);
	const cards = (inside.get(null) ?? []).map(cardOf).map((card) => ({ ...card, stock: { length: sizeOf(card) } }));
	const pages: CollectionCard[][] = [];
	const spots = new Map<string, CollectionSpot>();
	for (let page = 1; ; page++) {
		const found = sliceShops(cards, page, { offers: COLLECTIONS_PER_PAGE });
		if (!found) return { pages, spots };
		pages.push(found.rows.map(({ id, parts }) => ({ id, parts })));
		const place = (card: CollectionCard, part: string | null, top: boolean) => {
			const own = !top && kinds.get(card.id) === 'group' ? card.id : part;
			spots.set(card.id, { page, part: own });
			for (const one of card.parts) place(one, own, false);
		};
		for (const card of found.rows) place(card, null, true);
	}
}

/** The page of a relation list that is asked for: only the list named in the address leaves its first page. */
const pageIn = (key: string, { list, page }: Window) => (key === list ? page : 1);
export const cut = <Row>(all: Row[], key: string, window: Window): Cut<Row> => {
	const start = (pageIn(key, window) - 1) * window.size;
	return { total: all.length, rows: all.slice(start, start + window.size) };
};
const keyOfGoal = (position: number) => `goal-${position}`;

/** What a detail page shows of an item: of each relation list one page. */
export function cutItem({ acquisition, uses, ...rest }: WebItem, window: Window): ItemDetail {
	const cuts = <Kind extends string, Row>(prefix: string, rows: Row[], kindOf: (row: Row) => Kind) =>
		Object.fromEntries(
			[...Map.groupBy(rows, kindOf)].map(([kind, all]) => [kind, cut(all, `${prefix}-${kind}`, window)])
		) as Partial<Record<Kind, Cut<Row>>>;
	return {
		type: 'item',
		rest,
		acquisition: cuts('get', acquisition, (a) => a.method),
		uses: cuts('use', uses, (u) => u.use)
	};
}
/** The same of an item whose lists are cut already, but have everything in them. */
export function cutDetail({ acquisition, uses, backlinks, ...rest }: ItemDetail, window: Window): ItemDetail {
	const cuts = <Lists extends Record<string, Cut<unknown>>>(prefix: string, lists: Lists) =>
		Object.fromEntries(Object.entries(lists).map(([kind, { rows }]) => [kind, cut(rows, `${prefix}-${kind}`, window)])) as Lists;
	return { ...rest, acquisition: cuts('get', acquisition), uses: cuts('use', uses), ...(backlinks && { backlinks: cuts('in', backlinks) }) };
}
export function cutQuest({ objectives, ...rest }: WebQuest, window: Window): QuestDetail {
	return {
		type: 'quest',
		rest,
		objectives: objectives.map(({ targetMatches, ...goal }) => ({
			goal,
			matches: targetMatches && cut(targetMatches, keyOfGoal(goal.position), window)
		}))
	};
}

/** All that names an entity, one page of each kind. */
export const cutBacklinks = (all: Partial<Record<ReferenceKind, Backlink[]>>, window: Window): Backlinks['backlinks'] =>
	Object.fromEntries(Object.entries(all).map(([kind, rows]) => [kind, cut(rows, `in-${kind}`, window)]));

/** null: there is no such page. `named`: the list of the address is one of these. */
function backlinkGroups({ backlinks = {}, shops = [] }: Backlinks, window: Window): (BacklinkGroups & { named: boolean }) | null {
	const groups = REFERENCE_KINDS.flatMap((kind) => {
		const found = backlinks[kind];
		if (!found || found.total === 0) return [];
		const key = `in-${kind}`;
		const paging = pagingOf(found.total, pageIn(key, window), window.size);
		const size = kind === 'guild_role' ? ROWS_PER_PAGE : RECORDS_PER_PAGE;
		const rows = found.rows.map(({ ref, state, condition, at }) => ({ ref, state, condition, page: at === null ? null : Math.floor(at / size) + 1 }));
		return [paging && { key, kind, total: found.total, rows, paging }];
	});
	if (groups.includes(null)) return null;
	return { backlinks: groups.filter((g) => g !== null), shops: shopPlaces(shops), named: groups.some((g) => g?.key === window.list) };
}
/** Those of one merchant. */
const shopPlaces = (outline: NonNullable<Backlinks['shops']>): BacklinkGroups['shops'] => outline.filter((s) => s.own).map(({ position, offers }) => ({ position, offers }));

/** null: the address names a list or a page that is not there. The quests a character gives are not among these. */
export function characterPage({ rest, ...links }: CharacterDetail, window: Window): CharacterPage | null {
	const found = backlinkGroups(links, window);
	if (!found || (window.list === null ? window.page !== 1 : !found.named && window.list !== 'quests')) return null;
	return { ...rest, backlinks: found.backlinks, shops: found.shops };
}

/** null: the address names a list or a page that the quest does not have. */
export function questPage({ rest, objectives, ...links }: QuestDetail, window: Window): (QuestPage & WithheldTexts) | null {
	const found = backlinkGroups(links, window);
	if (!found) return null;
	let known = found.named || (window.list === null && window.page === 1);
	const goals: GoalPage[] = [];
	for (const { goal, matches } of objectives) {
		const key = keyOfGoal(goal.position);
		const paging = matches && pagingOf(matches.total, pageIn(key, window), window.size);
		if (matches && !paging) return null;
		if (matches && key === window.list) known = true;
		goals.push({ ...goal, matches: matches && paging && { key, kind: 'goal', ...matches, paging } });
	}
	if (!known) return null;
	const { type, id, questKind, giver, acceptCondition, repeatRule, errandGroup, speakers, guideSteps, calendarGuidance, rewards, withheld } = rest;
	const { recipeUnlocks, opens, acceptCandidate, repeatWords, refreshWords, memberGate, specialActivity, seenInGame, statedPeriods } = rest;
	return {
		...{ type, id, questKind, giver, acceptCondition, repeatRule, errandGroup, rewards },
		objectives: goals,
		// Absent stays absent: the release does not say it.
		...(speakers !== undefined && { speakers }),
		...(recipeUnlocks !== undefined && { recipeUnlocks }),
		...(opens !== undefined && { opens }),
		...(acceptCandidate !== undefined && { acceptCandidate }),
		...(repeatWords !== undefined && { repeatWords }),
		...(refreshWords !== undefined && { refreshWords }),
		...(statedPeriods !== undefined && { statedPeriods }),
		...(memberGate !== undefined && { memberGate }),
		...(specialActivity !== undefined && { specialActivity }),
		...(seenInGame !== undefined && { seenInGame }),
		...(guideSteps !== undefined && { guideSteps }),
		...(calendarGuidance !== undefined && { calendarGuidance }),
		...(withheld && { withheld }),
		connections: connectionsOf(linkedQuest(rest)),
		backlinks: found.backlinks,
		shops: found.shops
	};
}

/** Ways that differ only in how much of one thing they take stand from few to many. All others keep their place. */
export function byAmount(rows: Acquisition[]): Acquisition[] {
	const amountOf = ({ costs }: Acquisition) => (costs?.length === 1 && costs[0]!.quantity.state === 'given' ? costs[0]!.quantity.value : null);
	const keyOf = (row: Acquisition, i: number) => (amountOf(row) === null ? `${i}` : JSON.stringify({ ...row, costs: [{ ...row.costs![0]!, quantity: null }] }));
	const alike = Map.groupBy(rows.map((row, i) => ({ row, key: keyOf(row, i) })), ({ key }) => key);
	const left = new Map([...alike].map(([key, all]) => [key, all.map(({ row }) => row).sort((a, b) => amountOf(a)! - amountOf(b)!)]));
	return rows.map((row, i) => left.get(keyOf(row, i))!.shift()!);
}

/** null: the address names a list or a page that the item does not have. */
export function itemPage({ rest, acquisition, uses, makes: made = [], ...links }: ItemDetail, window: Window): ItemPage | null {
	// The use of what is withdrawn names nothing any more, so it does not have the recipe either.
	const makes = made.map((o) => ({ ...o, listed: o.listed && o.output !== null && o.output !== 'not_shown' }));
	const group = <Kind extends string, Row>(prefix: string, kinds: readonly Kind[], cuts: Partial<Record<Kind, Cut<Row>>>) =>
		kinds.flatMap((kind): (RelationGroup<Kind, Row> | null)[] => {
			const found = cuts[kind];
			if (!found) return [];
			const key = `${prefix}-${kind}`;
			const paging = pagingOf(found.total, pageIn(key, window), window.size);
			return [paging && { key, kind, ...found, paging }];
		});
	const got = group('get', ACQUISITION_METHODS, acquisition);
	const used = group('use', USES, uses);
	const groups = [...got, ...used];
	// What the uses have already leads to its recipe from there. Only the others need a list of their own.
	const backlinks = { ...links.backlinks };
	for (const kind of ['recipe', 'building'] as const) {
		const others = makes.filter((o) => o.kind === kind && !o.listed).map(({ ref, state, condition }): Backlink => ({ ref, state, condition, at: null }));
		if (others.length > 0) backlinks[kind] = cut(others, `in-${kind}`, window);
	}
	const found = backlinkGroups({ ...links, backlinks }, window);
	if (!found || groups.includes(null)) return null;
	if (window.list === null ? window.page !== 1 : !found.named && !groups.some((g) => g?.key === window.list)) return null;
	const ways = got.filter((g) => g !== null);
	const real = ways.flatMap((g) => {
		const rows = g.rows.filter((a) => !isStandIn(a, rest.kind));
		const total = g.total - (g.rows.length - rows.length);
		return total === g.total ? [g] : total > 0 ? [{ ...g, rows, total }] : [];
	});
	const inOrder = real.map((g) => ({ ...g, rows: byAmount(g.rows) }));
	return {
		...rest,
		acquisition: inOrder,
		...(real.some((g, i) => g !== ways[i]) || real.length < ways.length ? { standInPrice: true as const } : {}),
		uses: used.filter((g) => g !== null),
		makes: madeBy(uses.craft?.rows ?? [], makes),
		backlinks: found.backlinks,
		shops: found.shops
	};
}

/** What the uses shown on this page belong to, and how many of all uses do. */
function madeBy(rows: ItemUse[], makes: Made[]): ItemPage['makes'] {
	const listed = makes.filter((o) => o.listed);
	if (listed.length === 0) return null;
	const shown = new Set(rows.flatMap((u) => (u.target.state === 'resolved' ? entityKey(u.target.ref) : [])));
	return {
		recipes: listed.filter((o) => o.kind === 'recipe').length,
		buildings: listed.filter((o) => o.kind === 'building').length,
		rows: listed.flatMap(({ ref, kind, output, state, condition }) =>
			output && output !== 'not_shown' && shown.has(entityKey(output)) ? [{ ref, kind, product: output.id, state, condition }] : []
		)
	};
}

export const groupMatches = (quest: WebQuest, list: string | null, page: number, size = RELATIONS_PER_PAGE) =>
	questPage(cutQuest(quest, { list, page, size }), { list, page, size });
export const groupRelations = (item: WebItem, list: string | null, page: number, size = RELATIONS_PER_PAGE) =>
	itemPage(cutItem(item, { list, page, size }), { list, page, size });
