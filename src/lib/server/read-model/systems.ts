import { isGuidance, type GuidanceEntity, type GuidanceType, type WebAnnouncement } from '../../contracts/guidance.ts';
import { isListed, type ListedEntity, type ListedType } from '../../contracts/listed.ts';
import type { Claim, ItemSystems, Offering, WebGuildRole } from '../../contracts/systems.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { View } from '../../contracts/views.ts';
import type { EntityRef, WebItem } from '../../contracts/web.ts';
import { NO_FILTER, type ReadFilter } from '../../filters.ts';
import { currencyEntries, currencyRefs, type CurrencyEntry } from './currency.ts';
import { pagingOf, ROWS_PER_PAGE } from './lists.ts';
import { narrow, type Filter } from './narrow.ts';
import { readPage, textsOf, type PageContent, type PageTexts, type Paging } from './read.ts';
import type { Goods, PageSource } from './source.ts';

/** Lists that a view shows beside what it has already. The key is in the address. */
export const SECTIONS = [
	'goods',
	'currencies',
	'sales',
	'resources',
	'harvest',
	'buildings',
	'houses',
	'roles',
	'offerings',
	'emotes',
	'mounts',
	'events',
	'shared_goals',
	'bounties',
	'tournaments',
	'landmarks',
	'signs',
	'chat_expressions',
	'tutorials',
	'controls',
	'settings',
	'announcements'
] as const;
export type Section = (typeof SECTIONS)[number];
/** Lists of records with a page of their own. */
const GUIDANCE = {
	tournaments: 'tournament',
	landmarks: 'landmark',
	tutorials: 'tutorial',
	announcements: 'announcement'
} as const satisfies Partial<Record<Section, GuidanceType>>;
export type GuidanceSection = keyof typeof GUIDANCE;
/** The same without filters: there are few of them. */
const LISTED = {
	shared_goals: 'shared_goal',
	bounties: 'bounty',
	signs: 'sign',
	chat_expressions: 'chat_expression',
	controls: 'control',
	settings: 'setting'
} as const satisfies Partial<Record<Section, ListedType>>;
export type ListedSection = keyof typeof LISTED;
const isListedSection = (s: Section): s is ListedSection => Object.hasOwn(LISTED, s);
const isGuidanceSection = (s: Section): s is GuidanceSection => Object.hasOwn(GUIDANCE, s);
type ItemSection = Exclude<Section, 'goods' | 'currencies' | 'sales' | 'roles' | 'events' | GuidanceSection | ListedSection>;

const VIEW_SECTIONS: Partial<Record<View['id'], readonly Section[]>> = {
	G06: ['goods', 'currencies', 'sales'],
	G07: ['resources', 'harvest'],
	G08: ['buildings', 'houses'],
	G09: ['roles', 'offerings'],
	G10: ['events', 'shared_goals', 'bounties', 'tournaments'],
	G11: ['mounts', 'landmarks', 'signs'],
	G12: ['emotes', 'chat_expressions'],
	G13: ['controls', 'tutorials', 'settings'],
	G15: ['announcements']
};
const SYSTEM = {
	resources: 'resource',
	harvest: 'harvestSource',
	buildings: 'building',
	houses: 'house',
	offerings: 'offering',
	emotes: 'emote',
	mounts: 'mount'
} as const satisfies Record<ItemSection, keyof ItemSystems>;
/** Entries that take many lines each, so that a page stays readable on a phone. */
const LONG_ROWS_PER_PAGE = 20;
/** Read as one table, where a part would be of no use. */
const WHOLE: readonly Section[] = ['controls', 'settings', 'offerings'];
const WHOLE_PER_PAGE = 500;
const LONG_ROWS: readonly Section[] = ['goods', 'buildings', 'tutorials', 'announcements'];
/** Offers of one thing, and offers that ask for it, in the list of goods. The page of the item has all. */
const GOODS_ENTRIES = 3;

/** An offering can have dozens of recipients: a list counts them, the page of the item names them. */
export type OfferingRow = Pick<Offering[number], 'settings' | 'contribution'> & {
	recipients: Claim<{ kinds: NonNullable<Offering[number]['recipients']['value']>['kinds']; count: number; stated?: NonNullable<Offering[number]['recipients']['value']>['stated'] }>;
	suitability: Claim<{ minLevel: number | null; maxLevel: number | null }> | null;
};
export type SectionContent = { kind: 'section'; filter: Filter | null; paging: Paging; texts: PageTexts } & (
	| { section: Exclude<ItemSection, 'offerings'>; rows: { ref: EntityRef; systems: ItemSystems }[] }
	| { section: 'offerings'; offerings: { ref: EntityRef; variants: OfferingRow[] }[] }
	| { section: 'goods'; goods: Goods[] }
	| { section: 'currencies'; currencies: CurrencyEntry[] }
	| { section: 'sales'; sales: { ref: EntityRef; sell: WebItem['sell'] }[] }
	| { section: 'roles'; roles: WebGuildRole[] }
	| { section: GuidanceSection; records: GuidanceEntity[] }
	| { section: 'events'; events: WebAnnouncement[] }
	| { section: ListedSection; listed: ListedEntity[] }
);
/** null: what the view shows besides these lists. */
export type SectionLink = { key: Section | null; count: number | null };

