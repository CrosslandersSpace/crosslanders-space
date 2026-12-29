import { readScenery, readStills, type Stills } from '../../lib/server/assets/waystation.ts';
import { PLACES, type PlaceId } from '../../lib/waystation/places.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const near = Object.fromEntries(await Promise.all(PLACES.map(async ({ id }) => [id, await readStills(locals.assets, id)]))) as Record<PlaceId, Stills>;
	return { stills: await readStills(locals.assets, 'home'), scenery: await readScenery(locals.assets), near };
};
