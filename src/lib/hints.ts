import type { HintArg, LabelGap, TemplateRow } from './contracts/web.ts';

export type Word = { text: string; fallback: 'ja' | 'en' | null };
export type HintPart = Word | { gap: LabelGap['state'] };

/**
 * A hint for display. Only `complete` may be shown as a sentence. Otherwise the open gaps stay in
 * place with the reason, and the page has to say that the hint is incomplete.
 */
export type Hint = { complete: boolean; parts: HintPart[] };

export function fillTemplate(
	segments: TemplateRow['segments'],
	args: HintArg[] | null,
	fallback: Word['fallback'],
	nameOf: (arg: Extract<HintArg, { state: 'resolved' }>) => Word | null
): Hint {
	const parts = segments.map((segment): HintPart => {
		if (typeof segment === 'string') return { text: segment, fallback };
		const arg = segment === null ? undefined : args?.[segment];
		if (!arg) return { gap: 'not_given' };
		if (arg.state !== 'resolved') return { gap: arg.state };
		return nameOf(arg) ?? { gap: 'no_text' };
	});
	return { complete: parts.every((p) => 'text' in p), parts };
}
