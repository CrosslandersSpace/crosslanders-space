import { error } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { readPlace, readSiteConditions } from '../../../lib/search-address.ts';
import type { EntityType } from '../../../lib/contracts/web.ts';
import { readSmallPictures } from '../../../lib/server/assets/shown.ts';
import { portraitsOf, type Portraits } from '../../../lib/server/editorial/stories.ts';
import { readContent } from '../../../lib/server/load.ts';
import { readSiteSearch } from '../../../lib/server/read-model/site-search.ts';
import { withFills } from '../../../lib/server/fills.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url, locals, route, parent }) => {
	const { data, assets } = locals;
	const place = readPlace(url.searchParams);
	const { locale } = params;
	if (!isLocale(locale) || !place) error(404);
	const conditions = readSiteConditions(url.searchParams);
	const { release, content } = await readContent(data, async (source) => ({
		release: source.release,
		content: await readSiteSearch(source, conditions, locale, place)
	}));
	if (!content) error(404);
	const idsOf = (type: EntityType) => content.results.flatMap(({ ref }) => (ref.type === type ? [ref.id] : []));
	const people = idsOf('character');
	const portraits: Portraits = people.length > 0 ? await portraitsOf(assets) : new Map();
	const faces = Object.fromEntries(people.flatMap((id) => (portraits.has(id) ? [[id, portraits.get(id)!]] : [])));
	return withFills({ locals, route, parent }, { content, pictures: await readSmallPictures(assets, idsOf('item')), faces, release, outage: null });
};