/** The value changes, its state never does. */
function mapClaim<A, B>(claim: Claim<A>, change: (value: A) => B): Claim<B> {
	return claim.value === null
		? { state: claim.state as 'unknown', value: null, reasons: claim.reasons }
		: { state: claim.state as 'candidate', value: change(claim.value), reasons: claim.reasons };
}
export const offeringRow = (o: Offering[number]): OfferingRow => ({
	settings: o.settings,
	contribution: o.contribution,
	recipients: mapClaim(o.recipients, ({ kinds, recipients, stated }) => ({ kinds, count: recipients.length, ...(stated && { stated }) })),
	suitability: o.suitability && mapClaim(o.suitability, ({ minLevel, maxLevel }) => ({ minLevel, maxLevel }))
});

/**
 * One page of the items with this system, those without a name after all others, and otherwise in the
 * order of the export. For a system of which there are few.
 */
async function namedFirst(source: PageSource, system: keyof ItemSystems, locale: Locale, offset: number, size: number) {
	const { total } = await source.systemItems(system, 0, 0);
	const { rows } = await source.systemItems(system, 0, total);
	const refs = rows.map(({ id }) => ({ type: 'item' as const, id }));
	const { texts } = await source.words({ own: [], named: refs, labels: [], kinds: [] }, locale);
	const named = new Set(texts.map((t) => t.ref.id));
	const ordered = [...rows.filter((r) => named.has(r.id)), ...rows.filter((r) => !named.has(r.id))];
	return { total, rows: ordered.slice(offset, offset + size) };
}

/** Records with these IDs, in this order. */
async function recordsOf(source: PageSource, type: GuidanceType, ids: string[]): Promise<GuidanceEntity[]> {
	const found = new Map((await source.entities(ids.map((id) => ({ type, id })))).map((e) => [e.id, e]));
	return ids.flatMap((id) => {
		const e = found.get(id);
		return e && isGuidance(e) ? e : [];
	});
}

