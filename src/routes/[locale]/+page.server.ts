import { readScenery, readStills, type Stills } from '../../lib/server/assets/waystation.ts';
import { PLACES, type PlaceId } from '../../lib/waystation/places.ts';
import { withFills } from '../../lib/server/fills.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, route, parent }) => {
	const near = Object.fromEntries(await Promise.all(PLACES.map(async ({ id }) => [id, await readStills(locals.assets, id)]))) as Record<PlaceId, Stills>;
	return withFills({ locals, route, parent }, { stills: await readStills(locals.assets, 'home'), scenery: await readScenery(locals.assets), near, hasBook: Boolean(locals.book) });
};
