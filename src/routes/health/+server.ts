import { json } from '@sveltejs/kit';
import { readHealth } from '../../lib/server/health.ts';
import type { RequestHandler } from './$types';

/** For whoever watches the site. It connects to the store as a page does. */
export const GET: RequestHandler = async ({ locals }) => {
	const health = await readHealth(locals.data);
	return json(health, { status: health.state === 'fine' || health.state === 'sample' ? 200 : 503 });
};
