import { error } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { resolveView } from '../../../lib/contracts/views.ts';
import { readPage } from '../../../lib/server/read-model/read.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
	const found = resolveView(params.path);
	const page = url.searchParams.get('page') ?? '1';
	if (!found || !isLocale(params.locale) || !/^[1-9][0-9]{0,4}$/.test(page)) error(404);
	const content = readPage(found.view, found.entityId, params.locale, Number(page), url.searchParams.get('list'));
	if (!content) error(404);
	return { view: found.view, content };
};
