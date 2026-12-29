import type { SearchType } from './search-address.ts';
import type { ResultPage, SearchResult } from './server/read-model/search-results.ts';

/** An errand is a quest with a page of its own kind. */
export type ResultGroup = SearchType | 'errand';

export const groupOf = ({ type, id }: SearchResult['ref'], errands: string[]) => (type === 'quest' && errands.includes(id) ? 'errand' : type) as ResultGroup;
/** The results by what they are. The kind of the best match is the first, and within a kind the order stays. */
export const groupsOf = ({ results, texts }: Pick<ResultPage, 'results' | 'texts'>) =>
	[...Map.groupBy(results, (r) => groupOf(r.ref, texts.errands))].map(([group, all]) => ({ group, all }));

/**
 * What tells things of one name apart, as short as it can be said: the first word that none of the others has, or else what
 * is different as a whole. If nothing is, all that is known. `of` and each of `others` have the same lists in the same places.
 * It answers with the places: which list, and which words of it.
 */
export function apart(of: string[][], others: string[][][]): [list: number, words: number[]][] {
	const all = (i: number): [number, number[]] => [i, of[i]!.map((_, j) => j)];
	const said = of.flatMap((words, i) => (words.length === 0 ? [] : [i]));
	for (const i of said) {
		const alone = of[i]!.findIndex((word) => others.every((o) => !o[i]!.includes(word)));
		if (alone !== -1) return [[i, [alone]]];
		if (others.every((o) => o[i]!.join('\n') !== of[i]!.join('\n'))) return [all(i)];
	}
	return said.map(all);
}
