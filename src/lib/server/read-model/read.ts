import type { Locale } from '../../contracts/locales.ts';
import type { View } from '../../contracts/views.ts';
import type {
	EntityRef,
	EntityType,
	LabelRow,
	TemplateRow,
	TextRow,
	WebCollection,
	WebEntity,
	WebProgression,
	WebRecipe,
	WebShop
} from '../../contracts/web.ts';
import { sample } from './sample.ts';

/** `fallback` is set when the text is not in the requested language. */
type InLocale<Row> = Omit<Row, 'locale'> & { fallback: 'ja' | 'en' | null };
export type PageText = InLocale<TextRow>;
export type PageTexts = {
	texts: PageText[];
	templates: InLocale<TemplateRow>[];
	labels: InLocale<LabelRow>[];
};
export type Paging = { page: number; pages: number };
export type PageContent =
	| { kind: 'not_connected' }
	/** Names that lead to a page of their own. */
	| { kind: 'links'; refs: EntityRef[]; unnamed: number; paging: Paging; texts: PageTexts }
	/** Records without a page of their own, shown in full. */
	| { kind: 'records'; records: ListRecord[]; paging: Paging; texts: PageTexts }
	| {
			kind: 'entity';
			entity: WebEntity;
			/** Entries of the item left out of the page, which has to say so. */
			omitted: { acquisition: number; uses: number };
			progressions: WebProgression[];
			texts: PageTexts;
	  };
export type ListRecord = WebCollection | WebRecipe | WebShop;

/** Views with a source so far. The others say that nothing is connected. */
const LINKS: Partial<Record<View['id'], EntityType>> = {
	G02: 'quest',
	G03: 'quest',
	G05: 'character',
	I01V: 'item',
	I02V: 'item'
};
const RECORDS: Partial<Record<View['id'], ListRecord['type']>> = {
	G06: 'shop',
	G07: 'recipe',
	I03V: 'collection'
};
const LINKS_PER_PAGE = 50;
const RECORDS_PER_PAGE = 10;
/** An item can have thousands of uses. */
export const ENTRIES_PER_LIST = 50;

export function limitEntries(entity: WebEntity): {
	entity: WebEntity;
	omitted: { acquisition: number; uses: number };
} {
	if (entity.type !== 'item') return { entity, omitted: { acquisition: 0, uses: 0 } };
	const { acquisition, uses } = entity;
	return {
		entity: {
			...entity,
			acquisition: acquisition.slice(0, ENTRIES_PER_LIST),
			uses: uses.slice(0, ENTRIES_PER_LIST)
		},
		omitted: {
			acquisition: Math.max(0, acquisition.length - ENTRIES_PER_LIST),
			uses: Math.max(0, uses.length - ENTRIES_PER_LIST)
		}
	};
}

const entityKey = (ref: EntityRef) => `${ref.type}|${ref.id}`;
const entities = new Map(sample.entities.map((e) => [entityKey(e), e]));

/** One row per key: in the requested language, else in English, else in Japanese. */
function inLocale<Row extends { locale: Locale }>(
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

const textKey = ({ ref, part, field }: Pick<TextRow, 'ref' | 'part' | 'field'>) =>
	JSON.stringify([ref.type, ref.id, part?.kind, part?.position, field]);

type Index = {
	texts: Map<string, PageText[]>;
	templates: Map<string, InLocale<TemplateRow>[]>;
	labels: Map<string, InLocale<LabelRow>>;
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
			labels: inLocale(sample.labels, locale, (row) => String(row.label))
		};
		indexes.set(locale, index);
	}
	return index;
}

const isName = (t: PageText) => t.field === 'name' && t.part === null;

/** Only what the page shows: all texts of its own entities, and names and labels they refer to. */
function textsFor(content: unknown, own: EntityRef[], locale: Locale): PageTexts {
	const index = indexOf(locale);
	const refs = new Set<string>();
	const labels = new Set<string>();
	const visit = (value: unknown): void => {
		if (typeof value !== 'object' || value === null) return;
		if ('ref' in value) refs.add(entityKey(value.ref as EntityRef));
		if ('label' in value && typeof value.label === 'number') labels.add(String(value.label));
		for (const inner of Object.values(value)) visit(inner);
	};
	visit(content);
	const ownKeys = new Set(own.map(entityKey));
	return {
		texts: [
			...[...ownKeys].flatMap((key) => index.texts.get(key) ?? []),
			...[...refs]
				.filter((key) => !ownKeys.has(key))
				.flatMap((key) => index.texts.get(key)?.filter(isName) ?? [])
		],
		templates: [...ownKeys].flatMap((key) => index.templates.get(key) ?? []),
		labels: [...labels].flatMap((key) => index.labels.get(key) ?? [])
	};
}

/** null: there is no such page. */
function slice<T>(all: T[], page: number, size: number): { rows: T[]; paging: Paging } | null {
	const pages = Math.max(1, Math.ceil(all.length / size));
	if (page > pages) return null;
	return { rows: all.slice((page - 1) * size, page * size), paging: { page, pages } };
}

/** Returns null when the ID is not published or the page does not exist. */
export function readPage(
	view: View,
	entityId: string | null,
	locale: Locale,
	page = 1
): PageContent | null {
	if (entityId !== null) {
		const type = LINKS[view.id];
		const found = type && entities.get(entityKey({ type, id: entityId }));
		if (!found) return null;
		const { entity, omitted } = limitEntries(found);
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
			omitted,
			progressions,
			texts: textsFor([entity, progressions], own, locale)
		};
	}

	const recordType = RECORDS[view.id];
	if (recordType) {
		const all: ListRecord[] =
			recordType === 'shop'
				? sample.shops
				: sample.entities.filter((e): e is WebCollection | WebRecipe => e.type === recordType);
		const found = slice(all, page, RECORDS_PER_PAGE);
		if (!found) return null;
		const own = found.rows.flatMap((r) => (r.type === 'shop' ? [] : [{ type: r.type, id: r.id }]));
		return {
			kind: 'records',
			records: found.rows,
			paging: found.paging,
			texts: textsFor(found.rows, own, locale)
		};
	}

	const linkType = LINKS[view.id];
	if (!linkType) return page === 1 ? { kind: 'not_connected' } : null;
	const { texts } = indexOf(locale);
	const all = sample.entities.filter((e) => e.type === linkType);
	const named = all.filter((e) => texts.get(entityKey(e))?.some(isName));
	const found = slice(named, page, LINKS_PER_PAGE);
	if (!found) return null;
	const refs = found.rows.map(({ type, id }) => ({ type, id }));
	return {
		kind: 'links',
		refs,
		unnamed: all.length - named.length,
		paging: found.paging,
		texts: textsFor(refs.map((ref) => ({ ref })), [], locale)
	};
}
