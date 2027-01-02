/**
 * The site as it is built for a store (`npm run build -- --mode store`), in the local Workers runtime and
 * asked over HTTP. Runs only with TEST_SITE, because it needs that build. `TEST_SITE=kept` is for the build
 * that keeps pages (`--mode store-kept`): the same tests, and those of the kept pages. The store is the server in
 * TEST_POSTGRES, or else PGlite behind an imitation of a pooler.
 */
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { connect, createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { entityPath } from '../../src/lib/contracts/links.ts';
import { LIMITS } from '../../src/lib/limits.ts';
import { REFUSED } from '../../src/lib/messages-refused.ts';
import { isLocale } from '../../src/lib/contracts/locales.ts';
import { resolveView, VIEWS } from '../../src/lib/contracts/views.ts';
import type { FoundIndex } from '../../src/lib/contracts/found.ts';
import type { NameIndex } from '../../src/lib/contracts/names.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { done, KEY } from '../fixtures/commands.ts';
import { listen, loginFor, NATIVE, openDatabase, type TestDatabase } from '../fixtures/database.ts';
import { withGuidance } from '../fixtures/guidance.ts';
import { fixture, withPackage, withValues } from '../fixtures/package.ts';
import { openPooler, type Pooler } from '../fixtures/pooler.ts';
import { seasonAt } from '../../src/lib/season.ts';

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
/** The service of the CI job that runs the server, to stop it for real at the end. */
const SERVICE = process.env.TEST_POSTGRES_SERVICE || null;
/** The build has a place for pages, which the local runtime provides. */
const KEPT = process.env.TEST_SITE === 'kept';
/** Readers at once in the test of a store that has no time. */
const WAITING = 20;
const LANGUAGES = ['ja', 'en'] as const;
/** Of every answer that is not a file. */
const POLICY = "default-src 'none'; style-src 'self'; img-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const HEADERS = {
	'content-security-policy': POLICY,
	'x-content-type-options': 'nosniff',
	'x-frame-options': 'DENY',
	'referrer-policy': 'no-referrer',
	'x-robots-tag': 'noindex, nofollow'
};

let callers = 0;
/** Every call is one of another reader, unless it names one: these tests ask for more than one may. */
const fetch = (address: string | URL, { headers, ...init }: RequestInit & { headers?: Record<string, string> } = {}) =>
	globalThis.fetch(address, { ...init, headers: { 'cf-connecting-ip': `10.0.${++callers >> 8}.${callers & 255}`, ...headers } });

/** Every view that is a screen of the game. */
const SCREENS = /^(I0[1-4]V|G(0[1-9]|1[0-5])|A01|C01|dialogue|search)$/;
/** The pages where a reader can note something also have a script of this site, and five may ask for something: for the scene of the front page, for the model and the sounds of an item, for the names, for what is known about all items, and for all results of a search. Where a resident answers, the next step can be any of these. */
function policyOf(path: string): string {
	const inside = path.split('?')[0]!.split('/').slice(2).join('/');
	const view = inside === 'search' ? inside : inside.startsWith('dialogue/') ? 'dialogue' : (resolveView(inside)?.view.id ?? '');
	const home = /^\/[^/?]+\/?(\?|$)/.test(path) && isLocale(path.split('?')[0]!.split('/')[1]);
	if (!home && (!isLocale(path.split('/')[1]) || !SCREENS.test(view))) return POLICY;
	// Models and their colours are unpacked into addresses of the page itself.
	return `${POLICY.replace("img-src 'self' data:", "img-src 'self' data: blob:")}; script-src 'self'; connect-src 'self' blob:`;
}

