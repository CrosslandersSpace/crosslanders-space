import { messageField, type GuidanceEntity } from './contracts/guidance.ts';
import { comesFirst, type Hint, type HintPart } from './hints.ts';
import { ROLE_LIMITS, type WebGuildRole } from './contracts/systems.ts';
import type { EntityRef, HintArg, TextField, TextRow, WebEntity, WebProgression } from './contracts/web.ts';
import type { PageContext } from './page-context.ts';

/** `args`: what fills the gaps, for the texts of which that is known. */
type Which = [ref: EntityRef, field: TextField, part?: TextRow['part'], args?: HintArg[] | null];

/** The text with gaps that a page shows here. null: there is a finished one, or none at all. */
export function shownTemplate(page: PageContext, ...which: Which) {
	const [ref, field, part] = which;
	const text = page.textOf(ref, field, part);
	const template = page.templateOf(...which);
	// Whichever is in the better language, and the finished one if both are in the same.
	const fallback = template?.parts.flatMap((p) => ('text' in p ? [p.fallback] : []))[0] ?? null;
	return text && template && comesFirst(text, { fallback }, page.locale) ? null : template;
}
/** Whether a page that shows these texts has to say once what a gap in them means. */
export const hasGaps = (page: PageContext, all: Which[]) => all.some((which) => shownTemplate(page, ...which)?.complete === false);

/** In the order of `ROLE_GAPS`. */
export const roleArgs = ({ type, id, limits }: WebGuildRole): HintArg[] => [
	{ state: 'resolved', basis: 'inferred', ref: { type, id } },
	...ROLE_LIMITS.map((limit): HintArg => (limits ? { state: 'resolved', basis: 'inferred', value: limits[limit], unit: 'unknown' } : { state: 'not_given' }))
];

/**
 * Without the lines that a role card draws itself: its name alone, and a limit at the end of one. A number within a sentence stays.
 * `limits`: the card has them.
 */
export function withoutRoleLines({ complete, parts }: Hint, limits: boolean): Hint {
	const lines: HintPart[][] = [[]];
	for (const part of parts) {
		if (!('text' in part) || part.inferred) lines.at(-1)!.push(part);
		else for (const [i, text] of part.text.split('\n').entries()) {
			if (i > 0) lines.push([]);
			if (text !== '') lines.at(-1)!.push({ ...part, text });
		}
	}
	const said = (line: HintPart[]) => line.map((p) => ('text' in p ? (p.inferred ? '#' : p.text) : '?')).join('').trim();
	const left = lines.filter((line) => said(line) !== '#' && !(limits && /^[^#?]*#$/.test(said(line))));
	return { complete, parts: left.flatMap((line, i): HintPart[] => (i === 0 ? line : [{ text: '\n', fallback: null, inferred: false }, ...line])) };
}

/** What tells about a thing: its description, of a person the biography. null: neither can be shown, or its page is of another kind. */
export function aboutField(entity: Pick<WebEntity, 'type' | 'id'>, page: PageContext) {
	if (entity.type !== 'item' && entity.type !== 'quest' && entity.type !== 'character') return null;
	return (['description', 'bio'] as const).find((field) => page.textOf(entity, field) || page.templateOf(entity, field)) ?? null;
}

/** The texts of a record that its page or, if `listed`, its list shows. */
export function textsShown(record: GuidanceEntity | (Pick<WebEntity, 'id'> & { type: Exclude<EntityRef['type'], GuidanceEntity['type']> }), listed: boolean, page: PageContext): Which[] {
	const about = aboutField(record, page);
	// The hint stands on the page of the person only.
	const hint: Which[] = record.type === 'character' && !listed ? [[record, 'gift_hint']] : [];
	if (about) return [[record, about], ...hint];
	if (record.type === 'announcement')
		return [
			[record, 'description'],
			...(listed ? [] : [...(page.wordOf(record)?.ours ? [[record, 'title'] as Which] : []), [record, 'button'] as Which])
		];
	if (record.type === 'tournament' || record.type === 'shared_goal' || record.type === 'bounty') return listed ? [] : [[record, 'description']];
	if (record.type === 'tutorial')
		return (record.texts.value ?? []).flatMap(({ messages }) =>
			messages.flatMap(({ position, inputs }) =>
				inputs.map((input): Which => [record, messageField(input), { kind: 'message', position }])
			)
		);
	return hint;
}

export const levelPart = (position: number): TextRow['part'] => ({ kind: 'level', position });
export const levelTexts = (progressions: WebProgression[]): Which[] =>
	progressions.flatMap((p) => p.levels.map((l): Which => [p, 'description', levelPart(l.level)]));

/** Whether all levels have the same description: it is said once then. */
export function sameOnAllLevels(progression: WebProgression, page: PageContext): boolean {
	const all = levelTexts([progression]).map((which) => shownTemplate(page, ...which) ?? page.textOf(which[0], which[1], which[2]));
	const said = new Set(all.map((text) => text && JSON.stringify('parts' in text ? text.parts : [text.text, text.fallback])));
	return all.length > 1 && said.size === 1 && !said.has(null);
}
