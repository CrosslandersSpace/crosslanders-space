import { messageField } from './contracts/guidance.ts';
import { comesFirst } from './hints.ts';
import type { EntityRef, TextField, TextRow } from './contracts/web.ts';
import type { PageContext } from './page-context.ts';
import type { GuidanceEntity } from './contracts/guidance.ts';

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

/** The texts of a record that its page or, if `listed`, its list shows. */
export function textsShown(record: GuidanceEntity, listed: boolean, page: PageContext): Which[] {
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
