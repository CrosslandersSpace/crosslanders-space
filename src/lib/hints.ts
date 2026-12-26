import type { HintArg, LabelGap, TemplateRow } from './contracts/web.ts';

/**
 * `name`: the part that is of the game, when the interface has put a word of its own next to it.
 * `ours`: words of the interface only, in its language, because the game has none.
 */
export type Word = { text: string; fallback: 'ja' | 'en' | null; name?: string; ours?: boolean };
/** `inferred`: words that this site put into a gap, not words of the original text. */
export type HintPart = (Word & { inferred: boolean }) | { gap: LabelGap['state'] };

/**
 * A hint for display. Only `complete` may be shown as a sentence. Otherwise the open gaps stay in
 * place with the reason, and the page has to say that the hint is incomplete. If any part is
 * inferred, the page has to say that too: nobody compared the result with the game.
 */
export type Hint = { complete: boolean; parts: HintPart[] };

export function fillTemplate(
	segments: TemplateRow['segments'],
	args: HintArg[] | null,
	fallback: Word['fallback'],
	nameOf: (arg: Extract<HintArg, { state: 'resolved' }>) => Word | null
): Hint {
	const parts = segments.map((segment): HintPart => {
		if (typeof segment === 'string') return { text: segment, fallback, inferred: false };
		const arg = segment === null ? undefined : args?.[segment];
		if (!arg) return { gap: 'not_given' };
		if (arg.state !== 'resolved') return { gap: arg.state };
		const word = nameOf(arg);
		return word ? { text: word.text, fallback: word.fallback, inferred: true } : { gap: 'no_text' };
	});
	return { complete: parts.every((p) => 'text' in p), parts };
}
