import type { Locale } from '../../contracts/locales.ts';
import type { View } from '../../contracts/views.ts';
import type { EntityRef, EntityType, TextRow, WebEntity } from '../../contracts/web.ts';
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

export type PageText = Pick<TextRow, 'ref' | 'part' | 'field' | 'text'> & {
	/** Set when the text is not in the requested language. */
	fallback: 'ja' | 'en' | null;
};
export type PageContent =
	| { kind: 'not_connected' }
	| { kind: 'list'; entities: WebEntity[]; texts: PageText[] }
	| { kind: 'entity'; entity: WebEntity; texts: PageText[] };

const same = (a: TextRow, b: TextRow) =>
	a.ref.type === b.ref.type &&
	a.ref.id === b.ref.id &&
	a.field === b.field &&
	a.part?.kind === b.part?.kind &&
	a.part?.position === b.part?.position;

function textsIn(locale: Locale): PageText[] {
	const result = new Map<TextRow, PageText>();
	for (const from of [locale, 'en', 'ja'] as const)
		for (const row of sample.texts) {
			if (row.locale !== from || [...result.keys()].some((known) => same(known, row))) continue;
			const { ref, part, field, text } = row;
			result.set(row, {
				ref,
				part,
				field,
				text,
				fallback: from === locale ? null : (from as 'en' | 'ja')
			});
		}
	return [...result.values()];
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
