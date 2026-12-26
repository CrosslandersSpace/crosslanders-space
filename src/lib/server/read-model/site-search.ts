import type { Locale } from '../../contracts/locales.ts';
import { SEARCH_TYPES, type Place, type readSiteConditions, type SiteConditions } from '../../search-address.ts';
import { textsFor } from './read.ts';
import { nameSearch, readResults, type ResultPage } from './search-results.ts';
import type { NameSearch } from './search.ts';

export type SiteSearchContent = ResultPage & { conditions: SiteConditions };

/** The common search. Without a text it lists nothing: the lists of the views do that. */
export async function readSiteSearch(
	{ tooLong, ignored, text, type }: ReturnType<typeof readSiteConditions>,
	locale: Locale,
	place: Place,
	search: NameSearch = nameSearch()
): Promise<SiteSearchContent | null> {
	const query =
		text === '' || tooLong
			? null
			: { text, types: type ? [type] : SEARCH_TYPES, categories: [], method: null };
	const found = await readResults(query, locale, place, search);
	return (
		found && {
			conditions: { text, type },
			tooLong,
			ignored,
			...found,
			texts: textsFor(found.results, [], locale)
		}
	);
}
