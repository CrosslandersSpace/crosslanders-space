import type { Locale } from '../contracts/locales.ts';
import { INTERFACE, PLAZA } from './index.ts';

/**
 * The words of one language apart from the code. A reader reads one language of thirteen, and in the public test site the
 * server itself is loaded by the reader: there each language is a file of its own, and the code has only what is no plain
 * text (tools/test-site/without-words.ts).
 */
type Tree = Record<string, unknown>;
const isPart = (value: unknown): value is Tree => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWords = (value: unknown): boolean => typeof value === 'string' || (Array.isArray(value) && value.every((one) => typeof one === 'string'));

/** What can stand in a file. */
export function plainOf(words: Tree): Tree {
	return Object.fromEntries(Object.entries(words).flatMap(([key, value]) => (isPart(value) ? [[key, plainOf(value)]] : isWords(value) ? [[key, value]] : [])));
}
/** A new one, with the order and the values of `plain` first. */
export function together(code: Tree, plain: Tree): Tree {
	const all = { ...plain, ...code };
	return Object.fromEntries(Object.entries(all).map(([key, value]) => [key, isPart(plain[key]) && isPart(value) ? together(value, plain[key]) : (plain[key] ?? value)]));
}

export type PlainWords = { interface: Tree; plaza: Tree };
export const wordsOf = (locale: Locale): PlainWords => ({ interface: plainOf(INTERFACE[locale] ?? {}), plaza: plainOf(PLAZA[locale] ?? {}) });
const had = new Set<Locale>();
/** Before the first page in this language is made. The code that makes the pages has to call it: what loads the files is built apart from it. */
export function haveWords(locale: Locale, words: PlainWords | null): void {
	if (!words || had.has(locale)) return;
	had.add(locale);
	INTERFACE[locale] = together(INTERFACE[locale] ?? {}, words.interface);
	PLAZA[locale] = together(PLAZA[locale] ?? {}, words.plaza);
}
