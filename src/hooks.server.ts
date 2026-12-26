import { SPACE_DATABASE } from '$app/env/private';
import type { Handle } from '@sveltejs/kit/hooks';
import { isLocale } from './lib/contracts/locales.ts';
import { connectTo } from './lib/server/connect.ts';
import { createStoreReader, sampleReader } from './lib/server/read-model/reader.ts';

export const handle: Handle = async ({ event, resolve }) => {
	const locale = event.params.locale;
	const lang = isLocale(locale) ? locale : 'en';
	const data = SPACE_DATABASE ? createStoreReader(connectTo(SPACE_DATABASE)) : sampleReader;
	event.locals.data = data;
	try {
		const response = await resolve(event, {
			transformPageChunk: ({ html }) => html.replace('%lang%', lang)
		});
		// Internal shell: nothing here is approved for publication yet.
		response.headers.set('x-robots-tag', 'noindex, nofollow');
		return response;
	} finally {
		await data.close();
	}
};
