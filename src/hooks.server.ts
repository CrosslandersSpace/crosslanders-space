import { dev } from '$app/env';
import { SPACE_DATABASE } from '$app/env/private';
import type { Handle } from '@sveltejs/kit/hooks';
import { waitUntil } from 'cloudflare:workers';
import { isLocale } from './lib/contracts/locales.ts';
import { connectTo } from './lib/server/connect.ts';
import { sampleArticleSource } from './lib/server/editorial/sample.ts';
import { noArticles } from './lib/server/editorial/source.ts';
import { setHeaders } from './lib/server/headers.ts';
import { createStoreReader, sampleReader } from './lib/server/read-model/reader.ts';
import type { CategoryCache } from './lib/server/read-model/store-search.ts';

/** Kept between requests. Only label numbers and keys, and used only while their release is published. */
const categories: CategoryCache = {};

export const handle: Handle = async ({ event, resolve }) => {
	const locale = event.params.locale;
	const lang = isLocale(locale) ? locale : 'en';
	const data = SPACE_DATABASE ? createStoreReader(connectTo(SPACE_DATABASE), categories) : sampleReader;
	event.locals.data = data;
	event.locals.articles = SPACE_DATABASE ? noArticles : sampleArticleSource;
	try {
		const response = await resolve(event, {
			transformPageChunk: ({ html }) => html.replace('%lang%', lang)
		});
		setHeaders(response.headers, { dev });
		return response;
	} finally {
		// It takes the database two answers, for which the reader does not have to wait.
		if (SPACE_DATABASE) waitUntil(data.close());
	}
};
