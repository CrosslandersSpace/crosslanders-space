import type { SearchType } from './search-address.ts';
import type { ResultPage, SearchResult } from './server/read-model/search-results.ts';

/** An errand is a quest with a page of its own kind. */
export type ResultGroup = SearchType | 'errand';

export const groupOf = ({ type, id }: SearchResult['ref'], errands: string[]) => (type === 'quest' && errands.includes(id) ? 'errand' : type) as ResultGroup;
/** The results by what they are. The kind of the best match is the first, and within a kind the order stays. */
export const groupsOf = ({ results, texts }: Pick<ResultPage, 'results' | 'texts'>) =>
	[...Map.groupBy(results, (r) => groupOf(r.ref, texts.errands))].map(([group, all]) => ({ group, all }));

/**
 * What tells things of one name apart, as short as it can be said: the first of these that is there and different for each of
 * them. If none is, all that is known. `same`: what each of the same name has, `of` is one of them. It answers with the places in `of`.
 */
export function apart(of: string[], same: string[][]): number[] {
	const said = of.flatMap((words, i) => (words === '' ? [] : [i]));
	const alone = said.find((i) => new Set(same.map((s) => s[i])).size === same.length);
	return alone === undefined ? said : [alone];
}
