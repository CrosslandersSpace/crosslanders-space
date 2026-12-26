import { readRelease } from '../lib/server/load.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => readRelease(locals.data);
