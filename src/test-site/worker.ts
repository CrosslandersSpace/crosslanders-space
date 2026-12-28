import site from 'site-server';
import { filesFor, openFiles, type FileName } from '../lib/test-site/files.ts';
import type { PartRow } from '../lib/test-site/parts.ts';
import { patiently } from './again.ts';
import { OURS } from './ours.ts';
import { env } from './workers.ts';

/** Written into this file by the build, so that code and data are always of the same version. */
declare const __VERSION__: {
	id: string;
	/** Address of each file of the release. Its name has the digest of its content. */
	data: Record<'release' | 'search' | 'records' | 'names' | 'articles' | 'assets', string> & Partial<Record<FileName, string>>;
	/** The folder of the parts of the names. Its name has the digest of them all. */
	parts: string;
	/** The styles and scripts of the pages, and the large ones that no page needs to be read. */
	files: string[];
	large: string[];
};
type Extended = Event & { waitUntil(task: Promise<unknown>): void };
type Fetched = Extended & { request: Request; respondWith(answer: Promise<Response>): void };
/** Only what is used here: the types of a page and of a worker cannot be loaded together. */
const worker = self as unknown as {
	skipWaiting(): Promise<void>;
	clients: { claim(): Promise<void>; matchAll(wanted: { includeUncontrolled: boolean }): Promise<{ url: string; postMessage(what: unknown): void }[]> };
	location: Location;
	addEventListener(type: 'install' | 'activate', listener: (event: Extended) => void): void;
	addEventListener(type: 'fetch', listener: (event: Fetched) => void): void;
};

const HERE = OURS + __VERSION__.id;
const kept = new Set([...__VERSION__.files, ...__VERSION__.large, ...Object.values(__VERSION__.data)]);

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

env.SPACE_FILES = openFiles(async (name) => {
	const address = __VERSION__.data[name];
	if (address === undefined) throw new Error(`no file ${name} in this version`);
	return (await (await fileAt(address)).json()) as unknown;
}, async (number) => (await (await fileAt(`${__VERSION__.parts}${number}.json`)).json()) as PartRow[]);

/** When a page or one of its files was last asked for. */
let asked = 0;
const QUIET = 4000;
let ahead: Promise<void> | undefined;
/** Everything else, so that the next pages are there without the network. It waits until nobody needs the line. Who saves data gets it page by page. */
function restAhead(address: URL): Promise<void> {
	if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return Promise.resolve();
	return (ahead ??= (async () => {
		const locale = address.pathname.split('/')[1] ?? '';
		const { data, large } = __VERSION__;
		const texts = data[`texts-${locale}` as FileName] ? ([`texts-${locale}`, `seen-${locale}`] as FileName[]) : [];
		for (const file of [data.search, ...texts.map((name) => data[name]!), data.records, data.names, data.articles, data.assets, ...large]) {
			for (let left = asked + QUIET - Date.now(); left > 0; left = asked + QUIET - Date.now()) await new Promise((resolve) => setTimeout(resolve, left));
			await fileAt(file, { priority: 'low' });
		}
	})().catch(() => (ahead = undefined)));
}

worker.addEventListener('install', (event) => {
	// With all that the page needs that waits for it. A version that does not have this never takes over.
	const all = async () => {
		const pages = await worker.clients.matchAll({ includeUncontrolled: true });
		const needed = new Set(pages.flatMap(({ url }) => filesFor(new URL(url))));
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
	asked = Date.now();
	if (origin !== worker.location.origin || (request.method !== 'GET' && request.method !== 'HEAD')) return;
	if (kept.has(pathname)) return event.respondWith(fileAt(pathname));
	// Pictures, models and sounds: not kept here, only asked for again. A player that wants a part of a sound asks by itself.
	if (pathname.startsWith('/assets/') && !request.headers.has('range')) return event.respondWith(ask(pathname));
	// The way out when this worker is broken must not lead through it.
	if (pathname === '/sw.js' || pathname.startsWith('/_test/') || pathname.startsWith('/assets/') || pathname.startsWith('/_app/')) return;
	const answer = page(request);
	event.respondWith(answer);
	event.waitUntil(answer.then(() => restAhead(address), () => {}));
});

async function page(request: Request): Promise<Response> {
	try {
		const answer = await site.fetch(new Request(request.url, { method: request.method, headers: request.headers }), env);
		if (answer.status < 500) return answer;
	} catch {
		// The same as an answer that says so.
	}
	// The page that starts the site. It looks for a newer version, and says so if that does not help either.
	return ask('/');
}
