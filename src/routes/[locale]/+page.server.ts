import { readScenery, readSets, readStills, type StillFile } from '../../lib/server/assets/waystation.ts';
import { PLACES, type PlaceId } from '../../lib/waystation/places.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const near = Object.fromEntries(await Promise.all(PLACES.map(async ({ id }) => [id, await readStills(locals.assets, id)]))) as Record<PlaceId, StillFile[]>;
	return { scenery: await readScenery(locals.assets), sets: await readSets(locals.assets), near };
};
