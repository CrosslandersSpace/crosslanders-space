import { error } from '@sveltejs/kit';
import { isLocale } from '../../lib/contracts/locales.ts';
import { readRelease } from '../../lib/server/load.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ params, locals }) => {
	if (!isLocale(params.locale)) error(404);
	return { locale: params.locale, ...(await readRelease(locals.data)) };
};
