import { languageOf, wantedIn } from '../lib/browser-language.ts';
import type { RequestHandler } from './$types';

/** Nobody is asked for a language: the browser says it, and every page has the choice of another one. */
export const GET: RequestHandler = ({ request }) =>
	new Response(null, {
		status: 302,
		headers: { location: `/${languageOf(wantedIn(request.headers.get('accept-language')))}`, vary: 'accept-language' }
	});
