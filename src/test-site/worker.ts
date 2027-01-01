import site from 'site-server';
import { isLocale } from '../lib/contracts/locales.ts';
import { NAME_FILES, openFiles, type AssetFile, type FileName, type NameFile } from '../lib/test-site/files.ts';
import { hasOther } from '../lib/test-site/guide.ts';
import { filesFor } from '../lib/test-site/needed.ts';
import type { PartRow } from '../lib/test-site/parts.ts';
import { patiently } from './again.ts';
import { OURS } from './ours.ts';
import { env } from './workers.ts';

/** Written into this file by the build, so that code and data are always of the same version. */
declare const __VERSION__: {
	id: string;
	/** Address of each file of the release. Its name has the digest of its content. */
	data: Record<'release' | 'search' | 'tiles' | 'records' | NameFile | 'articles' | AssetFile, string> & Partial<Record<FileName, string>>;
	/** The folder of the parts of the names. Its name has the digest of them all. */
	parts: string;
	/** What the scripts of the pages say, for each language. */
	words: Record<string, string>;
	/** The styles and scripts of the pages, and the large ones that no page needs to be read. */
	files: string[];
	large: string[];
};
type Extended = Event & { waitUntil(task: Promise<unknown>): void };
type Fetched = Extended & { request: Request; respondWith(answer: Promise<Response>): void };
/** Only what is used here: the types of a page and of a worker cannot be loaded together. */
const worker = self as unknown as {
	skipWaiting(): Promise<void>;
	registration: { active: unknown };
	clients: { claim(): Promise<void>; matchAll(wanted: { includeUncontrolled: boolean }): Promise<{ url: string; postMessage(what: unknown): void }[]> };
	location: Location;
	addEventListener(type: 'install' | 'activate', listener: (event: Extended) => void): void;
	addEventListener(type: 'fetch', listener: (event: Fetched) => void): void;
};

const HERE = OURS + __VERSION__.id;
const kept = new Set([...__VERSION__.files, ...__VERSION__.large, ...Object.values(__VERSION__.words), ...Object.values(__VERSION__.data)]);

/** For the page that starts the site: it says that it is still trying. */
async function dropped(): Promise<void> {
	for (const page of await worker.clients.matchAll({ includeUncontrolled: true })) page.postMessage('dropped');
}
const ask = (address: string, more: RequestInit = {}) =>
	patiently(
		async () => {
			const found = await fetch(address, more);
			// To its end: the connection can also be cut in the middle.
			await found.clone().arrayBuffer();
			return found;
		},
		() => void dropped()
	);

/** What is on its way: it is asked for once, whoever needs it. */
const coming = new Map<string, Promise<Response>>();
/** From the place of this version, else from the network. */
async function fileAt(address: string, more?: RequestInit): Promise<Response> {
	if (!coming.has(address)) coming.set(address, bring(address, more).finally(() => coming.delete(address)));
	return (await coming.get(address)!).clone();
}
/** What the page that is asked for will need. Once for each file: after that it is read already. */
const hastened = new Set<FileName>();
function hasten(name: FileName): void {
	const file = __VERSION__.data[name];
	if (file === undefined || hastened.has(name)) return;
	hastened.add(name);
	fileAt(file).catch(() => hastened.delete(name));
}
/** The same for a reader who waits for it: nothing else is loaded meanwhile. */
const neededAt = (address: string) => waited(fileAt(address));
async function bring(address: string, more?: RequestInit): Promise<Response> {
	const place = await caches.open(HERE).catch(() => null);
	const known = await place?.match(address);
	if (known) return known;
	const found = await ask(address, more);
	// Any unknown address gets the page that starts the site, with status 200.
	if (!found.ok || found.headers.get('content-type')?.startsWith('text/html')) throw new Error('not there');
	await place?.put(address, found.clone()).catch(() => {});
	return found;
}

/** No long trying without a network where another file can do. */
async function reachable(address: string): Promise<void> {
	if (!navigator.onLine && !(await caches.match(address).catch(() => undefined))) throw new Error('no network');
}
const files = openFiles(async (name) => {
	const address = __VERSION__.data[name];
	if (address === undefined) throw new Error(`no file ${name} in this version`);
	// What stands in the file of all records too.
	if (hasOther(name)) await reachable(address);
	return (await (await neededAt(address)).json()) as unknown;
}, async (number) => {
	const address = `${__VERSION__.parts}${number}.json`;
	// All names together can be here.
	await reachable(address);
	return (await (await neededAt(address)).json()) as PartRow[];
}, __VERSION__.data.book !== undefined);
env.SPACE_FILES = files;

