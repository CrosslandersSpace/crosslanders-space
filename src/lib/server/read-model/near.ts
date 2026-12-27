import { LOCALES, type Locale } from '../../contracts/locales.ts';
import type { SearchType } from '../../search-address.ts';

/*
 * Names that are written nearly like a text that nothing was found for. They are suggestions and never results.
 * The memory and the store each give the names that share the most pairs of letters with the text (`candidatesIn` is
 * the rule in words of the program, `near` in `store-search.ts` the same in SQL); `nearest` then compares letters.
 */

export type NearQuery = {
	text: string;
	types: readonly SearchType[];
	locale: Locale;
	/** Whether one of these things is where the reader looks, like in a list. Without it every name will do. A recipe is asked for by its product. */
	fits?: (ids: string[]) => Promise<boolean>;
};
/** A name as it is written, and its language. */
export type NearName = { locale: Locale; text: string };
/** `id`: of the thing that has the name. */
export type Candidate = NearName & { key: string; id: string };

/** How many names are compared letter by letter, and how many are suggested. */
export const CANDIDATES = 400;
const SUGGESTED = 5;
/** So many are asked for one by one, if not every name will do. */
const CHECKED = 20;
/** Each pair of letters is looked for in every name. Few names are longer than this. */
const LONGEST = 40;

/** In a key all kana are katakana. Here a long-vowel mark counts for nothing, and a small kana for the large one. */
export const SMALL_KANA = 'ァィゥェォッャュョヮー';
export const LARGE_KANA = 'アイウエオツヤユヨワ';
const loose = (key: string) => key.replace(/[ァィゥェォッャュョヮー]/g, (c) => LARGE_KANA[SMALL_KANA.indexOf(c)] ?? '');

/** What is looked for: null if the text is too short to say what is near it, or too long to look for it. */
export function nearRule(key: string) {
	const letters = [...loose(key)];
	const errors = letters.length < 3 || letters.length > LONGEST ? 0 : letters.length < 7 ? 1 : 2;
	if (errors === 0) return null;
	const pairs = [...new Set(letters.slice(1).map((c, i) => letters[i]! + c))].filter((p) => !p.includes(' '));
	if (pairs.length === 0) return null;
	// Two letters in the wrong order spoil three pairs, and so all that a short text has: `lmap` shares none with `lamp`.
	const swapped = errors > 1 ? [] : letters.slice(1).map((c, i) => [...letters.slice(0, i), c, letters[i]!, ...letters.slice(i + 2)].join(''));
	const parts = [...pairs.map((text) => ({ text, weight: 1 })), ...[...new Set(swapped)].filter((s) => s !== letters.join('')).map((text) => ({ text, weight: pairs.length }))];
	return { key, letters, errors, parts, least: Math.max(1, pairs.length - 3 * errors) };
}
export type NearRule = NonNullable<ReturnType<typeof nearRule>>;

/** `names` can have the same name several times. The order is that of the statement of the store. */
export function candidatesIn(names: Iterable<Candidate>, { letters, parts, least }: NearRule): Candidate[] {
	const found: (Candidate & { shared: number; longer: number })[] = [];
	for (const name of names) {
		const key = loose(name.key);
		const shared = parts.reduce((n, { text, weight }) => n + (key.includes(text) ? weight : 0), 0);
		if (shared >= least) found.push({ ...name, shared, longer: Math.abs([...key].length - letters.length) });
	}
	return found
		.sort((a, b) => b.shared - a.shared || a.longer - b.longer || Number(a.id) - Number(b.id) || LOCALES.indexOf(a.locale) - LOCALES.indexOf(b.locale))
		.slice(0, CANDIDATES);
}

/** The fewest errors with which the text is a part of the name: a letter too many, too few, wrong, or two swapped. */
function errorsIn(text: string[], name: string[]): number {
	let before: number[] = [];
	// The part can begin anywhere in the name.
	let last = Array.from({ length: name.length + 1 }, () => 0);
	for (const [i, letter] of text.entries()) {
		const row = [i + 1];
		for (const [j, other] of name.entries()) {
			let least = Math.min(last[j]! + Number(letter !== other), last[j + 1]! + 1, row[j]! + 1);
			if (i > 0 && j > 0 && letter === name[j - 1] && text[i - 1] === other) least = Math.min(least, before[j - 1]! + 1);
			row.push(least);
		}
		before = last;
		last = row;
	}
	return Math.min(...last);
}

/** Only those with the fewest errors, and of these the ones in the language of the reader, else in English, else in any. */
export async function nearest(candidates: Candidate[], { key, letters, errors }: NearRule, { locale, fits }: Pick<NearQuery, 'locale' | 'fits'>): Promise<NearName[]> {
	// The text is right: something else, like a condition, is why nothing was found.
	if (candidates.some((c) => c.key.includes(key))) return [];
	const place = (l: Locale) => (l === locale ? 0 : l === 'en' ? 1 : 2);
	const near = new Map<string, NearName & { rank: number; ids: string[] }>();
	for (const c of candidates.toSorted((a, b) => place(a.locale) - place(b.locale))) {
		const known = near.get(c.text);
		if (known) {
			known.ids.push(c.id);
			continue;
		}
		const wrong = errorsIn(letters, [...loose(c.key)]);
		if (wrong <= errors) near.set(c.text, { locale: c.locale, text: c.text, rank: 3 * wrong + place(c.locale), ids: [c.id] });
	}
	const names = [...near.values()].sort((a, b) => a.rank - b.rank || [...a.text].length - [...b.text].length);
	if (fits && names.length > 0 && !(await fits(names.flatMap((n) => n.ids)))) return [];
	const best: typeof names = [];
	for (const name of fits ? names.slice(0, CHECKED) : names) {
		if (best.length === SUGGESTED || (best[0] && best[0].rank !== name.rank)) break;
		if (!fits || (await fits(name.ids))) best.push(name);
	}
	return best.map(({ locale, text }) => ({ locale, text }));
}
