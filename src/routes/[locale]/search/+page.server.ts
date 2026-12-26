import { error } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { readSiteConditions } from '../../../lib/search-address.ts';
import { readSiteSearch } from '../../../lib/server/read-model/site-search.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const page = url.searchParams.get('page') ?? '1';
	if (!isLocale(params.locale) || !/^[1-9][0-9]{0,4}$/.test(page)) error(404);
	const content = await readSiteSearch(readSiteConditions(url.searchParams), params.locale, Number(page));
	if (!content) error(404);
	return { content };
};