/** How much a reader waits for at the moment, and when the last of it was there. */
let waiting = 0;
let served = 0;
const QUIET = 4000;
async function waited<T>(answer: Promise<T>): Promise<T> {
	waiting++;
	try {
		return await answer;
	} finally {
		waiting--;
		served = Date.now();
	}
}
const quietIn = () => (waiting > 0 ? QUIET : served + QUIET - Date.now());
let ahead: Promise<void> | undefined;
/** So that a search that follows starts at once: after this page is there, and before anything large is loaded. */
async function searchAhead(address: URL): Promise<void> {
	const locale = address.pathname.split('/')[1];
	await new Promise((resolve) => setTimeout(resolve, 500));
	if (waiting === 0 && isLocale(locale)) await files.prepare(locale).catch(() => {});
}
/** Everything else, so that the next pages are there without the network. It waits until nobody needs the line. Who saves data gets it page by page. */
function restAhead(address: URL): Promise<void> {
	const locale = address.pathname.split('/')[1];
	// The way from `/` to a language is no page yet.
	if (!isLocale(locale)) return Promise.resolve();
	if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return Promise.resolve();
	return (ahead ??= (async () => {
		const { data, large, words } = __VERSION__;
		const own: FileName[] = [`seen-${locale}`, `texts-${locale}`];
		for (const file of [words[locale]!, data.search, ...own.flatMap((name) => data[name] ?? []), data.tiles, data['assets-pictures'], data.records, data['assets-models'], data['assets-songs'], data['assets-dyes'], data['assets-motions'], data.articles, ...NAME_FILES.map((name) => data[name]), ...large]) {
			for (let left = quietIn(); left > 0; left = quietIn()) await new Promise((resolve) => setTimeout(resolve, left));
			await fileAt(file, { priority: 'low' });
		}
	})().catch(() => (ahead = undefined)));
}

/** The page that waits for the first version, made while the rest of what it needs is still on its way. */
const made = new Map<string, Promise<Response | null>>();

worker.addEventListener('install', (event) => {
	// With all that the page needs that waits for it. A version that does not have this never takes over.
	const all = async () => {
		const pages = await worker.clients.matchAll({ includeUncontrolled: true });
		const needed = new Set(pages.flatMap(({ url }) => filesFor(new URL(url), navigator.languages)));
		const first = worker.registration.active ? undefined : pages[0]?.url;
		if (first !== undefined) made.set(first, answerTo(new Request(first, { headers: { accept: 'text/html' } })));
		// Each to its end also when one fails: what is stored by then stays, and the next try asks only for the rest.
		const ends = await Promise.allSettled([...__VERSION__.files, ...[...needed].flatMap((name) => __VERSION__.data[name] ?? [])].map((address) => fileAt(address)));
		for (const end of ends) if (end.status === 'rejected') throw end.reason;
		await worker.skipWaiting();
	};
	event.waitUntil(all());
});
worker.addEventListener('activate', (event) => {
	const old = async () => {
		for (const name of await caches.keys()) if (name.startsWith(OURS) && name !== HERE) await caches.delete(name);
		await worker.clients.claim();
	};
	event.waitUntil(old());
});

worker.addEventListener('fetch', (event) => {
	const { request } = event;
	const address = new URL(request.url);
	const { origin, pathname } = address;
	if (origin !== worker.location.origin || (request.method !== 'GET' && request.method !== 'HEAD')) return;
	if (kept.has(pathname)) return event.respondWith(neededAt(pathname));
	// Pictures, models and sounds: not kept here, only asked for again. A player that wants a part of a sound asks by itself.
	if (pathname.startsWith('/assets/') && !request.headers.has('range')) return event.respondWith(waited(ask(pathname)));
	// The way out when this worker is broken must not lead through it.
	if (pathname === '/sw.js' || pathname.startsWith('/_test/') || pathname.startsWith('/assets/') || pathname.startsWith('/_app/')) return;
	// All at once: the page itself asks for one after another.
	if (request.headers.get('accept')?.includes('text/html')) for (const name of filesFor(address, navigator.languages)) hasten(name);
	const answer = waited(page(request));
	event.respondWith(answer);
	event.waitUntil(answer.then(() => searchAhead(address)).then(() => restAhead(address), () => {}));
});

/** Null if the site has no answer. */
async function answerTo(request: Request): Promise<Response | null> {
	try {
		const headers = new Headers(request.headers);
		// The browser adds it only on the way to the network, behind this worker.
		if (!headers.has('accept-language')) headers.set('accept-language', navigator.languages.join(','));
		const answer = await site.fetch(new Request(request.url, { method: request.method, headers }), env);
		return answer.status < 500 ? answer : null;
	} catch {
		// The same as an answer that says so.
		return null;
	}
}
async function page(request: Request): Promise<Response> {
	const ready = request.method === 'GET' ? made.get(request.url) : undefined;
	// Only once: a page is of the moment at which it is asked for.
	made.clear();
	// Without an answer the page that starts the site. It looks for a newer version, and says so if that does not help either.
	return (await ready) ?? (await answerTo(request)) ?? ask('/');
}
