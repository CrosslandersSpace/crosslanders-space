import { giverKey, type Givers } from '../../givers.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { ConnectionGroup } from '../../contracts/quest-relations.ts';
import type { ReferenceCondition, ReferenceKind } from '../../contracts/references.ts';
import type { ClaimState } from '../../contracts/systems.ts';
import { collectionAnchor } from '../../contracts/links.ts';
import { joinShops } from '../../display.ts';
import type { View } from '../../contracts/views.ts';
import type {
	Acquisition,
	EntityRef,
	EntityType,
	ItemUse,
	KindRow,
	LabelRef,
	LabelRow,
	Objective,
	Slot,
	Target,
	TemplateRow,
	TextRow,
	WebCharacter,
	WebCollection,
	WebEntity,
	WithheldTexts,
	WebItem,
	WebProgression,
	WebQuest,
	WebRecipe,
	WebShop
} from '../../contracts/web.ts';
import {
	characterPage,
	currencyLists,
	collectionCards,
	entityKey,
	ERRANDS_PER_PAGE,
	itemPage,
	namedShopsFirst,
	LINKS_PER_PAGE,
	pagingOf,
	placesOf,
	progressionLists,
	questPage,
	RECORDS_PER_PAGE,
	RELATIONS_PER_PAGE,
	shopsWith,
	slice,
	type CollectionCard,
	type CollectionSpot
} from './lists.ts';
import { NO_FILTER, type ReadFilter } from '../../filters.ts';
import { givesMark, readCurrency, type CurrencyBrief } from './currency.ts';
import { narrow, type Filter } from './narrow.ts';
import { createMemorySource } from './memory.ts';
import { sample } from './sample.ts';
import type { FestivalQuest, PageSource } from './source.ts';
import { allMentioned, factsByKey, mentionsIn, pageTexts, wordsWanted } from './texts.ts';

/** `fallback` is set when the text is not in the requested language. */
export type InLocale<Row> = Omit<Row, 'locale'> & { fallback: Locale | null };
export type PageText = InLocale<TextRow>;
export type PageTexts = {
	texts: PageText[];
	templates: InLocale<TemplateRow>[];
	labels: InLocale<LabelRow>[];
	kinds: InLocale<KindRow>[];
	/** IDs of the quests named here that are in an errand list: their page is another one. */
	errands: string[];
	/** What the recipes named here make. */
	products: { recipe: string; output: EntityRef }[];
	/** Where the progressions named here are shown. */
	places: Place[];
	/** On which page of their list the collections named here are; only on that list. */
	collections?: ({ id: string } & CollectionSpot)[];
	/** IDs of what has a name that readers do not get. */
	withheld: string[];
	/** Withdrawn by an operator. `names`: IDs of what is named here without its name. `texts`: some of what this page shows in full. */
	notShown: { names: string[]; texts: boolean };
};
/** A progression has no page of its own: it is on its character's page or in the list of a view. */
export type Place = { progression: string; view: View['id']; entityId: string | null; page: number };
export type Paging = { page: number; pages: number };
export type PageContent =
	| { kind: 'not_connected' }
	/** Names that lead to a page of their own. */
	| {
			kind: 'links';
			refs: EntityRef[];
			/** Without a name in any language: at the end of the list. */
			unnamed: number;
			/** Without a name because it is withdrawn: also at the end. */
			notShown: number;
			/** Not in the list, because their names are not for readers. */
			withheld: number;
			filter: Filter | null;
			paging: Paging;
			texts: PageTexts;
	  }
	/** Records without a page of their own, shown in full. */
	| {
			kind: 'records';
			records: ListRecord[];
			filter: Filter | null;
			paging: Paging;
			texts: PageTexts;
	  }
	/** Everybody who sells something, and beside them one merchant or one currency. */
	| {
			kind: 'merchants';
			merchants: Merchant[];
			/** Of all of them those who take the chosen currency. */
			takers: Merchant[];
			open: { shop: ListedShop; places: number[]; byMerchant: boolean } | null;
			currencies: CurrencyList[];
			selected: ChosenCurrency | null;
			filter: Filter;
			paging: Paging;
			texts: PageTexts;
	  }
	/** Quests of the errand lists, list by list. */
	| { kind: 'errands'; lists: ErrandList[]; filter: Filter; paging: Paging; texts: PageTexts }
	| {
			kind: 'entity';
			entity: PageEntity;
			progressions: ShownProgression[];
			given: GivenQuests | null;
			/** Of an item: the people behind its ways. */
			givers?: Givers;
			texts: PageTexts;
	  };
