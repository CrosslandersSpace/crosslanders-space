import type { Locale } from '../../contracts/locales.ts';
import type { LabelRef } from '../../contracts/web.ts';
import type { Conditions, Place, ReadConditions } from '../../search-address.ts';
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
	place: Place,
	search: NameSearch = nameSearch()
): Promise<SearchContent | null> {
	const answer = async () => {
		const known = await search.categories();
		const conditions = {
			...read,
			categories: read.categories.filter((c) => known.categories.some(({ key }) => key === c))
		};
		const found = await readResults(tooLong ? null : { ...conditions, types: ['item'] }, locale, place, search);
		// A label number is only good within its release.
		const mixed = !tooLong && found !== null && found.release !== known.release;
		return { known: known.categories, conditions, found, mixed };
	};
	let { known, conditions, found, mixed } = await answer();
	if (mixed) ({ known, conditions, found, mixed } = await answer());
	if (mixed) throw new Error('the release changes with every question');
	if (!found) return null;
	const categories = known.map(({ key, kind, label }): CategoryChoice => ({
		key,
		kind,
		name: { state: 'resolved', label }
	}));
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
