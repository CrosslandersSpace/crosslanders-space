import type { Locale } from '../../contracts/locales.ts';
import { SEARCH_TYPES, type Place, type readSiteConditions, type SiteConditions } from '../../search-address.ts';
import { askedWhere } from '../../where-words.ts';
import { textsOf } from './read.ts';
import { readResults, type ResultPage } from './search-results.ts';
import type { PageSource } from './source.ts';

export type SiteSearchContent = ResultPage & { conditions: SiteConditions; /** Nothing has the typed name, but it asks where this is. */ asked?: string };

/** The common search. Without a text it lists nothing: the lists of the views do that. */
export async function readSiteSearch(
	source: PageSource,
	{ tooLong, ignored, text, type }: ReturnType<typeof readSiteConditions>,
	locale: Locale,
	place: Place
): Promise<SiteSearchContent | null> {
	const query =
		text === '' || tooLong
			? null
			: { text, types: type ? [type] : SEARCH_TYPES, categories: [], method: null };
	const typed = await readResults(source, query, locale, place);
	const asked = query && !typed?.total ? askedWhere(text) : null;
	const again = query && asked ? await readResults(source, { ...query, text: asked }, locale, place) : null;
	const found = again?.total ? again : typed;
	return (
		found && {
			conditions: { text, type },
			tooLong,
			ignored,
			...found,
			...(asked && { asked }),
			texts: await textsOf(source, found.results, [], locale)
		}
	);
}
