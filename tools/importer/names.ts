/** Names in the text format of the game. */
import type { Locale } from '../../src/lib/contracts/locales.ts';
import { NAME_GAP } from '../../src/lib/contracts/name-gap.ts';

const FORMS = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);
/** `{Count}|plural(`: the value before it chooses a form and is not printed. */
const PLURAL = /\{[^{}]*\}\|plural\(/;
const FORM = /\s*([a-z]+)\s*=\s*(?:"([^"]*)"\s*|([^",()]*))([,)])/y;
/** A choice of forms that nobody has read. It must not reach a reader. */
export const hasFormat = (text: string) => /\|[a-z]+\(/.test(text);

/** Every form, by its word, and where the list ends. null: not written as we know it. */
function formsAt(text: string, start: number): { forms: Map<string, string>; end: number } | null {
	const forms = new Map<string, string>();
	FORM.lastIndex = start;
	for (let found = FORM.exec(text); found; found = FORM.exec(text)) {
		const [, word, quoted, plain, after] = found;
		if (!FORMS.has(word!) || forms.has(word!)) return null;
		forms.set(word!, (quoted ?? plain!).trim());
		if (after === ')') return { forms, end: FORM.lastIndex };
	}
	return null;
}

/**
 * The name of one thing: the form for one, or `other` if there is none. Both are words of the original.
 * null: a choice of forms that cannot be read.
 */
export function nameOfOne(text: string): string | null {
	let left = text;
	for (let found = PLURAL.exec(left); found; found = PLURAL.exec(left)) {
		const read = formsAt(left, found.index + found[0].length);
		const form = read && (read.forms.get('one') ?? read.forms.get('other'));
		if (!read || form === null || form === undefined) return null;
		left = left.slice(0, found.index) + form + left.slice(read.end);
	}
	return hasFormat(left) ? null : left;
}

const GAP = /\{[^{}]*\}/g;
/** The words of a name without what the game fills in. */
export const wordsOf = (name: string) => name.replace(GAP, ' ').trim();
/** What the game fills in is not known: its place is shown, never the name it has in the files. */
export const showGaps = (name: string, locale: Locale) => name.replace(GAP, NAME_GAP[locale]);