/** Relations of one kind, one page of them. `key` names the list in the address. */
export type RelationGroup<Kind, Row> = {
	key: string;
	kind: Kind;
	total: number;
	paging: Paging;
	rows: Row[];
};
/** What names the entity of a page elsewhere. `page`: of the list that shows it, if it has no page of its own, and `part` what to open there. */
export type BacklinkGroups = {
	backlinks: RelationGroup<
		ReferenceKind,
		{ ref: EntityRef; state: ClaimState | null; condition: ReferenceCondition | null; page: number | null; part?: string | null }
	>[];
	/** Of a merchant. `position` names the shop on that page of the list of all shops. */
	shops: { position: number; offers: number }[];
};
export type CharacterPage = WebCharacter & BacklinkGroups;
export type ItemPage = Omit<WebItem, 'acquisition' | 'uses'> & BacklinkGroups & {
	acquisition: RelationGroup<Acquisition['method'], Acquisition>[];
	/** The files have a price that nobody is known to ask (`isStandIn`). It is not among the ways. */
	standInPrice?: true;
	uses: RelationGroup<ItemUse['use'], ItemUse>[];
	/**
	 * What its uses for crafting are made with. `recipes` and `buildings` count all of them, `rows` has those of the
	 * uses on this page; `product`: the item of the use. null: this site has none of them.
	 */
	makes: {
		recipes: number;
		buildings: number;
		rows: { ref: EntityRef; kind: 'recipe' | 'building'; product: string; state: ClaimState | null; condition: ReferenceCondition | null }[];
	} | null;
};
/** `key` names the list in the address: the ID of the currency, or why there is none. */
export type CurrencyList = { key: string; currency: Target; shops: number };
/** `sold`: selling something gives it. `brief`: null for what is no known thing. */
export type ChosenCurrency = CurrencyList & { sold: boolean; brief: CurrencyBrief | null; givers: Givers };
export type KindList = { key: string; questKind: WebQuest['questKind']; quests: number };
export type ErrandList = {
	list: LabelRef;
	errands: {
		ref: EntityRef;
		questKind: WebQuest['questKind'];
		objectives: (Pick<Objective, 'position' | 'kind' | 'target' | 'targetTags' | 'quantity' | 'things' | 'numbers' | 'named'> & {
			/** What fits its condition: all, or the first few of many. null: not given. */
			matches: { total: number; rows: Target[] } | null;
		})[];
		rewards: Slot[][];
	}[];
};
/** Quests that name a character as their giver. null on a page: the entity is no character. */
export type GivenQuests = RelationGroup<'quests', EntityRef> & { unnamed: number; notShown: number; withheld: number };
/** What meets the condition of a goal can be a thousand items, so they come page by page. */
export type GoalPage = Omit<Objective, 'targetMatches'> & {
	matches: RelationGroup<'goal', Target> | null;
};
export type QuestPage = Omit<WebQuest, 'objectives' | 'completionRequires' | 'progressions' | 'relations'> & BacklinkGroups & {
	objectives: GoalPage[];
	/** Of both directions. Those that other quests state are `completion` among the backlinks too. */
	connections: ConnectionGroup[];
};
type WithDetail = WebItem | WebQuest | WebCharacter;
export type PageEntity = Exclude<WebEntity, WithDetail> | ((ItemPage | QuestPage | CharacterPage) & WithheldTexts);
/** `position`: among all shops, whatever the list is limited to. */
export type ListedShop = WebShop & { position: number };
/** One that sells, for the list of them. `places`: all shops for which it stands, itself first. */
export type Merchant = Pick<ListedShop, 'position' | 'merchant' | 'name' | 'currencies'> & { places: number[]; offers: number; /** It is called by who sells there. */ byMerchant: boolean };
/** `aims`: the quests with an objective that names it. `festivalQuests`: those that are likely for this festival. */
export type ShownProgression = WebProgression & { aims: Target[]; festivalQuests: FestivalQuest[] };
/** `parts`: what stands inside it and has no card of its own. `open`: the address asks for it. */
export type ListedCollection = WebCollection & { parts: ListedCollection[]; open: boolean };
export type ListRecord = ListedCollection | ShownProgression | WebRecipe;

