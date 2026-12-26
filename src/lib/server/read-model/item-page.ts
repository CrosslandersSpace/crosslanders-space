import type { Locale } from '../../contracts/locales.ts';
import type { LabelRef } from '../../contracts/web.ts';
import type { Conditions, ReadConditions } from '../../search-address.ts';
import { published, textsFor } from './read.ts';
import { nameSearch, readResults, type ResultPage } from './search-results.ts';
import type { Category, NameSearch } from './search.ts';

export type CategoryChoice = { key: string; kind: Category['kind']; name: LabelRef };
export type SearchContent = ResultPage & {
	kind: 'search';
	/** What was applied. Nothing is searched for if the text is too long. */
	conditions: Conditions;
	categories: CategoryChoice[];
	/** Items without a name; only counted while no condition is set. */
	unnamed: number;
};

/** null: there is no such page of results. */
export async function readItems(
	{ tooLong, ignored, ...read }: ReadConditions,
	locale: Locale,
	page: number,
	search: NameSearch = nameSearch()
): Promise<SearchContent | null> {
	const known = await search.categories();
	const categories = known.map(({ key, kind, label }): CategoryChoice => ({
		key,
		kind,
		name: { state: 'resolved', label }
	}));
	const conditions = {
		...read,
		categories: read.categories.filter((c) => known.some(({ key }) => key === c))
	};
	const found = await readResults(tooLong ? null : { ...conditions, types: ['item'] }, locale, page, search);
	if (!found) return null;
	const free = !tooLong && !conditions.text && conditions.categories.length === 0 && !conditions.method;
	return {
		kind: 'search',
		conditions,
		tooLong,
		ignored: ignored || conditions.categories.length < read.categories.length,
		categories,
		...found,
		unnamed: free ? published.entities.filter((e) => e.type === 'item').length - found.total : 0,
		texts: textsFor([found.results, categories], [], locale)
	};
}
