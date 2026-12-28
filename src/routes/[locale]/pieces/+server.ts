import { error, json } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { readContent } from '../../../lib/server/load.ts';
import { readPieces } from '../../../lib/server/pieces.ts';
import type { RequestHandler } from './$types';

/** For the boards of a reader. It is asked for nothing in particular: that would tell what is on them. */
export const GET: RequestHandler = async ({ params: { locale }, locals }) => {
	if (!isLocale(locale)) error(404);
	return json(await readContent(locals.data, (source) => readPieces(source, locale)));
};
