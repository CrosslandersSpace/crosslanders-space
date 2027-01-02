import { dev, version } from '$app/env';
import { SPACE_DATABASE } from '$app/env/private';
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { env, waitUntil } from 'cloudflare:workers';
import { haveWords } from './lib/languages/apart.ts';
import { isLocale } from './lib/contracts/locales.ts';
import { sampleAssets } from './lib/server/assets/sample.ts';
import { forPage } from './lib/server/assets/season.ts';
import { noAssets } from './lib/server/assets/source.ts';
import { answer, type Pages } from './lib/server/answer.ts';
import { countIn, refusedReader } from './lib/server/callers.ts';
import { connectTo } from './lib/server/connect.ts';
import { sampleArticleSource } from './lib/server/editorial/sample.ts';
import { noArticles, watched } from './lib/server/editorial/source.ts';
import { placeOf, writeRecord } from './lib/server/failures.ts';
import { setHeaders } from './lib/server/headers.ts';
import { viewName } from './lib/server/page-address.ts';
import { createStoreReader, sampleReader } from './lib/server/read-model/reader.ts';
import { inTheirLanguage } from './lib/server/their-language.ts';
import type { SiteFiles } from './lib/test-site/files.ts';
import { TEST_SITE } from './lib/test-site/mode.ts';
import type { CategoryCache } from './lib/server/read-model/store-search.ts';

/** Kept between requests. Only label numbers and keys, and used only while their release is published. */
const categories: CategoryCache = {};

/** Pages of an old build or release are never asked for again. They go by themselves. */
const SECONDS_KEPT = 7 * 24 * 60 * 60;
type Namespace = {
	get(key: string): Promise<string | null>;
	put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
};
/** Only with the binding, which cloudflare.config.ts declares in one mode. */
function openPages(): Pages | null {
	const kept = (env as { SPACE_PAGES?: Namespace }).SPACE_PAGES;
	if (!kept || dev) return null;
	return {
		get: (key) => kept.get(key),
		put: (key, page) => kept.put(key, page, { expirationTtl: SECONDS_KEPT })
	};
}

export const handle: Handle = async ({ event, resolve }) => {
	const { locals, request, url, params } = event;
	const locale = params.locale;
	const lang = isLocale(locale) ? locale : 'en';
	const files = TEST_SITE ? (env as { SPACE_FILES: SiteFiles }).SPACE_FILES : null;
	// No invented model beside a real release.
	locals.assets = files ? files.assets : SPACE_DATABASE ? noAssets : sampleAssets;
	const reader = files ? files.reader(lang) : SPACE_DATABASE ? createStoreReader(connectTo(SPACE_DATABASE), categories) : sampleReader;
	const articles = watched(files ? files.articles : SPACE_DATABASE ? noArticles : sampleArticleSource);
	// A file is not a page: it is kept for ever, and needs no data.
	if (event.route.id === '/assets/[folder]/[name]') return resolve(event);
	const { season, assets } = await forPage(locals.assets, Date.now());
	locals.assets = assets;
	if (files) haveWords(lang, await files.words(lang));
	locals.data = reader;
	const book = files?.book;
	locals.book = book ? () => book(lang) : null;
	locals.articles = articles;
	const make = async () => resolve(event, { transformPageChunk: ({ html }) => inTheirLanguage(html.replace('"%lang%"', `"${lang}" data-season="${season}"${locals.fills ? ' data-fills' : ''}${TEST_SITE ? ' data-marked' : ''}`)) });
	try {
		const { response, tag } = await answer(
			{ request, url, params, route: event.route.id, data: event.isDataRequest },
			make,
			{
				reader,
				// The one that Cloudflare sets for the connection. A header that a caller can write is never read.
				allowed: countIn(env as Record<string, unknown>, request.headers.get('cf-connecting-ip')),
				refuse: () => (locals.data = refusedReader),
				pages: openPages(),
				// A kept page of another season has other pictures.
				build: `${version} ${season}`,
				articles,
				later: waitUntil,
				record: writeRecord,
				broken: () => locals.broken ?? null
			}
		);
		setHeaders(response.headers, { dev, tag, view: viewName({ route: event.route.id, params, url }) });
		return response;
	} finally {
		// It takes the database two answers, for which the reader does not have to wait.
		if (SPACE_DATABASE) waitUntil(reader.close());
	}
};

/** Instead of the usual one, which writes the whole error: that can have words of the reader or a value. */
export const handleError: HandleServerError = ({ kind, error, event }) => {
	// The page that says so is not the one that was meant.
	event.locals.fills = false;
	if (kind !== 'unknown') return;
	event.locals.broken = { place: placeOf(error) };
	if (dev) console.error(error);
};