/** What the ID in the address of a detail page stands for. */
const DETAILS: Partial<Record<View['id'], readonly EntityType[]>> = {
	G02: ['quest'],
	G03: ['quest'],
	G04: ['quest'],
	G05: ['character'],
	G07: ['recipe'],
	G10: ['tournament', 'shared_goal', 'bounty'],
	G11: ['landmark'],
	G13: ['tutorial'],
	G15: ['announcement'],
	I01V: ['item'],
	I02V: ['item']
};
/** Lists with a source so far; the items are in item-page.ts, the quests in quest-list.ts. The other views say that nothing is connected. */
const LINKS: Partial<Record<View['id'], EntityType>> = {
	G05: 'character'
};
const PROGRESSION_VIEWS = new Set<View['id']>(['G08', 'G09', 'G10']);

/** Only what the page shows: all texts of its own entities, and names and labels they refer to. */
export async function textsOf(source: PageSource, content: unknown, own: EntityRef[], locale: Locale): Promise<PageTexts> {
	const mentions = mentionsIn(content, own);
	const facts = factsByKey(await source.facts(allMentioned(mentions)));
	const wanted = wordsWanted(mentions, facts);
	const words = await source.words(wanted, locale);
	const placed = [...mentions.refs.values()].some((ref) => ref.type === 'progression');
	return pageTexts(mentions, facts, wanted, words, placed ? placesOf(await source.progressions()) : new Map());
}

/** Whether the address is one of a record that an operator has withdrawn. Asked when there is no page. */
export async function isNotShown(source: PageSource, view: View['id'], entityId: string): Promise<boolean> {
	for (const type of DETAILS[view] ?? []) if (await source.notShown({ type, id: entityId })) return true;
	return false;
}

/** A quest has one page: the errands' if it is in an errand list, otherwise the quests'. */
export async function viewOf(source: PageSource, view: View['id'], entityId: string): Promise<View['id']> {
	if (!DETAILS[view]?.includes('quest')) return view;
	const [quest] = await source.facts([{ type: 'quest', id: entityId }]);
	return quest ? (quest.errand ? 'G04' : 'G03') : view;
}

/** More than there are of any type. */
const ALL = 1_000_000;
/** One page of the names that lead to a page of their own. null: there is no such page. */
export async function namesPage(
	source: PageSource,
	filter: Parameters<PageSource['names']>[0],
	locale: Locale,
	page: number,
	/** A smaller number comes first. Those with a name still come before the others, and equal ones keep their order. */
	rank: ((id: string) => number) | null = null
) {
	const from = (page - 1) * LINKS_PER_PAGE;
	const { total, named, withheld, ids: all, notShown } = await source.names(filter, locale, rank ? 0 : from, rank ? ALL : LINKS_PER_PAGE);
	const ranked = (some: string[]) => some.toSorted((a, b) => rank!(a) - rank!(b));
	const ids = rank ? [...ranked(all.slice(0, named)), ...ranked(all.slice(named))].slice(from, from + LINKS_PER_PAGE) : all;
	const paging = pagingOf(total, page, LINKS_PER_PAGE);
	const refs = ids.map((id): EntityRef => ({ type: filter.type, id }));
	return paging && { total, named, unnamed: total - named - notShown.length, notShown: notShown.length, withheld, refs, paging };
}

