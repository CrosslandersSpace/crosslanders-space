/**
 * The public test site in a browser, with invented data: first visit, updates, the way back and what goes wrong.
 * Runs only with TEST_BROWSER, because it builds the site and needs Chrome or Edge.
 */
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TEST_WORDS } from '../../src/lib/test-site/words.ts';
import { buildPaused, buildSite } from '../../tools/test-site/build.ts';
import { serve } from '../../tools/test-site/serve.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { fixture, withPackage } from '../fixtures/package.ts';

const PATIENCE = 120_000;
const MARK = `document.querySelector('.test-mark')`;
const says = `document.querySelector('[data-part=says]').textContent`;
const SCOPE = `navigator.serviceWorker.getRegistration('/')`;
/** Another name for the first item, so that two releases can be told apart. */
const NAMES = { old: 'Invented name of the first release', new: 'Invented name of the second release' };

describe.runIf(process.env.TEST_BROWSER)('the public test site', () => {
	let root: string;
	let folder: string;
	let site: { origin: string; server: Server };
	let browser: Browser;
	let id: string;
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
		await writeFile(at('broken/files/sw.js'), worker.replaceAll(/\/_test\/data\/(texts-[\w-]+)\./g, '/_test/data/$1.gone.'));
		put('old');
		site = await serve(() => join(folder, 'files'));
		browser = await openBrowser();
	}, 300_000);
	beforeEach(() => put('old'));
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
	const becomes = async (tab: Tab, promise: string) => {
		for (let tries = 0; tries < 200; tries++) {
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
		expect(await tab.run<string>(`${MARK}.textContent`)).toContain(TEST_WORDS.en.note);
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

	it('says without scripts that it needs them', { timeout: PATIENCE }, async () => {
		const page = await (await fetch(`${site.origin}/fr/items`)).text();
		expect(/<noscript>(.*?)<\/noscript>/s.exec(page)![1]).toContain(TEST_WORDS.fr.noScript);
		expect(page).toContain(TEST_WORDS.en.mark);
	});
});
