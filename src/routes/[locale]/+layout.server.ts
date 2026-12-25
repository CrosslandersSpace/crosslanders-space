import { error } from '@sveltejs/kit';
import { isLocale } from '../../lib/contracts/locales.ts';
import { release } from '../../lib/server/read-model/read.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ params }) => {
	if (!isLocale(params.locale)) error(404);
	return { locale: params.locale, release };
};