const shownProgressions = async (source: PageSource, ids: string[]): Promise<ShownProgression[]> =>
	(await source.progressionRecords(ids)).map(({ record, aims, festivalQuests }) => ({ ...record, festivalQuests, aims: aims.map((ref) => ({ state: 'resolved', ref })) }));

/** Who gives the quests that reward an item, whose friendship its levels are of, and who sells it. */
async function giversOf(source: PageSource, all: Target[]): Promise<Givers> {
	const vias = new Map(all.flatMap((via) => (via.state === 'resolved' ? [[giverKey(via.ref), via.ref] as const] : [])));
	const quests = [...vias.values()].filter((r) => r.type === 'quest');
	const given = quests.length > 0 ? (await source.resultFacts(quests)).flatMap((f): [string, Target][] => (f.quest?.giver.state === 'resolved' ? [[giverKey(f.ref), f.quest.giver]] : [])) : [];
	const levels = [...vias.values()].some((r) => r.type === 'progression')
		? (await source.progressions()).flatMap(({ id, character }): [string, Target][] => (character.state === 'resolved' && vias.has(giverKey({ type: 'progression', id })) ? [[giverKey({ type: 'progression', id }), character]] : []))
		: [];
	const merchants = [...vias.values()].filter((r) => r.type === 'character').map((ref): [string, Target] => [giverKey(ref), { state: 'resolved', ref }]);
	return Object.fromEntries([...given, ...levels, ...merchants]);
}

/** Levels that open something and are nobody's: only the level has a name there, which stands among the texts of all of them. */
const levelsOf = (item: Pick<ItemPage, 'acquisition'>, givers: Givers): EntityRef[] => {
	const named = item.acquisition.flatMap((g) => g.rows).flatMap(({ via, level }) => (level !== null && via.state === 'resolved' && via.ref.type === 'progression' && !givers[giverKey(via.ref)] ? [via.ref] : []));
	return [...new Map(named.map((ref) => [ref.id, ref])).values()];
};

async function placeInCollections(source: PageSource, item: ItemPage): Promise<void> {
	if (!item.backlinks.some((b) => b.kind === 'collection' || b.kind === 'collection_reward')) return;
	// Their list has its own order, with groups inside other cards.
	const { spots } = collectionCards(await source.collectionOutline());
	item.backlinks = item.backlinks.map((b) => ({
		...b,
		rows: b.rows.map((row) => (row.ref.type === 'collection' ? { ...row, ...spots.get(row.ref.id) } : row))
	}));
}

export type ItemsTogether = { entities: ItemPage[]; givers: Givers; texts: PageTexts };
/** Several items as each has them on its page, in this order, without those that are not there. Their words are asked for once. */
export async function readItemsTogether(source: PageSource, ids: string[], locale: Locale): Promise<ItemsTogether> {
	const window = { list: null, page: 1, size: RELATIONS_PER_PAGE };
	const entities: ItemPage[] = [];
	for (const found of await source.items(ids, window)) {
		const item = itemPage(found, window);
		if (!item) continue;
		await placeInCollections(source, item);
		entities.push(item);
	}
	const givers = await giversOf(source, entities.flatMap((i) => i.acquisition.flatMap((g) => g.rows.map((r) => r.via))));
	return { entities, givers, texts: await textsOf(source, [entities, Object.values(givers)], [...entities.map(({ type, id }) => ({ type, id })), ...new Map(entities.flatMap((i) => levelsOf(i, givers)).map((ref) => [ref.id, ref])).values()], locale) };
}

