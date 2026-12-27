import { languagesFor, LOCALE_NAMES, type Locale } from './contracts/locales.ts';
import type { HintArg, LabelGap, TemplateRow } from './contracts/web.ts';

/**
 * `name`: the part that is of the game, when the interface has put a word of its own next to it.
 * `ours`: words of the interface only, in its language, because the game has none.
 * `nameless`: of these, for a record whose name is not known in any language.
 */
export type Word = { text: string; fallback: Locale | null; name?: string; ours?: boolean; nameless?: boolean };
/** The language of a word, for `lang`. Words of the interface need none: it is the one around them. */
export const languageOf = (word: Word, locale: Locale) => (word.ours ? undefined : (word.fallback ?? locale));
/** For a choice in a form, which can have no element inside. */
export const optionText = ({ text, fallback }: Word) => (fallback ? `${text} [${LOCALE_NAMES[fallback]}]` : text);

type InLanguage = { fallback: Locale | null };
/** Whether `a` is in a language that comes before the one of `b` for this reader, or in the same. */
export function comesFirst(a: InLanguage, b: InLanguage, locale: Locale): boolean {
	const order = languagesFor(locale);
	return order.indexOf(a.fallback ?? locale) <= order.indexOf(b.fallback ?? locale);
}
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
