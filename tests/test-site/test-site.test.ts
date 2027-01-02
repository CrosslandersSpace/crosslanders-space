/**
 * The public test site in a browser, with invented data: first visit, updates, the way back and what goes wrong.
 * Runs only with TEST_BROWSER, because it builds the site and needs Chrome or Edge.
 */
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TEST_WORDS } from '../../src/lib/test-site/words.ts';
import { checkSite } from '../../tools/test-site/check.ts';
import { INTERFACE, PLAZA } from '../../src/lib/languages/index.ts';
import { buildPaused, buildSite } from '../../tools/test-site/build.ts';
import { serve } from '../../tools/test-site/serve.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { fixture, withPackage } from '../fixtures/package.ts';

const PATIENCE = 120_000;
const MARK = `document.querySelector('.test-mark')`;
const says = `document.querySelector('[data-part=says]')?.textContent`;
const SCOPE = `navigator.serviceWorker.getRegistration('/')`;
/** Another name for the first item, so that two releases can be told apart. */
const NAMES = { old: 'Invented name of the first release', new: 'Invented name of the second release' };

describe.runIf(process.env.TEST_BROWSER)('the public test site', () => {
	let root: string;
	let folder: string;
	let site: { origin: string; server: Server };
	let browser: Browser;
	let id: string;
	let cut: (path?: string) => boolean;
	const at = (name: string) => join(root, name);
	const put = (name: string) => void (folder = at(name));

	beforeAll(async () => {
		root = await mkdtemp(join(tmpdir(), 'space-test-site-'));
		for (const [i, name] of (['old', 'new'] as const).entries()) {
			const f = fixture();
			const texts = f.datasets['localization/en'] as { dataset: string; id: number; field: string; text: string }[];
			const text = texts.find((t) => t.dataset === 'items' && t.field === 'name')!;
			id = String(text.id);
			text.text = NAMES[name];
			// Also something that is in the file of each language.
			texts.find((t) => t.field === 'hint')!.text = `Bring a lamp of the ${name} release`;
			await withPackage(f, (directory) => buildSite({ directory, out: at(name), built: i > 0 }));
		}
		await buildPaused(at('paused'));
		// A worker that is there and answers nothing as it should.
		await cp(at('new'), at('broken'), { recursive: true });
		const worker = await readFile(at('broken/files/sw.js'), 'utf8');
		await writeFile(at('broken/files/sw.js'), worker.replaceAll(/\/_test\/data\/((?:texts|seen)-[\w-]+)\./g, '/_test/data/$1.gone.'));
		put('old');
		cut = () => false;
		site = await serve(() => join(folder, 'files'), 0, (path) => cut(path));
		browser = await openBrowser();
	}, 300_000);
	beforeEach(() => {
		put('old');
		cut = () => false;
	});
	afterAll(async () => {
		await browser?.close();
		site?.server.closeAllConnections();
		site?.server.close();
		if (root) await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
	}, 60_000);

	const visit = async (path: string, tab?: Tab) => {
		tab ??= await browser.tab({ apart: true });
		await tab.open(site.origin + path);
		return tab;
	};
	const heading = `document.querySelector('h1')?.textContent.trim()`;
	/** The same as `until` for something that is a promise. */
	const becomes = async (tab: Tab, promise: string, most = 200) => {
		for (let tries = 0; tries < most; tries++) {
			if (await tab.run<boolean>(promise)) return;
			await sleep(100);
		}
		throw new Error(`never came true: ${promise}`);
	};
	const caches = (tab: Tab) => tab.run<string[]>('caches.keys()');

	it('shows a link into the site on the first visit, with the mark, and the next pages without the network', { timeout: PATIENCE }, async () => {
		const tab = await visit(`/en/items/${id}`);
		await tab.until(MARK);
		expect(await tab.run(heading)).toBe(NAMES.old);
		expect(await tab.run<string>(`${MARK}.textContent`)).toContain(TEST_WORDS.en.brief);
		expect(await tab.run<string>(`document.querySelector('footer').textContent`)).toContain(TEST_WORDS.en.note);
		expect(await tab.run('document.body.textContent')).not.toContain('Internal development');
		site.server.closeAllConnections();
		put('nowhere');
		for (const path of ['/en/items', `/en/items/${id}`]) {
			await visit(path, tab);
			expect(await tab.run<string>(`${MARK}.textContent`)).toContain(TEST_WORDS.en.mark);
		}
		expect(tab.complaints.filter((c) => !/Failed to load|update/.test(c))).toEqual([]);
		await tab.close();
	});

	it.each([
		['ko-KR,ko', 'ko'],
		['zh-TW,zh', 'zh-Hant'],
		['sv-SE,sv', 'en']
	])('opens in the language of a browser for %s, on the first visit and on the next: %s', { timeout: PATIENCE }, async (languages, locale) => {
		const other = await openBrowser({ languages });
		try {
			const tab = await other.tab();
			for (let visits = 0; visits < 2; visits++) {
				await visit('/', tab);
				await tab.until(MARK);
				expect(await tab.run('[location.pathname, document.documentElement.lang]')).toEqual([`/${locale}`, locale]);
			}
			expect(tab.complaints.filter((c) => !/Failed to load|update/.test(c))).toEqual([]);
		} finally {
			await other.close();
		}
	});

	it('knows the room for its mark before the page is read in, so that nothing below it moves', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/items');
		await tab.until(MARK);
		// `:has` would hold only when all of the page is there: the first element says it.
		const answer = await tab.run<string>(`fetch(location.href).then((r) => r.text()).then((html) => /<html[^>]*>/.exec(html)[0])`);
		expect(answer).toContain(' data-marked');
		expect(await tab.run(`parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--above')) > 0`)).toBe(true);
		await tab.close();
	});

	it.each([390, 360])('says for every language how high its mark is on a phone, %i wide', { timeout: PATIENCE }, async (width) => {
		const tab = await visit('/en');
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 1, mobile: true });
		const wrong: unknown[] = [];
		for (const locale of Object.keys(TEST_WORDS)) {
			await visit(`/${locale}/rights`, tab);
			await tab.until(MARK);
			// What the script measures is put away: this is about what the style sheet says.
			const [said, is] = await tab.run<[number, number]>(`((root) => { root.style.removeProperty('--above'); const probe = document.createElement('div'); probe.style.height = 'var(--above)'; document.body.append(probe); return [probe.offsetHeight, document.querySelector('.test-mark').offsetHeight]; })(document.documentElement)`);
			if (said !== is) wrong.push([locale, said, is]);
		}
		expect(wrong).toEqual([]);
		await tab.close();
	});

	it('takes a new version with its own data, throws the old one away, and goes back the same way', { timeout: PATIENCE }, async () => {
		const tab = await visit(`/en/items/${id}`);
		await tab.until(MARK);
		// What the reader has noted is in another place.
		await tab.run(`new Promise((done) => { localStorage.setItem('own', 'x'); const o = indexedDB.open('own', 1); o.onupgradeneeded = () => o.result.createObjectStore('s').put('mine', 1); o.onsuccess = () => (o.result.close(), done()); })`);
		const [first] = await caches(tab);
		for (const name of ['new', 'old'] as const) {
			put(name);
			await visit(`/en/items/${id}`, tab);
			// The browser looks for a new version with each visit, in the background.
			// Visits that follow one another closely put it off.
			await becomes(tab, `caches.keys().then((all) => all.length === 1 && all[0] ${name === 'new' ? '!==' : '==='} '${first}')`);
			await visit(`/en/items/${id}`, tab);
			expect(await tab.run(heading)).toBe(NAMES[name]);
			expect(await caches(tab)).toHaveLength(1);
		}
		expect(await caches(tab)).toEqual([first]);
		expect(await tab.run(`new Promise((done) => { const o = indexedDB.open('own', 1); o.onsuccess = () => { const g = o.result.transaction('s').objectStore('s').get(1); g.onsuccess = () => done(g.result + localStorage.getItem('own')); }; })`)).toBe('minex');
		await tab.close();
	});

	it('gets a language that is new to a browser with an old version from the new one', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/items');
		await tab.until(MARK);
		put('new');
		// The files of the old version are gone, and it never had this language.
		await visit(`/ko/items/${id}`, tab);
		await tab.until(MARK);
		expect(await tab.run('document.documentElement.lang')).toBe('ko');
		expect(await tab.run(heading)).toContain(NAMES.new);
		await tab.close();
	});

	it('has the words of a language in a file of its own, and brings them only to who reads it', { timeout: PATIENCE }, async () => {
		const worker = await readFile(at('old/files/sw.js'), 'utf8');
		const [ours, places] = [INTERFACE.de!.waystation!.menu!, PLAZA.de!.places!.items!.title!];
		for (const words of [ours, 'Sample Lantern']) expect(worker).not.toContain(words);
		const asked: string[] = [];
		cut = (path) => (path && asked.push(path), false);
		const tab = await visit('/en/items');
		await tab.until(MARK);
		expect(asked.filter((p) => p.includes('/words-de'))).toEqual([]);
		await visit('/de', tab);
		await tab.until(MARK);
		const text = await tab.run<string>(`document.body.textContent`);
		expect(text).toContain(ours);
		expect(text).toContain(places);
		expect(asked.filter((p) => /data\/words-/.test(p)).map((p) => p.split('/').at(-1)!.split('.')[0])).toEqual(['words-de']);
		await tab.close();
	});

	it('ends with a sentence and a button when its worker is broken, and works again after the next version', { timeout: PATIENCE }, async () => {
		put('broken');
		const tab = await visit('/en/items');
		await tab.until(`${says} === ${JSON.stringify(TEST_WORDS.en.broken)}`);
		expect(await tab.run(`document.querySelector('[data-part=way-out]').hidden`)).toBe(false);
		put('new');
		await tab.run(`document.querySelector('[data-part=again]').click()`);
		await tab.until(MARK);
		await tab.close();
	});

	it('can be paused: the worker goes away with its files', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/items');
		await tab.until(MARK);
		put('paused');
		await visit('/en/items', tab);
		await becomes(tab, `${SCOPE}.then((r) => !r)`);
		await visit('/en/items', tab);
		await tab.until(`document.querySelector('[data-part=says]')?.textContent === ${JSON.stringify(TEST_WORDS.en.paused)}`);
		await becomes(tab, 'caches.keys().then((all) => all.length === 0)');
		await tab.close();
	});

	it('says in the language of the address why it does not start without service workers', { timeout: PATIENCE }, async () => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: 'delete Navigator.prototype.serviceWorker;' });
		await visit('/ja/items', tab);
		await tab.until(`${says} === ${JSON.stringify(TEST_WORDS.ja.unsupported)}`);
		await tab.close();
		const refusing = await browser.tab({ apart: true });
		await refusing.send('Page.addScriptToEvaluateOnNewDocument', { source: `ServiceWorkerContainer.prototype.register = () => Promise.reject(new DOMException('no', 'SecurityError'));` });
		await visit('/de/items', refusing);
		await refusing.until(`${says} === ${JSON.stringify(TEST_WORDS.de.unsupported)}`);
		await refusing.close();
	});

	it('says the same when the browser fails to register it although the script comes', { timeout: PATIENCE }, async () => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `ServiceWorkerContainer.prototype.register = () => Promise.reject(new TypeError('no'));` });
		await visit('/ja/items', tab);
		await tab.until(`${says} === ${JSON.stringify(TEST_WORDS.ja.unsupported)}`);
		expect(await tab.run(`document.querySelector('[data-part=way-out]').hidden`)).toBe(true);
		await tab.close();
	});

	it('starts where every second connection is cut', { timeout: PATIENCE }, async () => {
		let connections = 0;
		let cuts = 0;
		site.server.closeAllConnections();
		cut = (path) => path === undefined && connections++ % 2 === 1 && ++cuts > 0;
		const tab = await visit(`/en/items/${id}`);
		for (let tries = 0; tries < 10 && (await tab.run('location.protocol')) === 'chrome-error:'; tries++) await visit(`/en/items/${id}`, tab);
		await becomes(tab, `Boolean(${MARK})`, 500);
		expect(await tab.run(heading)).toBe(NAMES.old);
		expect(cuts).toBeGreaterThan(0);
		await tab.close();
	});

	it('is looked at with a count of what was dropped, which is nothing wrong', { timeout: 2 * PATIENCE }, async () => {
		expect(await checkSite(site.origin, undefined, folder)).toEqual({ wrong: [], dropped: 0 });
		let requests = 0;
		cut = (path) => path !== undefined && requests++ % 5 === 2;
		const { wrong, dropped } = await checkSite(site.origin, undefined, folder);
		expect(wrong).toEqual([]);
		expect(dropped).toBeGreaterThan(0);
	});

	it('counts a worker whose script did not come several times in a row as dropped', { timeout: 2 * PATIENCE }, async () => {
		// Counted from the first page on: workers of the tests before may still ask for a newer script of their own.
		let opened = false;
		// The browser itself asks again without a word for every connection that it had open already, which are six at the most,
		// and it asks for the script of a worker twice: so up to fourteen cuts can stay unseen.
		let cuts = 0;
		cut = (path) => {
			opened ||= path?.startsWith('/ja/') ?? false;
			return opened && path === '/sw.js' && cuts < 16 && ++cuts > 0;
		};
		const { wrong, dropped } = await checkSite(site.origin, undefined, folder);
		expect(wrong).toEqual([]);
		expect(dropped).toBeGreaterThan(0);
	});

	it('says that it keeps trying, and goes on with what it has at the next visit and with the button', { timeout: 2 * PATIENCE }, async () => {
		const ours = (path?: string) => path !== undefined && /^\/_(app|test\/data)\//.test(path);
		const stored = `caches.keys().then(async (all) => (await Promise.all(all.map(async (name) => (await (await caches.open(name)).keys()).map((r) => new URL(r.url).pathname)))).flat())`;
		let left = 2;
		let asked: string[] = [];
		cut = (path) => {
			if (!ours(path)) return false;
			asked.push(path!);
			return left-- <= 0;
		};
		const tab = await visit('/en/items');
		await tab.until(`${says} === ${JSON.stringify(TEST_WORDS.en.trying)}`);
		await becomes(tab, `${says} === ${JSON.stringify(TEST_WORDS.en.broken)}`, 500);
		const first = await tab.run<string[]>(stored);
		expect(first).toHaveLength(2);

		[left, asked] = [1, []];
		await visit('/en/items', tab);
		await tab.until(`${says} === ${JSON.stringify(TEST_WORDS.en.trying)}`);
		await becomes(tab, `${says} === ${JSON.stringify(TEST_WORDS.en.broken)}`, 500);
		const second = await tab.run<string[]>(stored);
		expect(second).toHaveLength(3);
		expect(asked.filter((path) => first.includes(path))).toEqual([]);

		[left, asked] = [Infinity, []];
		await tab.run(`document.querySelector('[data-part=again]').click()`);
		await tab.until(MARK);
		expect(asked.length).toBeGreaterThan(0);
		expect(asked.filter((path) => second.includes(path))).toEqual([]);
		await tab.close();
	});

	it('asks again for a picture or a model, and keeps none of them', { timeout: PATIENCE }, async () => {
		const path = `/assets/ab/${'ab'.repeat(32)}.png`;
		await mkdir(at('old/files/assets/ab'), { recursive: true });
		await writeFile(at(`old/files${path}`), 'a picture');
		const tab = await visit('/en/items');
		await tab.until(MARK);
		let asked = 0;
		cut = (wanted) => wanted === path && ++asked < 3;
		expect(await tab.run(`fetch('${path}').then((r) => r.text())`)).toBe('a picture');
		expect(asked).toBe(3);
		expect(await tab.run(`caches.match('${path}').then(Boolean)`)).toBe(false);
		await tab.close();
	});

	it('asks only once for a file that is not there', { timeout: PATIENCE }, async () => {
		put('broken');
		const asked: string[] = [];
		cut = (path) => {
			if (path) asked.push(path);
			return false;
		};
		const tab = await visit('/en/items');
		await tab.until(`${says} === ${JSON.stringify(TEST_WORDS.en.broken)}`);
		// Once for each time that the page was loaded again.
		expect(asked.filter((path) => path.includes('.gone.')).length).toBeLessThanOrEqual(4);
		await tab.close();
	});

	it('says without scripts that it needs them', { timeout: PATIENCE }, async () => {
		const page = await (await fetch(`${site.origin}/fr/items`)).text();
		expect(/<noscript>(.*?)<\/noscript>/s.exec(page)![1]).toContain(TEST_WORDS.fr.noScript);
		expect(page).toContain(TEST_WORDS.en.mark);
	});
});
