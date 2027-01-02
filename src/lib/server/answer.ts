import { LIMITS } from '../limits.ts';
import { limitedAs, type Allowed } from './callers.ts';
import type { WatchedArticles } from './editorial/source.ts';
import { failureOf, type Failure, type FailureRecord } from './failures.ts';
import { pageAddress, viewName } from './page-address.ts';
import type { Reader, StoreReader } from './read-model/reader.ts';

/** Where finished pages are kept, for all readers. */
export interface Pages {
	get(key: string): Promise<string | null>;
	put(key: string, page: string): Promise<unknown>;
}
/** A place for pages that does not answer must not hold up the page. */
const PATIENCE = 1_000;

type Asked = {
	request: Request;
	url: URL;
	params: Partial<Record<string, string>>;
	route: string | null;
	/** Not for a page but for its data. */
	data: boolean;
};
type Tools = {
	reader: Reader | StoreReader;
	/** Counts a call that is a lot of work. false: the caller has to wait. */
	allowed: Allowed;
	/** From now on the page gets no data, and says why. */
	refuse: () => void;
	/** null: nothing is kept, and every answer says `no-store`. */
	pages: Pages | null;
	/** Of this build of the site: another one makes other pages. */
	build: string;
	articles: WatchedArticles;
	/** Runs behind the answer. */
	later: (task: Promise<unknown>) => void;
	record: (record: FailureRecord) => void;
	/** Set by the error hook: the place in the code. */
	broken: () => { place: string | null } | null;
};
type Kept = { html: string; type: string; link: string | null };
/** `tag`: a browser may keep the page and ask with it whether it is still good. null: nobody may keep it. */
export type Answer = { response: Response; tag: string | null };

const isStore = (reader: Reader | StoreReader): reader is StoreReader => 'published' in reader;

async function digest(parts: string[]): Promise<string> {
	const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(parts)));
	return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A network between may have made a tag a weak one. */
const names = (header: string | null, tag: string) =>
	(header ?? '').split(',').some((one) => one.trim().replace(/^W\//, '') === tag);

/** What SvelteKit says about every page. A page that says anything else about itself is not kept. */
const KNOWN = new Set(['content-type', 'content-length', 'etag', 'link', 'x-sveltekit-page']);

const pageOf = ({ html, type, link }: Kept) => new Response(html, { headers: { 'content-type': type, ...(link && { link }) } });

/** Answers one request. The rules for kept pages are in the README, "Kept pages". */
export async function answer(asked: Asked, makeAny: () => Promise<Response>, tools: Tools): Promise<Answer> {
	const { request } = asked;
	const { reader, pages, articles, later } = tools;
	const store = isStore(reader) ? reader : null;
	const start = Date.now();
	const record = (failure: Failure, status: number, more: Partial<Pick<FailureRecord, 'code' | 'place'>> = {}) =>
		tools.record({
			event: 'request_failed',
			at: new Date(start).toISOString(),
			view: viewName(asked),
			release: store?.release ?? null,
			status,
			failure,
			code: null,
			place: null,
			...more,
			milliseconds: Date.now() - start
		});
	let cacheFailed = false;

	/** Only what is made is counted: a kept page costs a caller nothing. */
	async function make(): Promise<Response> {
		const as = limitedAs(asked);
		if (!as || (await tools.allowed(as))) return makeAny();
		tools.refuse();
		// An answer for a script has no page around it.
		const response = as === 'lists' || asked.data ? Response.json({ message: 'too many requests' }, { status: 429 }) : await makeAny();
		if (response.status === 429) response.headers.set('retry-after', String(LIMITS[as].period));
		return response;
	}

	async function keptOrMade(): Promise<Answer> {
		const unkept = async () => ({ response: await make(), tag: null });
		const address = store && pages && request.method === 'GET' && !asked.data ? pageAddress(asked) : null;
		// Always asked first. If there is no answer, the page says why.
		const release = address && (await store!.published().catch(() => null));
		if (!release || (address.release !== null && address.release !== release.id)) return unkept();

		// Articles from outside of the build change without it. Without an answer the page says why.
		const outside = address.articles && !articles.inBuild;
		const mark = outside ? await articles.mark().catch(() => null) : null;
		if (outside && mark === null) return unkept();

		const key = await digest([tools.build, release.mark, address.address, ...(mark === null ? [] : [mark])]);
		const tag = `"${key}"`;
		if (names(request.headers.get('if-none-match'), tag)) return { response: new Response(null, { status: 304 }), tag };

		const kept = await within(PATIENCE, () => pages!.get(key))
			.then((text) => (text === null ? null : (JSON.parse(text) as Kept)))
			.catch(() => ((cacheFailed = true), null));
		// The release or an article may have been withdrawn while the page was fetched.
		const unchanged = async () => (mark === null || (await articles.unchanged().catch(() => false))) && store!.unchanged();
		if (kept) return (await unchanged()) ? { response: pageOf(kept), tag } : unkept();

		const made = await make();
		const complete = made.status === 200 && store!.whole()?.mark === release.mark;
		// An article on a page that is not known for them: the key does not tell which.
		const untold = mark === null && articles.outside();
		if (!complete || untold || [...made.headers.keys()].some((name) => !KNOWN.has(name)))
			return { response: made, tag: null };
		const page: Kept = {
			html: await made.text(),
			type: made.headers.get('content-type') ?? 'text/html',
			link: made.headers.get('link')
		};
		if (!cacheFailed)
			later(
				Promise.resolve()
					.then(() => pages!.put(key, JSON.stringify(page)))
					.catch(() => record('cache', 200))
			);
		return { response: pageOf(page), tag };
	}

	let result: Answer;
	try {
		result = await keptOrMade();
	} catch (error) {
		record('page', 500, tools.broken() ?? {});
		throw error;
	}
	const { status } = result.response;
	const broken = tools.broken();
	// The frame of a page is there without data too, with status 200.
	if (store?.failure) {
		const { failure, code } = failureOf(store.failure);
		record(failure, status, { code });
	} else if (articles.failed()) record('articles', status);
	else if (broken || status >= 500) record('page', status, broken ?? {});
	else if (cacheFailed) record('cache', status);
	return result;
}

function within<T>(milliseconds: number, task: () => Promise<T>): Promise<T> {
	let timer: ReturnType<typeof setTimeout>;
	const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('late')), milliseconds)));
	return Promise.race([task(), late]).finally(() => clearTimeout(timer));
}
