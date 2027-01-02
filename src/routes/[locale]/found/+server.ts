import { error, json } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { readConditions } from '../../../lib/search-address.ts';
import { dyeColours } from '../../../lib/server/assets/dye-colours.ts';
import { readFound } from '../../../lib/server/found.ts';
import { readContent } from '../../../lib/server/load.ts';
import type { RequestHandler } from './$types';

/**
 * All results of a search for items, for the script that narrows them by what the reader has noted. It is asked with
 * the conditions of the page and nothing else, whatever is noted and chosen.
 */
export const GET: RequestHandler = async ({ params: { locale }, url, locals }) => {
	if (!isLocale(locale)) error(404);
	const { pictures } = await locals.assets.index('pictures');
	return json(await readContent(locals.data, (source) => readFound(source, readConditions(url.searchParams), locale, pictures, () => dyeColours(locals.assets))));
};
