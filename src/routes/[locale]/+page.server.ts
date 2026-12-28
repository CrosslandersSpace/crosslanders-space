import { readScenery } from '../../lib/server/assets/waystation.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({ scenery: await readScenery(locals.assets) });
