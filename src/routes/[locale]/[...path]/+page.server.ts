import { error, redirect } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { entityPath } from '../../../lib/contracts/links.ts';
import { resolveView } from '../../../lib/contracts/views.ts';
import { readConditions } from '../../../lib/search-address.ts';
import { readItems } from '../../../lib/server/read-model/item-page.ts';
import { readPage, viewOf } from '../../../lib/server/read-model/read.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const found = resolveView(params.path);
	const page = url.searchParams.get('page') ?? '1';
	if (!found || !isLocale(params.locale) || !/^[1-9][0-9]{0,4}$/.test(page)) error(404);
	const { view, entityId } = found;
	const owner = entityId && viewOf(view.id, entityId);
	if (owner && owner !== view.id)
		redirect(307, entityPath({ type: 'quest', id: entityId }, params.locale, owner === 'G04')! + url.search);
	const content =
		view.id === 'I01V'
			? await readItems(readConditions(url.searchParams), params.locale, Number(page))
			: readPage(view, entityId, params.locale, Number(page), url.searchParams.get('list'));
	if (!content) error(404);
	return { view, content };
};
