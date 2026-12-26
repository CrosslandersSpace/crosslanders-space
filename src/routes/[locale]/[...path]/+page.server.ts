import { error, redirect } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { entityPath } from '../../../lib/contracts/links.ts';
import { resolveView } from '../../../lib/contracts/views.ts';
import { readConditions, readPlace } from '../../../lib/search-address.ts';
import { readContent } from '../../../lib/server/load.ts';
import { readItems } from '../../../lib/server/read-model/item-page.ts';
import { readPage, viewOf } from '../../../lib/server/read-model/read.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url, locals: { data } }) => {
	const found = resolveView(params.path);
	const place = readPlace(url.searchParams);
	const { locale } = params;
	if (!found || !isLocale(locale) || !place) error(404);
	const { view, entityId } = found;
	const { release, owner, content } = await readContent(data, async (source) => {
		const owner = entityId === null ? view.id : await viewOf(source, view.id, entityId);
		if (owner !== view.id) return { release: source.release, owner, content: null };
		const content =
			view.id === 'I01V'
				? await readItems(source, readConditions(url.searchParams), locale, place)
				: await readPage(source, view, entityId, locale, place.page, url.searchParams.get('list'));
		return { release: source.release, owner, content };
	});
	if (entityId !== null && owner !== view.id)
		redirect(307, entityPath({ type: 'quest', id: entityId }, locale, owner === 'G04')! + url.search);
	if (!content) error(404);
	// The release of this content: it takes the place of the one the frame was loaded with.
	return { view, content, release, outage: null };
};
