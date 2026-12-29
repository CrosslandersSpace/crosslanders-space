import { error, json } from '@sveltejs/kit';
import { isLocale } from '../../../../lib/contracts/locales.ts';
import { readContent } from '../../../../lib/server/load.ts';
import { readSongShelf } from '../../../../lib/server/shelves.ts';
import type { RequestHandler } from './$types';

/** For the script of the front page, when a reader opens a place that has something to show at once. */
export const GET: RequestHandler = async ({ params: { locale, place }, locals }) => {
	if (!isLocale(locale)) error(404);
	if (place === 'songs') return json(await readContent(locals.data, (source) => readSongShelf(source, locals.assets, locale)));
	error(404);
};
