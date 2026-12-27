import { messageField, type GuidanceEntity } from './contracts/guidance.ts';
import { comesFirst } from './hints.ts';
import type { EntityRef, TextField, TextRow, WebEntity } from './contracts/web.ts';
import type { PageContext } from './page-context.ts';

type Which = [ref: EntityRef, field: TextField, part?: TextRow['part']];

/** The text with gaps that a page shows here. null: there is a finished one, or none at all. */
export function shownTemplate(page: PageContext, ...which: Which) {
	const text = page.textOf(...which);
	const template = page.templateOf(...which);
	// Whichever is in the better language, and the finished one if both are in the same.
	const fallback = template?.parts.flatMap((p) => ('text' in p ? [p.fallback] : []))[0] ?? null;
	return text && template && comesFirst(text, { fallback }, page.locale) ? null : template;
}
/** Whether a page that shows these texts has to say once what a gap in them means. */
export const hasGaps = (page: PageContext, all: Which[]) => all.some((which) => shownTemplate(page, ...which) !== null);

/** What tells about a thing: its description, of a person the biography. null: neither can be shown, or its page is of another kind. */
export function aboutField(entity: Pick<WebEntity, 'type' | 'id'>, page: PageContext) {
	if (entity.type !== 'item' && entity.type !== 'quest' && entity.type !== 'character') return null;
	return (['description', 'bio'] as const).find((field) => page.textOf(entity, field) || page.templateOf(entity, field)) ?? null;
}

/** The texts of a record that its page or, if `listed`, its list shows. */
export function textsShown(record: GuidanceEntity | (Pick<WebEntity, 'id'> & { type: Exclude<EntityRef['type'], GuidanceEntity['type']> }), listed: boolean, page: PageContext): Which[] {
	const about = aboutField(record, page);
	if (about) return [[record, about]];
	if (record.type === 'announcement')
		return [
			[record, 'description'],
			...(listed ? [] : [...(page.wordOf(record)?.ours ? [[record, 'title'] as Which] : []), [record, 'button'] as Which])
		];
	if (record.type === 'tournament') return listed ? [] : [[record, 'description']];
	if (record.type === 'tutorial')
		return (record.texts.value ?? []).flatMap(({ messages }) =>
			messages.flatMap(({ position, inputs }) =>
				inputs.map((input): Which => [record, messageField(input), { kind: 'message', position }])
			)
		);
	return [];
}