/** `types`: what the ID can stand for. No two types share one. */
async function readEntity(
	source: PageSource,
	types: readonly EntityType[],
	id: string,
	locale: Locale,
	page: number,
	list: string | null,
	size = RELATIONS_PER_PAGE
): Promise<PageContent | null> {
	const refs = types.map((type): EntityRef => ({ type, id }));
	const ref = refs[0]!;
	let entity: PageEntity | null | undefined;
	let given: GivenQuests | null = null;
	let progressions: ShownProgression[] = [];
	if (ref.type === 'item' || ref.type === 'quest' || ref.type === 'character') {
		const window = { list, page, size };
		const found = await source.detail(ref, window);
		if (!found) return null;
		entity =
			found.type === 'item'
				? itemPage(found, window)
				: found.type === 'quest'
					? questPage(found, window)
					: characterPage(found, window);
	} else {
		if (list !== null || page !== 1) return null;
		const [found] = await source.entities(refs);
		entity = found as Exclude<WebEntity, WithDetail> | undefined;
	}
	if (!entity) return null;
	if (entity.type === 'item') await placeInCollections(source, entity);
	if (entity.type === 'character') {
		const quests = await namesPage(source, { type: 'quest', giver: entity.id }, locale, list === 'quests' ? page : 1);
		if (!quests) return null;
		const { total, unnamed, notShown, withheld, refs, paging } = quests;
		given = { key: 'quests', kind: 'quests', total, unnamed, notShown, withheld, rows: refs, paging };
		const idsOfLevels = entity.progressions.flatMap((t) => (t.state === 'resolved' ? [t.ref.id] : []));
		if (idsOfLevels.length > 0) progressions = await shownProgressions(source, idsOfLevels);
	}
	const givers = entity.type === 'item' ? await giversOf(source, entity.acquisition.flatMap((g) => g.rows.map((r) => r.via))) : null;
	const own: EntityRef[] = [entity, ...progressions].map(({ type, id }) => ({ type, id }));
	if (entity.type === 'item' && givers) own.push(...levelsOf(entity, givers));
	return {
		kind: 'entity',
		entity,
		progressions,
		given,
		...(givers && { givers }),
		texts: await textsOf(source, [entity, progressions, given?.rows.map((ref) => ({ ref })), Object.values(givers ?? {})], own, locale)
	};
}

/** `shop`: the merchant that is open, by its position. The list always has all of them that are asked for, so it has one page. */
async function readShops(source: PageSource, locale: Locale, page: number, list: string | null, read: ReadFilter, shop: number | null): Promise<PageContent | null> {
	const outline = namedShopsFirst(await source.shopOutline());
	const currencies = currencyLists(outline);
	const selected = currencies.find((c) => c.key === list) ?? null;
	if (page !== 1 || (list !== null && !selected) || (shop !== null && !outline.some((s) => s.position === shop))) return null;
	const { filter, ids } = await narrow(source, 'shops', read, locale);
	const positions = outline.map((s) => s.position);
	const all = (await source.shops(positions)).map((s, i): ListedShop => ({ ...s, position: positions[i]! }));
	const named = (s: ListedShop) => ({ position: s.position, merchant: s.merchant, name: s.name, currencies: s.currencies });
	const open = all.find((s) => s.position === shop) ?? null;
	const sold = selected !== null && (await source.outline('sales')).some((r) => r.marks.some((k) => k.key === givesMark(selected.key)));
	const brief = selected?.currency.state === 'resolved' ? await readCurrency(source, selected.currency.ref) : null;
	const givers = brief ? await giversOf(source, [...brief.ways, ...brief.uses].flatMap((g) => g.rows.map((r) => r.target))) : {};
	const texts = await textsOf(source, [all.map(named), open, currencies, filter, brief, Object.values(givers)], [], locale);
	const nameOf = (ref: EntityRef) => texts.texts.find((t) => t.field === 'name' && t.part === null && entityKey(t.ref) === entityKey(ref))?.text ?? null;
	const labelOf = (name: LabelRef | null | undefined) => (name && 'label' in name ? (texts.labels.find((l) => l.label === name.label)?.text ?? null) : null);
	const whoOf = (s: ListedShop) => (s.merchant.state === 'resolved' ? nameOf(s.merchant.ref) : null);
	const sellers = Map.groupBy(all, (s) => labelOf(s.name));
	/** Shops of different people have this name, so it says less than theirs. */
	const byMerchant = (s: ListedShop) => whoOf(s) !== null && new Set(sellers.get(labelOf(s.name))!.flatMap((o) => whoOf(o) ?? [])).size > 1;
	const merchants = joinShops(all, nameOf).map(({ shop: s, places }): Merchant => ({ ...named(s), places, offers: s.stock.length, byMerchant: byMerchant(s) }));
	return {
		kind: 'merchants',
		merchants: ids ? merchants.filter((m) => m.places.some((p) => ids.includes(String(p)))) : merchants,
		takers: selected ? merchants.filter((m) => shopsWith([m], selected.key).length > 0) : [],
		open: open && { shop: open, byMerchant: byMerchant(open), places: merchants.find((m) => m.places.includes(open.position))!.places },
		currencies,
		selected: selected && { ...selected, sold, brief, givers },
		filter,
		paging: { page: 1, pages: 1 },
		texts
	};
}

