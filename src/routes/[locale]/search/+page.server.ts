import { error } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { readPlace, readSiteConditions } from '../../../lib/search-address.ts';
import { readContent } from '../../../lib/server/load.ts';
import { readSiteSearch } from '../../../lib/server/read-model/site-search.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url, locals: { data } }) => {
	const place = readPlace(url.searchParams);
	const { locale } = params;
	if (!isLocale(locale) || !place) error(404);
	const conditions = readSiteConditions(url.searchParams);
	const { release, content } = await readContent(data, async (source) => ({
		release: source.release,
		content: await readSiteSearch(source, conditions, locale, place)
	}));
	if (!content) error(404);
	return { content, release, outage: null };
};
