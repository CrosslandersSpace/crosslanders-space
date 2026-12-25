import type { Locale } from '../../contracts/locales.ts';
import type { View } from '../../contracts/views.ts';
import type {
	EntityRef,
	EntityType,
	LabelRow,
	TemplateRow,
	TextRow,
	WebEntity
} from '../../contracts/web.ts';
import { sample } from './sample.ts';

/** Views with a source so far. The others say that nothing is connected. */
const VIEW_TYPES: Partial<Record<View['id'], EntityType>> = {
	G02: 'quest',
	G03: 'quest',
	G05: 'character',
	I01V: 'item',
	I02V: 'item',
	I03V: 'collection'
};

/** `fallback` is set when the text is not in the requested language. */
type InLocale<Row> = Omit<Row, 'locale'> & { fallback: 'ja' | 'en' | null };
export type PageText = InLocale<TextRow>;
export type PageTexts = {
	texts: PageText[];
	templates: InLocale<TemplateRow>[];
	labels: InLocale<LabelRow>[];
};
export type PageContent =
	| { kind: 'not_connected' }
	| { kind: 'list'; entities: WebEntity[]; texts: PageTexts }
	| { kind: 'entity'; entity: WebEntity; texts: PageTexts };

/** One row per key: in the requested language, else in English, else in Japanese. */
function inLocale<Row extends { locale: Locale }>(
	rows: Row[],
	locale: Locale,
	keyOf: (row: Row) => string
): InLocale<Row>[] {
	const result = new Map<string, InLocale<Row>>();
	for (const from of [locale, 'en', 'ja'] as const)
		for (const { locale: of, ...row } of rows) {
			const key = keyOf(row as Row);
			if (of !== from || result.has(key)) continue;
			result.set(key, { ...row, fallback: from === locale ? null : (from as 'en' | 'ja') });
		}
	return [...result.values()];
}

const textKey = ({ ref, part, field }: Pick<TextRow, 'ref' | 'part' | 'field'>) =>
	JSON.stringify([ref.type, ref.id, part?.kind, part?.position, field]);

function textsIn(locale: Locale): PageTexts {
	return {
		texts: inLocale(sample.texts, locale, textKey),
		templates: inLocale(sample.templates, locale, textKey),
		labels: inLocale(sample.labels, locale, (row) => String(row.label))
	};
}

/** Returns null when the ID is not published. */
export function readPage(view: View, entityId: string | null, locale: Locale): PageContent | null {
	const type = VIEW_TYPES[view.id];
	if (!type) return entityId === null ? { kind: 'not_connected' } : null;
	const entities = sample.entities.filter((e) => e.type === type);
	const texts = textsIn(locale);
	if (entityId === null) return { kind: 'list', entities, texts };
	const ref: EntityRef = { type, id: entityId };
	const entity = entities.find((e) => e.id === ref.id);
	return entity ? { kind: 'entity', entity, texts } : null;
}