/** Stands between the site and its store, so that a test can take the store away. */
async function openWay(to: string) {
	const { hostname, port } = new URL(to);
	const sockets = new Set<Socket>();
	let silent = false;
	const server: Server = createServer({ noDelay: true }, (client) => {
		sockets.add(client);
		client.on('error', () => {});
		client.on('close', () => sockets.delete(client));
		if (silent) return;
		const store = connect({ port: Number(port), host: hostname, noDelay: true });
		store.on('error', () => client.destroy());
		store.on('close', () => client.destroy());
		client.on('close', () => store.destroy());
		client.pipe(store).pipe(client);
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const url = new URL(to);
	url.port = String((server.address() as AddressInfo).port);
	const drop = () => sockets.forEach((s) => s.destroy());
	return {
		url: url.href,
		/** Connections are taken, and nobody answers. */
		silence: () => ((silent = true), drop()),
		/** Connections go to the store again. */
		restore: () => ((silent = false), drop()),
		close: async () => {
			const closed = new Promise((resolve) => server.close(resolve));
			drop();
			await closed;
		}
	};
}

async function freePort(): Promise<number> {
	const server = createServer();
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address() as AddressInfo;
	await new Promise((resolve) => server.close(resolve));
	return port;
}

describe.skipIf(!process.env.TEST_SITE)('the built site with a store (needs a build and TEST_SITE)', () => {
	let db: TestDatabase;
	let pooler: Pooler | undefined;
	let stopListening: (() => Promise<unknown>) | undefined;
	let way: Awaited<ReturnType<typeof openWay>>;
	let preview: ChildProcess | undefined;
	let origin: string;
	let log = '';
	let projection: WebProjection;
	let release: string;
	let operator: string;

	beforeAll(async () => {
		// The local runtime would read it, and ask another store.
		if (existsSync(`${ROOT}.dev.vars`)) throw new Error('move .dev.vars away for this test');
		db = await openDatabase();
		const f = fixture();
		withGuidance(f);
		const { schema_version } = f.manifest;
		withValues(f);
		f.manifest.schema_version = schema_version;
		f.datasets['localization/en']![1]!.text = '[TEMP] int_lamp';
		if (!NATIVE) {
			const { url, stop } = await listen(db);
			stopListening = stop;
			pooler = await openPooler(url);
		}
		const importer = pooler?.url ?? (await loginFor(db, 'space_importer'));
		operator = pooler?.url ?? (await loginFor(db, 'space_operator'));
		// The commands themselves, in the order of the README.
		await withPackage(f, async (root) => {
			projection = (await importPackage(root)).projection!;
			await done(null, 'check', root);
			({ release } = (await done<{ loaded: { release: string } }>(importer, 'load', root)).loaded);
			await done(importer, 'compare', release, '--package', root);
		});
		await done(operator, 'approve', release, '--key', KEY);
		await done(operator, 'publish', release, '--channel', 'public', '--generation', '0', '--key', KEY);

		way = await openWay(pooler ? pooler.url : await loginFor(db, 'anon'));
		const port = await freePort();
		origin = `http://127.0.0.1:${port}`;
		preview = spawn(
			process.execPath,
			['node_modules/vite/bin/vite.js', 'preview', '--mode', KEPT ? 'store-kept' : 'store', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
			// A group of its own on Linux: the runtime is a process of the process.
			{ cwd: ROOT, env: { ...process.env, SPACE_DATABASE: way.url, VITEST: undefined }, detached: process.platform !== 'win32' }
		);
		for (const stream of [preview.stdout!, preview.stderr!]) stream.on('data', (data) => (log += data));
		for (let tries = 0; ; tries++) {
			// An address without data: the store is asked for nothing yet.
			const ready = await fetch(`${origin}/nowhere/x`).then((r) => r.status === 404, () => false);
			if (ready) break;
			if (tries === 120 || preview.exitCode !== null) throw new Error(`the site does not start:\n${log}`);
			await sleep(500);
		}
	}, 120_000);

	afterAll(async () => {
		if (preview?.pid && preview.exitCode === null) {
			const gone = new Promise((resolve) => preview!.once('exit', resolve));
			if (process.platform === 'win32') await run('taskkill', ['/F', '/T', '/PID', String(preview.pid)]);
			else process.kill(-preview.pid, 'SIGTERM');
			await gone;
		}
		await way?.close();
		await pooler?.close();
		await stopListening?.();
		// A server that was stopped has nothing to clean up.
		await db?.close().catch((error) => {
			if (!SERVICE) throw error;
		});
	}, 60_000);

	/** Asks for one page and holds what is true for every answer. */
	async function ask(path: string, status: number, language: string) {
		const response = await fetch(origin + path, { redirect: 'manual' });
		const html = await response.text();
		expect(response.status, `${path}\n${log.slice(-2000)}`).toBe(status);
		expect(html, path).toMatch(new RegExp(`<html lang="${language}" data-season="${seasonAt(Date.now())}"( data-fills)?>`));
		expect(Object.fromEntries(response.headers), path).toMatchObject({
			'content-type': expect.stringMatching(/^text\/html/),
			...HEADERS,
			'content-security-policy': policyOf(path)
		});
		expect(response.headers.has('set-cookie'), path).toBe(false);
		// Only a complete page that is no search may be kept, and only by who asks again each time.
		const kept = KEPT && status === 200 && !/[?&]q=/.test(path);
		expect(response.headers.get('cache-control'), path).toBe(kept ? 'no-cache' : 'no-store');
		if (kept) expect(response.headers.get('etag'), path).toMatch(/^(W\/)?"[0-9a-f]{64}"$/);
		else expect(response.headers.has('etag'), path).toBe(false);
		// What the policy forbids would be missing on the page.
		const scripts = html.match(/<script[^>]*>[^<]*<\/script>/g) ?? [];
		const parts = [
			...(/data-waystation=/.test(html) ? ['home', 'start'] : []),
			...(/data-(records|boards)=/.test(html) ? [`words-${language}`, 'records'] : []),
			...(/ data-screen=/.test(html) ? ['card', 'screen'] : []),
			...(/ data-screen="talk"/.test(html) ? ['talk'] : []),
			...(/ data-compare-bar[ =>]/.test(html) ? ['compare'] : []),
			...(/ data-tile-size[ =>]/.test(html) ? ['tile-size'] : []),
			...(/ data-people[ =>]/.test(html) ? ['people'] : []),
			...(/ data-tabs[ =>]/.test(html) ? ['tabs'] : []),
			...(/ data-questions-about[ =>]/.test(html) ? ['questions-about'] : []),
			...(/ data-dialogue[ =>]/.test(html) ? ['dialogue'] : [])
		];
		expect(scripts.map((script) => /\/workers\/([\w-]+)-[\w-]{8}\.js"/.exec(script)?.[1]).sort(), path).toEqual(parts.sort());
		// The size of the tiles is set before the list has come; all others wait for the page.
		for (const script of scripts) expect(script.replace(/ async=""(?= src="[^"]*\/workers\/tile-size-)/, ''), path).toMatch(/^<script type="module" src="[^"]*\/_app\/immutable\/workers\/[\w-]+\.js"><\/script>$/);
		expect(scripts.reduce((rest, script) => rest.replace(script, ''), html), path).not.toMatch(/<script|<style|<iframe|\sstyle="|\son\w+="/);
		// Nothing internal: names of the package, words of the database, addresses, places in the code.
		const all = html + JSON.stringify([...response.headers].filter(([name]) => name !== 'keep-alive'));
		expect(all, path).not.toMatch(/int_|\bInt[A-Z]|unlock_secret|TEMP/);
		expect(all, path).not.toMatch(/postgres|login_|throwaway|space_test|127\.0\.0\.1|localhost|SQLSTATE|ECONN|visible_release|CS001|timeout/i);
		expect(all, path).not.toMatch(/node_modules|\.[jt]s:\d|\bat \S+ \(|\bError:|request_failed/);
		return html;
	}
	const nameOf = (type: string, id: string) =>
		projection.texts.find((t) => t.ref.type === type && t.ref.id === id && t.field === 'name' && t.part === null && t.locale === 'en')?.text;
	const failure = async (path: string, language: (typeof LANGUAGES)[number], outage: 'withdrawn' | 'failed') =>
		expect(await ask(path, 503, language)).toContain(MESSAGES[language].outage[outage]);

	/** An answer for the script has no page around it. */
	const refused = async (path: string) => {
		const response = await fetch(origin + path);
		expect([response.status, response.headers.get('cache-control')]).toEqual([503, 'no-store']);
		expect(await response.json()).toMatchObject({ message: 'no data' });
	};

	/** What the site has written about failed requests. */
	const records = () =>
		log.split('\n').flatMap((line) => {
			const at = line.indexOf('{"event":"request_failed"');
			return at < 0 ? [] : [JSON.parse(line.slice(at)) as { view: string; failure: string; release: string | null; status: number }];
		});
	async function health(status: number, state: string, number: string | null) {
		const response = await fetch(`${origin}/health`);
		expect([response.status, await response.json()]).toEqual([status, { state, release: number }]);
		expect(Object.fromEntries(response.headers)).toMatchObject({ ...HEADERS, 'cache-control': 'no-store' });
	}

	/** Of the site only. The pooler of PGlite has its own list. */
	async function connections(): Promise<{ open: number; inTransaction: number }> {
		if (pooler) return { open: pooler.clients(), inTransaction: pooler.abandoned };
		const { rows } = await db.query<{ open: number; inTransaction: number }>(
			`select count(*)::integer as open,
				(count(*) filter (where state like 'idle in transaction%'))::integer as "inTransaction"
			from pg_stat_activity where datname = current_database() and usename = 'login_anon'`
		);
		return rows[0]!;
	}
	/** The site closes them behind its answer. */
	async function allClosed(): Promise<void> {
		for (let tries = 0; tries < 50 && (await connections()).open > 0; tries++) await sleep(100);
		expect(await connections()).toEqual({ open: 0, inTransaction: 0 });
	}

	it('sends every view, and a record of each type', async () => {
		for (const language of LANGUAGES) {
			for (const view of VIEWS) if (view.entityId !== 'required') await ask(`/${language}/${view.path}`, 200, language);
			const seen = new Set<string>();
			for (const entity of projection.entities) {
				const { type, id } = entity;
				const errand = entity.type === 'quest' && entity.errandGroup !== null;
				const path = entityPath({ type, id }, language, errand);
				const page = `${type} ${errand}`;
				if (!path || seen.has(page) || !nameOf(type, id)) continue;
				seen.add(page);
				const html = await ask(path, 200, language);
				if (language === 'en') expect(html, path).toContain(nameOf(type, id));
			}
			expect([...seen]).toEqual(expect.arrayContaining(['item false', 'quest true', 'character false']));
			await ask(`/${language}`, 200, language);
		}
		await allClosed();
	}, 120_000);

	it('leads from the list of quests to the errand that a quest is, with the same headers', async () => {
		const errand = projection.entities.find((e) => e.type === 'quest' && e.errandGroup !== null)!;
		const response = await fetch(origin + entityPath({ type: 'quest', id: errand.id }, 'ja'), { redirect: 'manual' });
		expect(response.status).toBe(307);
		expect(response.headers.get('location')).toBe(entityPath({ type: 'quest', id: errand.id }, 'ja', true));
		expect(Object.fromEntries(response.headers)).toMatchObject({ ...HEADERS, 'content-security-policy': policyOf(entityPath({ type: 'quest', id: errand.id }, 'ja')!), 'cache-control': 'no-store' });
		await allClosed();
	});

	it('searches', async () => {
		const name = nameOf('item', '11')!;
		for (const language of LANGUAGES)
			for (const path of ['items', 'search']) {
				// A result also carries the way back to this search.
				const link = `href="/${language}/items/11?from=`;
				expect(await ask(`/${language}/${path}?q=${encodeURIComponent(name)}`, 200, language), path).toContain(link);
				expect(await ask(`/${language}/${path}?q=zzzzqq`, 200, language), path).not.toContain(link);
			}
		await allClosed();
	}, 60_000);

	it('sends all names for the records of a reader, the same to everybody, and nothing without data', async () => {
		for (const language of LANGUAGES) {
			const response = await fetch(`${origin}/${language}/names`);
			expect(response.status).toBe(200);
			expect(Object.fromEntries(response.headers)).toMatchObject({ ...HEADERS, 'cache-control': 'no-store' });
			const { names, withheld } = (await response.json()) as NameIndex;
			const items = projection.entities.filter((e) => e.type === 'item').map((e) => e.id);
			expect([...names.item.map(([id]) => id), ...withheld.item].sort()).toEqual(items.sort());
			if (language === 'en') expect(names.item.find(([id]) => id === '11')).toEqual(['11', expect.any(Array), nameOf('item', '11')]);
			expect(JSON.stringify(names)).not.toMatch(/int_|TEMP/);
		}
		expect((await fetch(`${origin}/xx/names`)).status).toBe(404);
		await allClosed();
	});

	it('sends what the boards of a reader need about all items, the same to everybody', async () => {
		for (const language of LANGUAGES) {
			const response = await fetch(`${origin}/${language}/pieces`);
			expect(response.status).toBe(200);
			expect(Object.fromEntries(response.headers)).toMatchObject({ ...HEADERS, 'cache-control': 'no-store' });
			const pieces = await response.text();
			expect(Object.keys(JSON.parse(pieces)).length).toBeGreaterThan(0);
			expect(pieces).not.toMatch(/int_|TEMP/);
		}
		expect((await fetch(`${origin}/xx/pieces`)).status).toBe(404);
		await allClosed();
	});

	it('sends all results of a search at once, and nothing without data', async () => {
		const name = nameOf('item', '11')!;
		for (const query of ['', `?q=${encodeURIComponent(name.toUpperCase())}`]) {
			const response = await fetch(`${origin}/en/found${query}`);
			expect(response.status).toBe(200);
			expect(Object.fromEntries(response.headers)).toMatchObject({ ...HEADERS, 'cache-control': 'no-store' });
			const { items } = (await response.json()) as FoundIndex;
			const html = await ask(`/en/items${query}`, 200, 'en');
			expect(items.find((i) => i.id === '11')?.name).toEqual({ text: name });
			expect(html).toContain(MESSAGES.en.search.count(items.length));
			expect(JSON.stringify(items)).not.toMatch(/int_|TEMP/);
		}
		expect((await fetch(`${origin}/xx/found`)).status).toBe(404);
		await allClosed();
	});

	it('never lets an answer for the script be kept, whatever stands in its address', async () => {
		for (const path of ['found', 'found?q=a', 'found?q=a&unknown=1', 'found?page=3&release=1', 'names', 'names?unknown=1', 'pieces', 'pieces?unknown=1'])
			for (const headers of [{}, { 'if-none-match': '*' }] as Record<string, string>[]) {
				const response = await fetch(`${origin}/en/${path}`, { headers });
				expect([response.status, response.headers.get('cache-control'), response.headers.has('etag')], path).toEqual([200, 'no-store', false]);
				await response.arrayBuffer();
			}
		await allClosed();
	});

	it('has a limit for each caller, which is over after its time', async () => {
		const [anna, ben] = ['192.0.2.1', '192.0.2.2'];
		const by = (caller: string, path: string) => fetch(origin + path, { headers: { 'cf-connecting-ip': caller } });
		const { period } = LIMITS.lists;
		// The local runtime counts by the clock. So all of this is in one window.
		const next = () => sleep(period * 1000 - (Date.now() % (period * 1000)) + 200);
		await next();
		const all = await Promise.all(Array.from({ length: LIMITS.lists.limit + 3 }, (_, i) => by(anna, ['/en/names', '/en/found?q=a', '/en/pieces'][i % 3]!)));
		expect(all.map((r) => r.status).sort()).toEqual([...Array(LIMITS.lists.limit).fill(200), 429, 429, 429]);
		for (const response of all.filter((r) => r.status === 429)) {
			expect(Object.fromEntries(response.headers)).toMatchObject({ ...HEADERS, 'cache-control': 'no-store', 'retry-after': String(period) });
			expect(response.headers.has('etag')).toBe(false);
			expect(await response.json()).toEqual({ message: 'too many requests' });
		}
		// Neither another reader nor another page of the same one is held up.
		for (const path of ['/en/names', '/en/found?q=a', '/en/pieces']) expect((await by(ben, path)).status, path).toBe(200);
		for (const path of ['/en/items/11', '/en/items/collection', '/en/search?q=a']) expect((await by(anna, path)).status, path).toBe(200);
		await next();
		expect((await by(anna, '/en/names')).status).toBe(200);

		const searches = await Promise.all(Array.from({ length: LIMITS.searches.limit + 1 }, () => by(ben, '/de/search?q=a')));
		expect(searches.map((r) => r.status).sort()).toEqual([...Array(LIMITS.searches.limit).fill(200), 429]);
		const page = searches.find((r) => r.status === 429)!;
		expect(Object.fromEntries(page.headers)).toMatchObject({ ...HEADERS, 'content-security-policy': policyOf('/de/search?q=a'), 'cache-control': 'no-store', 'retry-after': String(LIMITS.searches.period), 'content-type': expect.stringMatching(/^text\/html/) });
		const html = await page.text();
		expect(html).toContain(REFUSED.de.text(LIMITS.searches.period));
		expect(html).toContain(`<html lang="de" data-season="${seasonAt(Date.now())}">`);
		await next();
		expect((await by(ben, '/de/search?q=a')).status).toBe(200);
		// It is no failure, and nothing says who it was.
		expect(records()).toEqual([]);
		for (const caller of [anna, ben]) expect(log).not.toContain(caller);
		await allClosed();
	}, 60_000);

	it('says that an address leads to nothing', async () => {
		for (const language of LANGUAGES)
			for (const path of ['items/999999', 'guide/quests/999999', 'nowhere', 'items?page=0', 'items?page=999', 'guide/quests?page=999', 'search?q=a&page=x'])
				expect(await ask(`/${language}/${path}`, 404, language), path).toContain(MESSAGES[language].notFound);
		// Without a language the page is in English.
		for (const path of ['/xx/items', '/xx', '/nowhere/items/11']) expect(await ask(path, 404, 'en'), path).toContain(MESSAGES.en.notFound);
		await allClosed();
	}, 60_000);

	it('sends its style sheet with the right type', async () => {
		const [, sheet] = /<link href="([^"]+\.css)"/.exec(await ask('/en', 200, 'en'))!;
		const response = await fetch(new URL(sheet!, `${origin}/en`));
		expect(response.status).toBe(200);
		expect(Object.fromEntries(response.headers)).toMatchObject({
			'content-type': expect.stringMatching(/^text\/css/),
			'x-content-type-options': 'nosniff'
		});
	});

	it.runIf(KEPT)('sends a kept page without making it again, and tells a browser that it is still good', async () => {
		const path = '/en/items/11';
		const before = await ask(path, 200, 'en');
		const tag = (await fetch(origin + path)).headers.get('etag')!;
		// It is written behind the answer. The reads of the site and the change below share one connection of PGlite,
		// so the change waits until the site has closed its own.
		await sleep(500);
		await allClosed();
		// No role of the store could do this. A page that is made again would show it.
		const rename = (from: string, to: string) =>
			db.query(`update game.localized_text set text = $2 where text = $1 and entity_type = 'item' and entity_id = '11'`, [from, to]);
		const name = nameOf('item', '11')!;
		await rename(name, 'Changed behind the site');
		try {
			expect(await ask(path, 200, 'en')).toBe(before);
			// A search is made each time.
			expect(await ask(`${path}?q=x`, 200, 'en')).toContain('Changed behind the site');
			const again = await fetch(origin + path, { headers: { 'if-none-match': tag } });
			expect([again.status, await again.text(), again.headers.get('etag')]).toEqual([304, '', tag]);
			expect(Object.fromEntries(again.headers)).toMatchObject({ ...HEADERS, 'content-security-policy': policyOf(path), 'cache-control': 'no-cache' });
		} finally {
			await allClosed();
			await rename('Changed behind the site', name);
		}
		await allClosed();
	});

	it('says that it is well, and has written nothing about failures so far', async () => {
		await health(200, 'fine', release);
		expect(records()).toEqual([]);
	});

	it('leaves no connection open after 50 requests, 10 at a time', async () => {
		const paths = ['/en/items', '/ja/guide/quests', '/en/items/11', '/ja/search?q=a', '/en/items/999999'];
		let most = 0;
		for (let round = 0; round < 5; round++) {
			let asking = true;
			const answers = Promise.all(
				Array.from({ length: 10 }, (_, i) => paths[i % paths.length]!).map((path) =>
					ask(path, path.endsWith('999999') ? 404 : 200, path.slice(1, 3))
				)
			).finally(() => (asking = false));
			answers.catch(() => {});
			while (asking) {
				most = Math.max(most, (await connections()).open);
				await sleep(10);
			}
			await answers;
		}
		// Else the count would prove nothing.
		expect(most).toBeGreaterThan(0);
		await allClosed();
	}, 120_000);

	it('says that the store does not answer, within its time limit, and is there again afterwards', async () => {
		way.silence();
		for (const language of LANGUAGES) {
			const start = performance.now();
			await failure(`/${language}/items/11`, language, 'failed');
			// connect.ts gives a connection 5 seconds.
			expect(performance.now() - start).toBeLessThan(9_000);
		}
		await health(503, 'store_not_reachable', null);
		way.restore();
		await ask('/en/items/11', 200, 'en');
		await health(200, 'fine', release);
		expect(records()).toMatchObject([
			{ view: 'I02V', failure: 'store_timeout', status: 503, release: null },
			{ view: 'I02V', failure: 'store_timeout', status: 503, release: null },
			{ view: 'health', failure: 'store_timeout', status: 503, release: null }
		]);
		await allClosed();
	}, 60_000);

	it('does not show a record that is withdrawn, and shows it again', async () => {
		const own = nameOf('item', '11')!;
		const reason = 'words for the operator';
		await done(operator, 'withdraw-record', 'item/11', '--reason', reason, '--key', 'item/11');
		for (const language of LANGUAGES) {
			// `ask` says that nobody may keep a page with this status.
			const page = await ask(`/${language}/items/11`, 404, language);
			expect(page).toContain(MESSAGES[language].notShown.page);
			for (const word of [own, reason]) expect(page).not.toContain(word);
			for (const path of ['items', 'guide/economy', 'guide/crafting', `search?q=${encodeURIComponent(own)}`])
				expect(await ask(`/${language}/${path}`, 200, language), path).not.toContain('/items/11"');
			for (const path of ['names', 'found', 'pieces']) {
				const response = await fetch(`${origin}/${language}/${path}`);
				expect([response.status, response.headers.get('cache-control'), response.headers.get('etag')], path).toEqual([200, 'no-store', null]);
				const text = await response.text();
				for (const word of [own, reason, '"11"']) expect(text, path).not.toContain(word);
			}
		}
		await done(operator, 'restore-record', '1', '--reason', reason, '--key', 'item/11');
		expect(await ask('/en/items/11', 200, 'en')).toContain(own);
		await allClosed();
	}, 60_000);

	it.runIf(KEPT)('gives no kept page with a record that was withdrawn since, not even to a browser that has it', async () => {
		const own = nameOf('item', '11')!;
		const get = async (path: string, tag?: string) => {
			const response = await fetch(origin + path, { headers: tag ? { 'if-none-match': tag } : {} });
			return { status: response.status, tag: response.headers.get('etag'), cache: response.headers.get('cache-control'), text: await response.text() };
		};
		const [page, list] = [await get('/en/items/11'), await get('/en/items')];
		for (const [path, { tag, text }] of [['/en/items/11', page], ['/en/items', list]] as const) {
			expect(text, path).toContain(own);
			expect((await get(path, tag!)).status, path).toBe(304);
		}
		await done(operator, 'withdraw-record', 'item/11', '--reason', 'test', '--key', 'item/11');
		const { withdrawals } = await done(operator, 'withdrawn') as unknown as { withdrawals: { withdrawal: string }[] };
		const [gone, shorter] = [await get('/en/items/11', page.tag!), await get('/en/items', list.tag!)];
		expect(gone).toMatchObject({ status: 404, tag: null, cache: 'no-store' });
		expect(gone.text).toContain(MESSAGES.en.notShown.page);
		expect(shorter).toMatchObject({ status: 200, cache: 'no-cache' });
		expect(shorter.tag).not.toBe(list.tag);
		for (const { text } of [gone, shorter]) expect(text).not.toContain(own);
		await done(operator, 'restore-record', withdrawals[0]!.withdrawal, '--reason', 'test', '--key', 'item/11');
		expect((await get('/en/items/11', page.tag!)).text).toBe(page.text);
		expect((await get('/en/items', list.tag!)).text).toBe(list.text);
		await allClosed();
	}, 60_000);

	it('shows nothing of a release that was withdrawn', async () => {
		await done(operator, 'withdraw', release, '--reason', 'test', '--key', KEY);
		for (const language of LANGUAGES)
			for (const path of ['items', 'items/11', 'guide/quests', 'search?q=a']) await failure(`/${language}/${path}`, language, 'withdrawn');
		await refused('/en/found?q=a');
		await health(503, 'no_published_release', null);
		expect(records().slice(3).map((r) => r.failure)).toEqual(Array(10).fill('withdrawn'));
		await allClosed();
	}, 60_000);

	it.skipIf(NATIVE)('says in time that the store has no connection left, to everybody who asks at once', async () => {
		const other = new pg.Client({ connectionString: pooler!.url });
		await other.connect();
		// The pooler has one, and takes every reader without telling that they have to wait.
		await other.query('begin');
		const start = performance.now();
		await Promise.all(Array.from({ length: WAITING }, (_, i) => (i % 3 === 2 ? refused('/en/found') : failure(['/en/items/11', '/en/search?q=a'][i % 3]!, 'en', 'failed'))));
		expect(performance.now() - start).toBeLessThan(9_000);
		expect(records().slice(-WAITING).map((r) => r.failure)).toEqual(Array(WAITING).fill('store_timeout'));
		await other.query('rollback');
		await other.end();
		await allClosed();
	}, 60_000);

	it('says that the store is gone when its server is stopped', async () => {
		if (SERVICE) await run('docker', ['stop', '--time', '5', SERVICE]);
		else await way.close();
		for (const language of LANGUAGES) {
			const start = performance.now();
			await failure(`/${language}/items/11`, language, 'failed');
			expect(performance.now() - start).toBeLessThan(9_000);
		}
		const last = records().at(-1)!;
		expect(last).toMatchObject({ view: 'I02V', status: 503 });
		expect(['store_unreachable', 'store_timeout', 'store_failed']).toContain(last.failure);
		// One record for each request that failed, and nothing in the log that readers or the store brought.
		expect(records()).toHaveLength(15 + (NATIVE ? 0 : WAITING));
		const { port, username } = new URL(way.url);
		for (const word of [`:${port}`, username, 'throwaway', '/items/11', '?q=', 'zzzzqq'].filter(Boolean))
			// The local runtime writes the address of each request itself. A deployed site does not.
			for (const line of log.split('\n').filter((l) => !/^\S*GET /.test(l))) expect(line).not.toContain(word);
	}, 60_000);
});
