import { error, json } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { readWardrobe } from '../../../lib/server/assets/shown.ts';
import type { RequestHandler } from './$types';

/** All that can be worn on the figure. It is asked for nothing in particular, as in `pieces`. */
export const GET: RequestHandler = async ({ params: { locale }, locals }) => {
	const wardrobe = isLocale(locale) ? await readWardrobe(locals.assets) : null;
	return wardrobe ? json(wardrobe) : error(404);
};
