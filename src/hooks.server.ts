import type { Handle } from '@sveltejs/kit/hooks';
import { isLocale } from './lib/contracts/locales.ts';

export const handle: Handle = async ({ event, resolve }) => {
	const locale = event.params.locale;
	const lang = isLocale(locale) ? locale : 'en';
	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%lang%', lang)
	});
	// Internal shell: nothing here is approved for publication yet.
	response.headers.set('x-robots-tag', 'noindex, nofollow');
	return response;
};
