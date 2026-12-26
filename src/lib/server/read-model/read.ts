import type { Locale } from '../../contracts/locales.ts';
import type { View } from '../../contracts/views.ts';
import {
	ACQUISITION_METHODS,
	USES,
	type Acquisition,
	type EntityRef,
	type EntityType,
	QUEST_KINDS,
	type KindRow,
	type LabelRef,
	type LabelRow,
	type Objective,
	type Slot,
	type Target,
	type TemplateRow,
	type TextRow,
	type WebCollection,
	type ItemUse,
	type WebEntity,
	type WebItem,
	type WebProgression,
	type WebQuest,
	type WebRecipe,
	type WebShop
} from '../../contracts/web.ts';
import { sample } from './sample.ts';

/** `fallback` is set when the text is not in the requested language. */
type InLocale<Row> = Omit<Row, 'locale'> & { fallback: 'ja' | 'en' | null };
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
			unnamed: number;
			/** Only for quests: the kinds there are, and which of them the page is limited to. */
			kinds: KindList[];
			selected: KindList | null;
			paging: Paging;
			texts: PageTexts;
	  }
	/** Records without a page of their own, shown in full. */
	| {
			kind: 'records';
			records: ListRecord[];
			/** Only for shops: the currencies they state, and which of them the page is limited to. */
			currencies: CurrencyList[];
			selected: CurrencyList | null;
			paging: Paging;
			texts: PageTexts;
	  }
	/** Quests of the errand lists, list by list. */
	| { kind: 'errands'; lists: ErrandList[]; paging: Paging; texts: PageTexts }
	| {
			kind: 'entity';
			entity: PageEntity;
			progressions: WebProgression[];
			given: GivenQuests | null;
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
export type ItemPage = Omit<WebItem, 'acquisition' | 'uses'> & {
	acquisition: RelationGroup<Acquisition['method'], Acquisition>[];
	uses: RelationGroup<ItemUse['use'], ItemUse>[];
};
/** `key` names the list in the address: the ID of the currency, or why there is none. */
export type CurrencyList = { key: string; currency: Target; shops: number };
export type KindList = { key: string; questKind: WebQuest['questKind']; quests: number };
export type ErrandList = {
	list: LabelRef;
	errands: {
		ref: EntityRef;
		questKind: WebQuest['questKind'];
		objectives: Pick<Objective, 'position' | 'kind' | 'target' | 'targetTags' | 'quantity'>[];
		rewards: Slot[][];
	}[];
};
/** Quests that name a character as their giver. null on a page: the entity is no character. */
export type GivenQuests = RelationGroup<'quests', EntityRef> & { unnamed: number };
/** What meets the condition of a goal can be a thousand items, so they come page by page. */
export type GoalPage = Omit<Objective, 'targetMatches'> & {
	matches: RelationGroup<'goal', Target> | null;
};
export type QuestPage = Omit<WebQuest, 'objectives'> & { objectives: GoalPage[] };
export type PageEntity = Exclude<WebEntity, WebItem | WebQuest> | ItemPage | QuestPage;
export type ListRecord = WebCollection | WebProgression | WebRecipe | WebShop;

/** What the ID in the address of a detail page stands for. */
const DETAILS: Partial<Record<View['id'], EntityType>> = {
	G02: 'quest',
	G03: 'quest',
	G04: 'quest',
	G05: 'character',
	G07: 'recipe',
	I01V: 'item',
	I02V: 'item'
};
/** Lists with a source so far; the items are in item-page.ts. The other views say that nothing is connected. */
const LINKS: Partial<Record<View['id'], EntityType>> = {
	G02: 'quest',
	G03: 'quest',
	G05: 'character'
};
const RECORDS: Partial<Record<View['id'], ListRecord['type']>> = {
	G06: 'shop',
	G07: 'recipe',
	I03V: 'collection'
};
const LINKS_PER_PAGE = 50;
const RECORDS_PER_PAGE = 10;
const OFFERS_PER_PAGE = 100;
const RELATIONS_PER_PAGE = 50;
const ERRANDS_PER_PAGE = 50;
/** Progressions that belong to no character. */
const PROGRESSION_VIEW = { house: 'G08', guild: 'G09', festival: 'G10' } as const;

const entityKey = (ref: EntityRef) => `${ref.type}|${ref.id}`;
/**
 * `unavailable` would tell that something exists and is not published, so it never leaves the
 * server: a page gets the same word as for any other thing that is not confirmed.
 */
export function conceal<T>(value: T): T {
	if (Array.isArray(value)) return value.map(conceal) as T;
	if (typeof value !== 'object' || value === null) return value;
	return Object.fromEntries(
		Object.entries(value).map(([k, v]) => [
			k,
			k === 'state' && v === 'unavailable' ? 'unresolved' : conceal(v)
		])
	) as T;
}
/** What the pages are made from; null: invented sample data. */
export const release = sample.release;
export const published = conceal({ entities: sample.entities, shops: sample.shops });
const entities = new Map(published.entities.map((e) => [entityKey(e), e]));
export const entityOf = (ref: EntityRef) => entities.get(entityKey(ref));
/** In an errand list, even if the list has no name. `not_given`: the export does not have the field. */
const isErrand = (e: WebEntity | undefined): e is WebQuest & { errandGroup: LabelRef } =>
	e?.type === 'quest' && e.errandGroup !== null && e.errandGroup.state !== 'not_given';

/** View → its progressions. What has neither a character nor a known kind comes last on the last view. */
export function progressionLists(all: WebEntity[]): Map<View['id'], WebProgression[]> {
	const free = all.filter((e): e is WebProgression => e.type === 'progression' && e.character.state !== 'resolved');
	const viewOfKind = (p: WebProgression) =>
		Object.hasOwn(PROGRESSION_VIEW, p.progressionKind)
			? PROGRESSION_VIEW[p.progressionKind as keyof typeof PROGRESSION_VIEW]
			: null;
	const lists = Map.groupBy(
		[...free.filter(viewOfKind), ...free.filter((p) => !viewOfKind(p))],
		(p): View['id'] => viewOfKind(p) ?? PROGRESSION_VIEW.festival
	);
	return lists;
}
const progressions = progressionLists(published.entities);
const places = new Map<string, Place>();
for (const e of published.entities)
	if (e.type === 'progression' && e.character.state === 'resolved')
		places.set(e.id, { progression: e.id, view: 'G05', entityId: e.character.ref.id, page: 1 });
for (const [view, list] of progressions)
	list.forEach(({ id }, i) =>
		places.set(id, { progression: id, view, entityId: null, page: Math.floor(i / RECORDS_PER_PAGE) + 1 })
	);

/** A quest has one page: the errands' if it is in an errand list, otherwise the quests'. */
export function viewOf(view: View['id'], entityId: string): View['id'] {
	if (DETAILS[view] !== 'quest') return view;
	const quest = entities.get(entityKey({ type: 'quest', id: entityId }));
	return quest ? (isErrand(quest) ? 'G04' : 'G03') : view;
}

/** One row per key: in the requested language, else in English, else in Japanese. */
export function inLocale<Row extends { locale: Locale }>(
	rows: Row[],
	locale: Locale,
	keyOf: (row: Row) => string
): Map<string, InLocale<Row>> {
	const result = new Map<string, InLocale<Row>>();
	for (const from of [locale, 'en', 'ja'] as const)
		for (const row of rows) {
			if (row.locale !== from) continue;
			const key = keyOf(row);
			if (result.has(key)) continue;
			const { locale: written, ...rest } = row;
			result.set(key, { ...rest, fallback: written === locale ? null : (written as 'en' | 'ja') });
		}
	return result;
}

export const textKey = ({ ref, part, field }: Pick<TextRow, 'ref' | 'part' | 'field'>) =>
	JSON.stringify([ref.type, ref.id, part?.kind, part?.position, field]);

type Index = {
	texts: Map<string, PageText[]>;
	templates: Map<string, InLocale<TemplateRow>[]>;
	labels: Map<string, InLocale<LabelRow>>;
	kinds: Map<string, InLocale<KindRow>>;
};
const indexes = new Map<Locale, Index>();

function indexOf(locale: Locale): Index {
	let index = indexes.get(locale);
	if (!index) {
		index = {
			texts: Map.groupBy(inLocale(sample.texts, locale, textKey).values(), (t) => entityKey(t.ref)),
			templates: Map.groupBy(inLocale(sample.templates, locale, textKey).values(), (t) =>
				entityKey(t.ref)
			),
			labels: inLocale(sample.labels, locale, (row) => String(row.label)),
			kinds: inLocale(sample.kinds, locale, (row) => row.questKind)
		};
		indexes.set(locale, index);
	}
	return index;
}

const isName = (t: PageText) => t.field === 'name' && t.part === null;

/** Only what the page shows: all texts of its own entities, and names and labels they refer to. */
export function textsFor(content: unknown, own: EntityRef[], locale: Locale): PageTexts {
	const index = indexOf(locale);
	const refs = new Set<string>();
	const labels = new Set<string>();
	const kinds = new Set<string>();
	const visit = (value: unknown): void => {
		if (typeof value !== 'object' || value === null) return;
		if ('ref' in value) refs.add(entityKey(value.ref as EntityRef));
		if ('label' in value && typeof value.label === 'number') labels.add(String(value.label));
		if ('questKind' in value) kinds.add(String(value.questKind));
		for (const inner of Object.values(value)) visit(inner);
	};
	visit(content);
	const ownKeys = new Set(own.map(entityKey));
	const products = [...refs, ...ownKeys].flatMap((key) => {
		const recipe = entities.get(key);
		return recipe?.type === 'recipe' && recipe.output.state === 'resolved'
			? [{ recipe: recipe.id, output: recipe.output.ref }]
			: [];
	});
	for (const { output } of products) refs.add(entityKey(output));
	return {
		texts: [
			...[...ownKeys].flatMap((key) => index.texts.get(key) ?? []),
			...[...refs]
				.filter((key) => !ownKeys.has(key))
				.flatMap((key) => index.texts.get(key)?.filter(isName) ?? [])
		],
		templates: [...ownKeys].flatMap((key) => index.templates.get(key) ?? []),
		labels: [...labels].flatMap((key) => index.labels.get(key) ?? []),
		kinds: [...kinds].flatMap((key) => index.kinds.get(key) ?? []),
		errands: [...refs, ...ownKeys].flatMap((key) => {
			const entity = entities.get(key);
			return isErrand(entity) ? [entity.id] : [];
		}),
		products,
		places: [...refs].flatMap((key) => {
			const entity = entities.get(key);
			return (entity?.type === 'progression' && places.get(entity.id)) || [];
		})
	};
}

/** null: there is no such page. */
function slice<T>(all: T[], page: number, size: number): { rows: T[]; paging: Paging } | null {
	const pages = Math.max(1, Math.ceil(all.length / size));
	if (page > pages) return null;
	return { rows: all.slice((page - 1) * size, page * size), paging: { page, pages } };
}

const NOT_STATED: Target = { state: 'not_given' };
/** A shop without any currency is listed too: then the export does not state one. */
const currenciesOf = (shop: WebShop) => (shop.currencies.length > 0 ? shop.currencies : [NOT_STATED]);
const currencyKey = (t: Target) => (t.state === 'resolved' ? t.ref.id : t.state);

/** The shops by currency, most common first; a gap comes last. */
export function currencyLists(shops: WebShop[]): CurrencyList[] {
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
export const shopsWith = (shops: WebShop[], key: string) =>
	shops.filter((s) => currenciesOf(s).some((t) => currencyKey(t) === key));

/** The quests by kind. Quests without a known kind have lists too, at the end. */
export function kindLists(quests: WebQuest[]): KindList[] {
	return [...QUEST_KINDS, 'unknown' as const, 'not_given' as const].flatMap((questKind) => {
		const count = quests.filter((q) => q.questKind === questKind).length;
		return count > 0 ? [{ key: questKind, questKind, quests: count }] : [];
	});
}

/** null: the address names a list or a page that the quest does not have. */
export function groupMatches(
	quest: WebQuest,
	list: string | null,
	page: number,
	size = RELATIONS_PER_PAGE
): QuestPage | null {
	let known = list === null && page === 1;
	const objectives: GoalPage[] = [];
	for (const { targetMatches: all, ...goal } of quest.objectives) {
		const key = `goal-${goal.position}`;
		const found = all && slice(all, key === list ? page : 1, size);
		if (all && !found) return null;
		if (found && key === list) known = true;
		objectives.push({ ...goal, matches: found && { key, kind: 'goal', total: all!.length, ...found } });
	}
	return known ? { ...quest, objectives } : null;
}

/** The quests of a giver. null: there is no such page. */
export function questsGivenBy(
	characterId: string,
	all: WebEntity[],
	isNamed: (e: WebEntity) => boolean,
	page: number,
	size = LINKS_PER_PAGE
): GivenQuests | null {
	const quests = all.filter(
		(e) => e.type === 'quest' && e.giver.state === 'resolved' && e.giver.ref.id === characterId
	);
	const named = quests.filter(isNamed).map(({ type, id }) => ({ type, id }));
	const found = slice(named, page, size);
	return (
		found && {
			key: 'quests',
			kind: 'quests',
			total: quests.length,
			unnamed: quests.length - named.length,
			...found
		}
	);
}

/**
 * Shops differ from two offers to more than a hundred, so a page ends when either limit is reached.
 * A shop is never split. null: there is no such page.
 */
export function sliceShops(
	shops: WebShop[],
	page: number,
	{ records = RECORDS_PER_PAGE, offers = OFFERS_PER_PAGE } = {}
): { rows: WebShop[]; paging: Paging } | null {
	const pages: WebShop[][] = [[]];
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

/** null: the address names a list or a page that the item does not have. */
export function groupRelations(
	item: WebItem,
	list: string | null,
	page: number,
	size = RELATIONS_PER_PAGE
): ItemPage | null {
	const group = <Kind extends string, Row>(prefix: string, kinds: readonly Kind[], rows: Row[], kindOf: (row: Row) => Kind) =>
		kinds.flatMap((kind): (RelationGroup<Kind, Row> | null)[] => {
			const all = rows.filter((row) => kindOf(row) === kind);
			if (all.length === 0) return [];
			const key = `${prefix}-${kind}`;
			const found = slice(all, key === list ? page : 1, size);
			return [found && { key, kind, total: all.length, ...found }];
		});
	const acquisition = group('get', ACQUISITION_METHODS, item.acquisition, (a) => a.method);
	const uses = group('use', USES, item.uses, (u) => u.use);
	const groups = [...acquisition, ...uses];
	if (groups.includes(null)) return null;
	if (list === null ? page !== 1 : !groups.some((g) => g?.key === list)) return null;
	return {
		...item,
		acquisition: acquisition.filter((g) => g !== null),
		uses: uses.filter((g) => g !== null)
	};
}

/**
 * Returns null when the ID is not published or the page does not exist. `list` says which of the
 * lists on a detail page `page` counts in; the other lists stay at their first page.
 */
export function readPage(
	view: View,
	entityId: string | null,
	locale: Locale,
	page = 1,
	list: string | null = null
): PageContent | null {
	if (entityId !== null) {
		const type = DETAILS[view.id];
		const found = type && entities.get(entityKey({ type, id: entityId }));
		if (!found) return null;
		const { texts } = indexOf(locale);
		const given =
			found.type === 'character' && (list === 'quests' || (list === null && page === 1))
				? questsGivenBy(
						found.id,
						published.entities,
						(e) => texts.get(entityKey(e))?.some(isName) ?? false,
						page
					)
				: null;
		if (found.type === 'character' ? !given : !['item', 'quest'].includes(found.type) && (list !== null || page !== 1))
			return null;
		const entity =
			found.type === 'item'
				? groupRelations(found, list, page)
				: found.type === 'quest'
					? groupMatches(found, list, page)
					: found;
		if (!entity) return null;
		const progressions =
			entity.type === 'character'
				? entity.progressions.flatMap((t) => {
						const found = t.state === 'resolved' && entities.get(entityKey(t.ref));
						return found && found.type === 'progression' ? [found] : [];
					})
				: [];
		const own = [entity, ...progressions].map(({ type, id }) => ({ type, id }));
		return {
			kind: 'entity',
			entity,
			progressions,
			given,
			texts: textsFor([entity, progressions, given?.rows.map((ref) => ({ ref }))], own, locale)
		};
	}

	const linkType = LINKS[view.id];
	const recordType = RECORDS[view.id];
	const currencies = recordType === 'shop' ? currencyLists(published.shops) : [];
	const selected = currencies.find((c) => c.key === list) ?? null;
	const kinds = linkType === 'quest' ? kindLists(published.entities.filter((e) => e.type === 'quest')) : [];
	const kind = kinds.find((k) => k.key === list) ?? null;
	if (list !== null && !selected && !kind) return null;
	const listed = progressions.get(view.id);
	if (recordType || listed) {
		const found: { rows: ListRecord[]; paging: Paging } | null =
			recordType === 'shop'
				? sliceShops(selected ? shopsWith(published.shops, selected.key) : published.shops, page)
				: slice<ListRecord>(
						listed ??
							published.entities.filter((e): e is WebCollection | WebRecipe => e.type === recordType),
						page,
						RECORDS_PER_PAGE
					);
		if (!found) return null;
		const own = found.rows.flatMap((r) => (r.type === 'shop' ? [] : [{ type: r.type, id: r.id }]));
		return {
			kind: 'records',
			records: found.rows,
			currencies,
			selected,
			paging: found.paging,
			texts: textsFor([found.rows, currencies], own, locale)
		};
	}

	if (view.id === 'G04') {
		const lists = Map.groupBy(published.entities.filter(isErrand), (q) => JSON.stringify(q.errandGroup));
		const found = slice([...lists.values()].flat(), page, ERRANDS_PER_PAGE);
		if (!found) return null;
		const shown = [...Map.groupBy(found.rows, (q) => JSON.stringify(q.errandGroup)).values()].map(
			(quests): ErrandList => ({
				list: quests[0]!.errandGroup,
				errands: quests.map(({ type, id, questKind, objectives, rewards }) => ({
					ref: { type, id },
					questKind,
					objectives: objectives.map(({ position, kind, target, targetTags, quantity }) => ({
						position,
						kind,
						target,
						targetTags,
						quantity
					})),
					rewards
				}))
			})
		);
		return { kind: 'errands', lists: shown, paging: found.paging, texts: textsFor(shown, [], locale) };
	}

	if (!linkType) return page === 1 ? { kind: 'not_connected' } : null;
	const { texts } = indexOf(locale);
	const all = published.entities.filter(
		(e) => e.type === linkType && (!kind || (e.type === 'quest' && e.questKind === kind.questKind))
	);
	const named = all.filter((e) => texts.get(entityKey(e))?.some(isName));
	const found = slice(named, page, LINKS_PER_PAGE);
	if (!found) return null;
	const refs = found.rows.map(({ type, id }) => ({ type, id }));
	return {
		kind: 'links',
		refs,
		unnamed: all.length - named.length,
		kinds,
		selected: kind,
		paging: found.paging,
		texts: textsFor([refs.map((ref) => ({ ref })), kinds], [], locale)
	};
}
