import { answer, type Pages } from '../../src/lib/server/answer.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import { noAssets } from '../../src/lib/server/assets/source.ts';
import { refusedReader, type Allowed } from '../../src/lib/server/callers.ts';
import { noArticles, watched, type ArticleSource } from '../../src/lib/server/editorial/source.ts';
import { sampleArticleSource } from '../../src/lib/server/editorial/sample.ts';
import type { FailureRecord } from '../../src/lib/server/failures.ts';
import { sampleReader, type Reader } from '../../src/lib/server/read-model/reader.ts';
import { isLocale } from '../../src/lib/contracts/locales.ts';
import { isHttpError } from '@sveltejs/kit';
import { GET as getFound } from '../../src/routes/[locale]/found/+server.ts';
import { GET as getNames } from '../../src/routes/[locale]/names/+server.ts';
import { openPage } from './pages.ts';

/** What is no page: the answers for the script. */
const ENDPOINTS = { found: getFound, names: getNames };

/** Kept pages in memory. */
export function memoryPages() {
	const kept = new Map<string, string>();
	const pages: Pages = {
		get: async (key) => kept.get(key) ?? null,
		put: async (key, page) => void kept.set(key, page)
	};
	return { kept, pages };
}

export type Visit = {
	pages?: Pages | null;
	build?: string;
	request?: RequestInit;
	data?: boolean;
	articles?: ArticleSource;
	/** Instead of the loaders and components of the address. */
	make?: () => Promise<Response>;
	broken?: { place: string | null } | null;
	/** The count of the caller. Usually there is none. */
	allowed?: Allowed;
};

/** One request, answered as src/hooks.server.ts does it. */
export async function visit(address: string, reader: Reader, options: Visit = {}) {
	const url = new URL(address, 'http://localhost');
	const [, locale = '', ...rest] = url.pathname.split('/');
	const path = rest.join('/');
	const route =
		url.pathname === '/health' ? '/health'
		: path === '' ? '/[locale]'
		: path === 'search' ? '/[locale]/search'
		: path === 'rights' ? '/[locale]/rights'
		: path === 'about' ? '/[locale]/about'
		: /^dialogue\/[^/]+$/.test(path) ? '/[locale]/dialogue/[quest]'
		: path in ENDPOINTS ? `/[locale]/${path}`
		: isLocale(locale) || path ? '/[locale]/[...path]'
		: null;
	const records: FailureRecord[] = [];
	const behind: Promise<unknown>[] = [];
	let made = 0;
	let data = reader;
	const articles = watched(options.articles ?? (reader === sampleReader ? sampleArticleSource : noArticles));
	const make = async () => {
		made++;
		if (options.make) return options.make();
		if (path in ENDPOINTS) {
			const get = ENDPOINTS[path as keyof typeof ENDPOINTS] as unknown as (event: unknown) => Promise<Response>;
			return get({ params: { locale }, url, locals: { data, assets: data === sampleReader ? sampleAssets : noAssets } }).catch((problem) => {
				if (!isHttpError(problem)) throw problem;
				return Response.json(problem.body, { status: problem.status });
			});
		}
		const { status, title, body } = await openPage(address, data, articles);
		const html = JSON.stringify({ title, body }, (key, value: unknown) => (key === 'parent' ? undefined : value));
		return new Response(html, { status, headers: { 'content-type': 'text/html', 'x-sveltekit-page': 'true', etag: '"own"', link: '</x.css>' } });
	};
	try {
		const { response, tag } = await answer(
			{ request: new Request(url, options.request), url, params: { locale, path, ...(path.startsWith('dialogue/') && { quest: path.slice(9) }) }, route, data: options.data ?? false },
			make,
			{
				reader,
				allowed: options.allowed ?? (async () => true),
				refuse: () => (data = refusedReader),
				pages: options.pages ?? null,
				build: options.build ?? 'build-1',
				articles,
				later: (task) => behind.push(task),
				record: (record) => records.push(record),
				broken: () => options.broken ?? null
			}
		);
		await Promise.all(behind);
		return { status: response.status, html: await response.text(), headers: response.headers, tag, made, records };
	} finally {
		await reader.close();
	}
}