async function readErrands(source: PageSource, locale: Locale, page: number, read: ReadFilter): Promise<PageContent | null> {
	const { filter, ids } = await narrow(source, 'errands', read, locale);
	const outline = await source.errandOutline();
	const byId = new Map(outline.map((q) => [q.id, q]));
	const lists = Map.groupBy(ids ? ids.flatMap((id) => byId.get(id) ?? []) : outline, (q) => JSON.stringify(q.list));
	const found = slice([...lists.values()].flat(), page, ERRANDS_PER_PAGE);
	if (!found) return null;
	const errands = new Map((await source.errands(found.rows.map((q) => q.id))).map((e) => [e.ref.id, e]));
	const shown = [...Map.groupBy(found.rows, (q) => JSON.stringify(q.list)).values()].map(
		(quests): ErrandList => ({ list: quests[0]!.list, errands: quests.map((q) => errands.get(q.id)!) })
	);
	return { kind: 'errands', lists: shown, filter, paging: found.paging, texts: await textsOf(source, [shown, filter], [], locale) };
}

/** People, those without a name last. */
async function readPeople(source: PageSource, locale: Locale, page: number, read: ReadFilter): Promise<PageContent | null> {
	const people = await source.names({ type: 'character' }, locale, 0, 1_000_000);
	const { filter, ids } = await narrow(source, 'people', read, locale, new Set(people.ids));
	const nameless = new Set(people.ids.slice(people.named));
	const left = ids ? [...ids.filter((id) => !nameless.has(id)), ...ids.filter((id) => nameless.has(id))] : people.ids;
	const found = slice(left, page, LINKS_PER_PAGE);
	if (!found) return null;
	const refs = found.rows.map((id): EntityRef => ({ type: 'character', id }));
	const texts = await textsOf(source, [refs.map((ref) => ({ ref })), filter], [], locale);
	const notShown = left.filter((id) => people.notShown.includes(id)).length;
	const unnamed = left.filter((id) => nameless.has(id)).length - notShown;
	return { kind: 'links', refs, unnamed, notShown, withheld: ids ? 0 : people.withheld, filter, paging: found.paging, texts };
}

/** Recipes on one page: tiles, not cards. */
export const TILES_PER_PAGE = 48;
async function readRecipes(source: PageSource, locale: Locale, page: number, read: ReadFilter): Promise<PageContent | null> {
	const { filter, ids } = await narrow(source, 'recipes', read, locale);
	const start = (page - 1) * TILES_PER_PAGE;
	const paging = pagingOf(ids ? ids.length : filter.all, page, TILES_PER_PAGE);
	if (!paging) return null;
	const records = ids
		? ((await source.entities(ids.slice(start, start + TILES_PER_PAGE).map((id) => ({ type: 'recipe', id })))) as WebRecipe[])
		: (await source.records('recipe', start, TILES_PER_PAGE)).rows;
	const own = records.map(({ type, id }) => ({ type, id }));
	const texts = await textsOf(source, [records, filter], own, locale);
	return { kind: 'records', records, filter, paging, texts };
}