async function readSection(
	source: PageSource,
	section: Section,
	locale: Locale,
	page: number,
	size: number,
	read: ReadFilter
): Promise<SectionContent | null> {
	const offset = (page - 1) * size;
	if (section === 'currencies') {
		const all = await currencyRefs(source);
		const paging = pagingOf(all.length, page, size);
		if (!paging) return null;
		const currencies = await currencyEntries(source, all.slice(offset, offset + size));
		return { kind: 'section', section, currencies, filter: null, paging, texts: await textsOf(source, currencies, [], locale) };
	}
	if (section === 'goods') {
		const { filter, ids } = await narrow(source, 'goods', read, locale);
		const all = ids ?? (await source.outline('goods')).map((r) => r.id);
		const paging = pagingOf(all.length, page, size);
		if (!paging) return null;
		const goods = await source.goods(all.slice(offset, offset + size), GOODS_ENTRIES);
		return { kind: 'section', section, goods, filter, paging, texts: await textsOf(source, [goods.map((g) => ({ ref: { type: 'item', id: g.id }, ...g })), filter], [], locale) };
	}
	if (section === 'sales') {
		const { filter, ids } = await narrow(source, 'sales', read, locale);
		const all = ids ?? (await source.outline('sales')).map((r) => r.id);
		const paging = pagingOf(all.length, page, size);
		if (!paging) return null;
		const sales = (await source.sales(all.slice(offset, offset + size))).map(({ id, sell }) => ({ ref: { type: 'item' as const, id }, sell }));
		return { kind: 'section', section, sales, filter, paging, texts: await textsOf(source, [sales, filter], [], locale) };
	}
	if (section === 'roles') {
		const { total, rows } = await source.records('guild_role', offset, size);
		const paging = pagingOf(total, page, size);
		if (!paging) return null;
		const own = rows.map(({ type, id }) => ({ type, id }));
		return { kind: 'section', section, roles: rows, filter: null, paging, texts: await textsOf(source, rows, own, locale) };
	}
	if (section === 'events') {
		const { filter, ids } = await narrow(source, 'events', read, locale);
		const all = ids ?? (await source.outline('events')).map((r) => r.id);
		const paging = pagingOf(all.length, page, size);
		if (!paging) return null;
		const events = (await recordsOf(source, 'announcement', all.slice(offset, offset + size))).filter((e) => e.type === 'announcement');
		const own = events.map(({ type, id }) => ({ type, id }));
		return { kind: 'section', section, events, filter, paging, texts: await textsOf(source, [events, filter], own, locale) };
	}
	if (isListedSection(section)) {
		const { total, rows } = await source.records<ListedType>(LISTED[section], offset, size);
		const paging = pagingOf(total, page, size);
		if (!paging) return null;
		const listed = rows.filter((r) => isListed(r));
		const own = listed.map(({ type, id }) => ({ type, id }));
		return { kind: 'section', section, listed, filter: null, paging, texts: await textsOf(source, listed, own, locale) };
	}
	if (isGuidanceSection(section)) {
		const { filter, ids } = section === 'announcements' ? { filter: null, ids: null } : await narrow(source, section, read, locale);
		const type = GUIDANCE[section];
		const { total, rows } = ids
			? { total: ids.length, rows: await recordsOf(source, type, ids.slice(offset, offset + size)) }
			: await source.records(type, offset, size);
		const paging = pagingOf(total, page, size);
		if (!paging) return null;
		const own = rows.map(({ type, id }) => ({ type, id }));
		return { kind: 'section', section, records: rows, filter, paging, texts: await textsOf(source, [rows, filter], own, locale) };
	}
	// There are only a few houses and mounts.
	const narrowed = section === 'houses' || section === 'mounts' ? null : await narrow(source, section, read, locale);
	const filter = narrowed && narrowed.filter;
	const ids = narrowed && narrowed.ids;
	const { total, rows } = ids
		? { total: ids.length, rows: await source.systemsOf(SYSTEM[section], ids.slice(offset, offset + size)) }
		: await (section === 'emotes'
				? namedFirst(source, SYSTEM[section], locale, offset, size)
				: source.systemItems(SYSTEM[section], offset, size));
	const paging = pagingOf(total, page, size);
	if (!paging) return null;
	const found = rows.map(({ id, systems }) => ({ ref: { type: 'item' as const, id }, systems }));
	if (section === 'offerings') {
		const offerings = found.map(({ ref, systems }) => ({ ref, variants: systems.offering!.map(offeringRow) }));
		return { kind: 'section', section, offerings, filter, paging, texts: await textsOf(source, [offerings, filter], [], locale) };
	}
	return { kind: 'section', section, rows: found, filter, paging, texts: await textsOf(source, [found, filter], [], locale) };
}

/**
 * A list of a view with the lists beside it, all from one source. If the view shows nothing by itself
 * yet, the first of these lists takes its place. null: there is no such list or page.
 */
export async function readWithSections(
	source: PageSource,
	view: View,
	locale: Locale,
	page: number,
	list: string | null,
	size?: number,
	read: ReadFilter = NO_FILTER,
	shop: number | null = null
): Promise<{ content: PageContent | SectionContent | null; sections: SectionLink[] }> {
	const offered: { key: Section; count: number }[] = [];
	for (const key of VIEW_SECTIONS[view.id] ?? []) {
		const { total } = await (key === 'currencies'
			? currencyRefs(source).then((all) => ({ total: all.length }))
			: key === 'sales' || key === 'goods' || key === 'events'
			? source.outline(key).then((rows) => ({ total: rows.length }))
			: key === 'roles'
			? source.records('guild_role', 0, 0)
			: isGuidanceSection(key)
				? source.records(GUIDANCE[key], 0, 0)
				: isListedSection(key)
				? source.records(LISTED[key], 0, 0)
				: source.systemItems(SYSTEM[key], 0, 0));
		if (total > 0) offered.push({ key, count: total });
	}
	const named = offered.find((o) => o.key === list);
	const own = named ? null : await readPage(source, view, null, locale, page, list, read, shop);
	if (offered.length === 0) return { content: own, sections: [] };
	const hasOwn = (own ?? (await readPage(source, view, null, locale)))?.kind !== 'not_connected';
	const chosen = named ?? (list === null && !hasOwn ? offered[0] : undefined);
	const content = chosen ? await readSection(source, chosen.key, locale, page, size ?? (WHOLE.includes(chosen.key) ? WHOLE_PER_PAGE : LONG_ROWS.includes(chosen.key) ? LONG_ROWS_PER_PAGE : ROWS_PER_PAGE), read) : own;
	return { content, sections: [...(hasOwn ? [{ key: null, count: null }] : []), ...offered] };
}
