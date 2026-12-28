import site from 'site-server';
import type { Compact } from '../lib/test-site/compact.ts';
import { openFiles, type FileName } from '../lib/test-site/files.ts';
import { patiently } from './again.ts';
import { OURS } from './ours.ts';
import { env } from './workers.ts';

/** Written into this file by the build, so that code and data are always of the same version. */
declare const __VERSION__: {
	id: string;
	/** Address of each file of the release. Its name has the digest of its content. */
	data: Record<FileName, string>;
	/** The styles and scripts of the pages. */
	files: string[];
};
type Extended = Event & { waitUntil(task: Promise<unknown>): void };
type Fetched = Extended & { request: Request; respondWith(answer: Promise<Response>): void };
/** Only what is used here: the types of a page and of a worker cannot be loaded together. */
const worker = self as unknown as {
	skipWaiting(): Promise<void>;
	clients: { claim(): Promise<void>; matchAll(wanted: { includeUncontrolled: boolean }): Promise<{ postMessage(what: unknown): void }[]> };
	location: Location;
	addEventListener(type: 'install' | 'activate', listener: (event: Extended) => void): void;
	addEventListener(type: 'fetch', listener: (event: Fetched) => void): void;
};

const HERE = OURS + __VERSION__.id;
const kept = new Set([...__VERSION__.files, ...Object.values(__VERSION__.data)]);

/** For the page that starts the site: it says that it is still trying. */
async function dropped(): Promise<void> {
	for (const page of await worker.clients.matchAll({ includeUncontrolled: true })) page.postMessage('dropped');
}
const ask = (address: string) =>
	patiently(
		async () => {
			const found = await fetch(address);
			// To its end: the connection can also be cut in the middle.
			await found.clone().arrayBuffer();
			return found;
		},
		() => void dropped()
	);

/** From the place of this version, else from the network. */
async function fileAt(address: string): Promise<Response> {
	const place = await caches.open(HERE).catch(() => null);
	const known = await place?.match(address);
	if (known) return known;
	const found = await ask(address);
	// Any unknown address gets the page that starts the site, with status 200.
	if (!found.ok || found.headers.get('content-type')?.startsWith('text/html')) throw new Error('not there');
	await place?.put(address, found.clone()).catch(() => {});
	return found;
}

env.SPACE_FILES = openFiles(async (name) => {
	const address = __VERSION__.data[name];
	if (address === undefined) throw new Error(`no file ${name} in this version`);
	return (await (await fileAt(address)).json()) as Compact;
});

worker.addEventListener('install', (event) => {
	// With all that a page needs whatever its language. A version that is not complete never takes over.
	const all = async () => {
		// Each to its end also when one fails: what is stored by then stays, and the next try asks only for the rest.
		const ends = await Promise.allSettled([...__VERSION__.files, __VERSION__.data.records, __VERSION__.data.names].map(fileAt));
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
	const { origin, pathname } = new URL(request.url);
	if (origin !== worker.location.origin || (request.method !== 'GET' && request.method !== 'HEAD')) return;
	if (kept.has(pathname)) return event.respondWith(fileAt(pathname));
	// Pictures, models and sounds: not kept here, only asked for again. A player that wants a part of a sound asks by itself.
	if (pathname.startsWith('/assets/') && !request.headers.has('range')) return event.respondWith(ask(pathname));
	// The way out when this worker is broken must not lead through it.
	if (pathname === '/sw.js' || pathname.startsWith('/_test/') || pathname.startsWith('/assets/') || pathname.startsWith('/_app/')) return;
	event.respondWith(page(request));
});

async function page(request: Request): Promise<Response> {
	try {
		const headers = new Headers(request.headers);
		// The browser adds it only on the way to the network, behind this worker.
		if (!headers.has('accept-language')) headers.set('accept-language', navigator.languages.join(','));
		const answer = await site.fetch(new Request(request.url, { method: request.method, headers }), env);
		if (answer.status < 500) return answer;
	} catch {
		// The same as an answer that says so.
	}
	// The page that starts the site. It looks for a newer version, and says so if that does not help either.
	return ask('/');
}
