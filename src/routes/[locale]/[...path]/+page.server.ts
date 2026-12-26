import { error, redirect } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { entityPath } from '../../../lib/contracts/links.ts';
import { resolveView } from '../../../lib/contracts/views.ts';
import { readConditions } from '../../../lib/search-address.ts';
import { readContent } from '../../../lib/server/load.ts';
import { readItems } from '../../../lib/server/read-model/item-page.ts';
import { readPage, viewOf } from '../../../lib/server/read-model/read.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url, locals: { data } }) => {
	const found = resolveView(params.path);
	const page = url.searchParams.get('page') ?? '1';
	const { locale } = params;
	if (!found || !isLocale(locale) || !/^[1-9][0-9]{0,4}$/.test(page)) error(404);
	const { view, entityId } = found;
	const { release, owner, content } = await readContent(data, async (source) => {
		const owner = entityId === null ? view.id : await viewOf(source, view.id, entityId);
		if (owner !== view.id) return { release: source.release, owner, content: null };
		const content =
			// The search reads the sample. Beside a real release it would show invented items.
			view.id === 'I01V' && data.isSample
				? await readItems(readConditions(url.searchParams), locale, Number(page))
				: await readPage(source, view, entityId, locale, Number(page), url.searchParams.get('list'));
		return { release: source.release, owner, content };
	});
	if (entityId !== null && owner !== view.id)
		redirect(307, entityPath({ type: 'quest', id: entityId }, locale, owner === 'G04')! + url.search);
	if (!content) error(404);
	// The release of this content: it takes the place of the one the frame was loaded with.
	return { view, content, release, outage: null };
};
