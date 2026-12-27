import { error, json } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { readContent } from '../../../lib/server/load.ts';
import { readNames } from '../../../lib/server/names.ts';
import type { RequestHandler } from './$types';

/** For the script of the reader's own records. It is asked for nothing in particular: that would tell what the reader has. */
export const GET: RequestHandler = async ({ params: { locale }, locals }) => {
	if (!isLocale(locale)) error(404);
	return json(await readContent(locals.data, (source) => readNames(source, locale)));
};