/** `list`: the anchor of a group that is open. */
async function readCollections(source: PageSource, locale: Locale, page: number, list: string | null): Promise<PageContent | null> {
	const { pages, spots } = collectionCards(await source.collectionOutline());
	const cards = pages[page - 1];
	const open = list === null ? null : [...spots].find(([id, spot]) => spot.page === page && spot.part === id && collectionAnchor(id) === list)?.[0];
	if (!cards || open === undefined) return null;
	const idsOf = (card: CollectionCard): string[] => [card.id, ...card.parts.flatMap(idsOf)];
	const refs = cards.flatMap(idsOf).map((id): EntityRef => ({ type: 'collection', id }));
	const byId = new Map((await source.entities(refs)).map((e) => [e.id, e as WebCollection]));
	const recordsOf = (some: CollectionCard[]): ListedCollection[] =>
		some.flatMap(({ id, parts }) => {
			const record = byId.get(id);
			return record ? [{ ...record, parts: recordsOf(parts), open: id === open }] : [];
		});
	const records = recordsOf(cards);
	const texts = await textsOf(source, [records, []], refs, locale);
	const named = mentionsIn(records, []).refs;
	texts.collections = [...spots].flatMap(([id, spot]) => (named.has(entityKey({ type: 'collection', id })) ? [{ id, ...spot }] : []));
	return { kind: 'records', records, filter: null, paging: { page, pages: pages.length }, texts };
}

/**
 * Returns null when the ID is not published or the page does not exist. `list` says which of the
 * lists on a detail page `page` counts in; the other lists stay at their first page. `read` narrows a list
 * that can be narrowed.
 */
export type ItemContent = Extract<PageContent, { kind: 'entity' }> & { entity: ItemPage };
/** So many of each list stand where all of a thing is laid open. */
const OPEN_ROWS = 200;
export async function readWhole(source: PageSource, id: string, locale: Locale, page = 1, list: string | null = null): Promise<ItemContent | null> {
	const found = await readEntity(source, ['item'], id, locale, page, list, OPEN_ROWS);
	return found?.kind === 'entity' && found.entity.type === 'item' ? { ...found, entity: found.entity } : null;
}
export async function readPage(
	source: PageSource,
	view: View,
	entityId: string | null,
	locale: Locale,
	page = 1,
	list: string | null = null,
	read: ReadFilter = NO_FILTER,
	shop: number | null = null
): Promise<PageContent | null> {
	if (entityId !== null) {
		const types = DETAILS[view.id];
		return types ? readEntity(source, types, entityId, locale, page, list) : null;
	}
	if (view.id === 'G06') return readShops(source, locale, page, list, read, shop);
	if (shop !== null) return null;

	if (view.id === 'I03V') return readCollections(source, locale, page, list);

	if (list !== null) return null;
	const linkType = LINKS[view.id];
	if (view.id === 'G05') return readPeople(source, locale, page, read);
	if (linkType) {
		const found = await namesPage(source, { type: linkType }, locale, page);
		if (!found) return null;
		const { refs, unnamed, notShown, withheld, paging } = found;
		const texts = await textsOf(source, refs.map((ref) => ({ ref })), [], locale);
		return { kind: 'links', refs, unnamed, notShown, withheld, filter: null, paging, texts };
	}
	if (view.id === 'G04') return readErrands(source, locale, page, read);
	if (view.id === 'G07') return readRecipes(source, locale, page, read);

	const listed = PROGRESSION_VIEWS.has(view.id) && progressionLists(await source.progressions()).get(view.id);
	if (!listed) return page === 1 ? { kind: 'not_connected' } : null;
	const found = slice(listed, page, RECORDS_PER_PAGE);
	if (!found) return null;
	const records = await shownProgressions(source, found.rows.map((p) => p.id));
	const own = records.map(({ type, id }) => ({ type, id }));
	return { kind: 'records', records, filter: null, paging: found.paging, texts: await textsOf(source, [records, []], own, locale) };
}

/** The invented data that the site shows without a store. */
export const sampleSource = createMemorySource(sample);
