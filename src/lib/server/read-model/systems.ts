import type { Claim, ItemSystems, Offering, WebGuildRole } from '../../contracts/systems.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { View } from '../../contracts/views.ts';
import type { EntityRef, WebItem } from '../../contracts/web.ts';
import { published, textsFor, type PageContent, type PageTexts, type Paging } from './read.ts';

/** Lists of game systems. A view shows them beside what it has already. The key is in the address. */
export const SECTIONS = ['resources', 'harvest', 'buildings', 'houses', 'roles', 'offerings', 'emotes'] as const;
export type Section = (typeof SECTIONS)[number];
type ItemSection = Exclude<Section, 'roles'>;

const VIEW_SECTIONS: Partial<Record<View['id'], readonly Section[]>> = {
	G07: ['resources', 'harvest'],
	G08: ['buildings', 'houses'],
	G09: ['roles', 'offerings'],
	G12: ['emotes']
};
const SYSTEM = {
	resources: 'resource',
	harvest: 'harvestSource',
	buildings: 'building',
	houses: 'house',
	offerings: 'offering',
	emotes: 'emote'
} as const satisfies Record<ItemSection, keyof ItemSystems>;
const ROWS_PER_PAGE = 50;

/** What the lists are made from: one release, in the order of the export, `unavailable` concealed. */
export interface SystemsSource {
	/** `rows`: one page of the items that have this system. */
	items(system: keyof ItemSystems, offset: number, limit: number): Promise<{ total: number; rows: Pick<WebItem, 'id' | 'systems'>[] }>;
	roles(): Promise<WebGuildRole[]>;
	/** All texts of `own`, and the names and labels in `content`. */
	texts(content: unknown, own: EntityRef[], locale: Locale): Promise<PageTexts>;
}

const items = published.entities.filter((e) => e.type === 'item');
const roles = published.entities.filter((e) => e.type === 'guild_role');
/** The invented data. */
export const sampleSystemsSource: SystemsSource = {
	async items(system, offset, limit) {
		const all = items.filter((i) => i.systems?.[system] !== undefined);
		return { total: all.length, rows: all.slice(offset, offset + limit) };
	},
	roles: async () => roles,
	texts: async (content, own, locale) => textsFor(content, own, locale)
};

/** An offering can have dozens of recipients: a list counts them, the page of the item names them. */
export type OfferingRow = Pick<Offering[number], 'settings' | 'contribution'> & {
	recipients: Claim<{ kinds: NonNullable<Offering[number]['recipients']['value']>['kinds']; count: number }>;
	suitability: Claim<{ minLevel: number | null; maxLevel: number | null }> | null;
};
export type SectionContent = { kind: 'section'; paging: Paging; texts: PageTexts } & (
	| { section: Exclude<ItemSection, 'offerings'>; rows: { ref: EntityRef; systems: ItemSystems }[] }
	| { section: 'offerings'; offerings: { ref: EntityRef; variants: OfferingRow[] }[] }
	| { section: 'roles'; roles: WebGuildRole[] }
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
	recipients: mapClaim(o.recipients, ({ kinds, recipients }) => ({ kinds, count: recipients.length })),
	suitability: o.suitability && mapClaim(o.suitability, ({ minLevel, maxLevel }) => ({ minLevel, maxLevel }))
});

async function readSection(
	source: SystemsSource,
	section: Section,
	locale: Locale,
	page: number,
	size: number
): Promise<SectionContent | null> {
	const pagesOf = (total: number) => Math.max(1, Math.ceil(total / size));
	if (section === 'roles') {
		const all = await source.roles();
		const pages = pagesOf(all.length);
		if (page > pages) return null;
		const shown = all.slice((page - 1) * size, page * size);
		const own = shown.map(({ type, id }) => ({ type, id }));
		return { kind: 'section', section, roles: shown, paging: { page, pages }, texts: await source.texts(shown, own, locale) };
	}
	const system = SYSTEM[section];
	const { total, rows } = await source.items(system, (page - 1) * size, size);
	const pages = pagesOf(total);
	if (page > pages) return null;
	const found = rows.map(({ id, systems }) => ({ ref: { type: 'item' as const, id }, systems: { [system]: systems![system] } as ItemSystems }));
	const paging = { page, pages };
	if (section === 'offerings') {
		const offerings = found.map(({ ref, systems }) => ({ ref, variants: systems.offering!.map(offeringRow) }));
		return { kind: 'section', section, offerings, paging, texts: await source.texts(offerings, [], locale) };
	}
	return { kind: 'section', section, rows: found, paging, texts: await source.texts(found, [], locale) };
}

/**
 * A list of a view with the lists beside it. `base` reads what the view shows by itself. If that is
 * nothing yet, the first of these lists takes its place. null: there is no such list or page.
 */
export async function readWithSections(
	view: View['id'],
	locale: Locale,
	page: number,
	list: string | null,
	base: (page: number, list: string | null) => PageContent | null | Promise<PageContent | null>,
	{ source = sampleSystemsSource, size = ROWS_PER_PAGE } = {}
): Promise<{ content: PageContent | SectionContent | null; sections: SectionLink[] }> {
	const offered: { key: Section; count: number }[] = [];
	for (const key of VIEW_SECTIONS[view] ?? []) {
		const count = key === 'roles' ? (await source.roles()).length : (await source.items(SYSTEM[key], 0, 0)).total;
		if (count > 0) offered.push({ key, count });
	}
	if (offered.length === 0) return { content: await base(page, list), sections: [] };
	const hasBase = (await base(1, null))?.kind !== 'not_connected';
	const chosen = list === null && !hasBase ? offered[0]! : offered.find((o) => o.key === list);
	const content = chosen ? await readSection(source, chosen.key, locale, page, size) : await base(page, list);
	return { content, sections: [...(hasBase ? [{ key: null, count: null }] : []), ...offered] };
}
