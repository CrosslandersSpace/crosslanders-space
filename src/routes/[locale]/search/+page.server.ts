import { error } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { readSiteConditions } from '../../../lib/search-address.ts';
import { readContent } from '../../../lib/server/load.ts';
import { readSiteSearch } from '../../../lib/server/read-model/site-search.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url, locals: { data } }) => {
	const page = url.searchParams.get('page') ?? '1';
	const { locale } = params;
	if (!isLocale(locale) || !/^[1-9][0-9]{0,4}$/.test(page)) error(404);
	const conditions = readSiteConditions(url.searchParams);
	const { release, content } = await readContent(data, async ({ release }) => ({
		release,
		// The search reads the sample. Beside a real release it would show invented names.
		content: data.isSample ? { search: await readSiteSearch(conditions, locale, Number(page)) } : null
	}));
	if (content && !content.search) error(404);
	return { content: content && content.search, release, outage: null };
};
