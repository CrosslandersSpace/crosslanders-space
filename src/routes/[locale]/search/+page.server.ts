import { error } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { readPlace, readSiteConditions } from '../../../lib/search-address.ts';
import { readSiteSearch } from '../../../lib/server/read-model/site-search.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const place = readPlace(url.searchParams);
	if (!isLocale(params.locale) || !place) error(404);
	const content = await readSiteSearch(readSiteConditions(url.searchParams), params.locale, place);
	if (!content) error(404);
	return { content };
};
