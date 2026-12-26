import { error, redirect } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { entityPath } from '../../../lib/contracts/links.ts';
import { resolveView } from '../../../lib/contracts/views.ts';
import { readConditions } from '../../../lib/search-address.ts';
import { readItems } from '../../../lib/server/read-model/item-page.ts';
import { readPage, viewOf } from '../../../lib/server/read-model/read.ts';
import { readWithSections } from '../../../lib/server/read-model/systems.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const found = resolveView(params.path);
	const page = url.searchParams.get('page') ?? '1';
	if (!found || !isLocale(params.locale) || !/^[1-9][0-9]{0,4}$/.test(page)) error(404);
	const { view, entityId } = found;
	const owner = entityId && viewOf(view.id, entityId);
	if (owner && owner !== view.id)
		redirect(307, entityPath({ type: 'quest', id: entityId }, params.locale, owner === 'G04')! + url.search);
	const { locale } = params;
	const read = (page: number, list: string | null) => readPage(view, entityId, locale, page, list);
	const list = url.searchParams.get('list');
	const { content, sections } =
		view.id === 'I01V'
			? { content: await readItems(readConditions(url.searchParams), locale, Number(page)), sections: [] }
			: entityId !== null
				? { content: read(Number(page), list), sections: [] }
				: await readWithSections(view.id, locale, Number(page), list, read);
	if (!content) error(404);
	return { view, content, sections };
};
