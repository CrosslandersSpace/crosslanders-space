import { error, json } from '@sveltejs/kit';
import { isLocale } from '../../../../lib/contracts/locales.ts';
import { readShown } from '../../../../lib/server/assets/shown.ts';
import { readContent } from '../../../../lib/server/load.ts';
import type { RequestHandler } from './$types';

/** What the viewer needs to know of a thing, when a reader asks for its model. */
export const GET: RequestHandler = async ({ params: { locale, id }, locals }) => {
	if (!isLocale(locale) || !/^\d{1,18}$/.test(id)) error(404);
	const shown = await readContent(locals.data, (source) => readShown(source, locals.assets, id, locale));
	return shown ? json(shown) : error(404);
};
