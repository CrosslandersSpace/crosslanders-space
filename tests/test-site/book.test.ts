/**
 * The book of items in a browser, with invented things and a real mouse.
 * Runs only with TEST_BROWSER, because it builds the site and needs Chrome or Edge.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bookWords } from '../../src/lib/book/words.ts';
import { BOOK_KINDS, type BookSource } from '../../src/lib/contracts/book.ts';
import { buildSite } from '../../tools/test-site/build.ts';
import { serve } from '../../tools/test-site/serve.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { fixture, withPackage } from '../fixtures/package.ts';

const PATIENCE = 60_000;
const { words: w } = bookWords('en');
const WIDE = { width: 1536, height: 730 };
const PHONE = { width: 390, height: 760 };
/** The pebble is used on both places, the lamp only at home, and the vases are one thing in two colours. */
const BOOK: BookSource = {
	items: [
		{ id: '11', kind: 'decor', in: [['seats']], where: ['home', 'waystation'] },
		{ id: '12', kind: 'decor', in: [['lights'], ['small', 'kitchen']], where: ['home'], does: ['light'] },
		{ id: '9021', kind: 'decor', in: [['small', 'figures']], where: ['home'], of: '9021' },
		{ id: '9022', kind: 'decor', in: [['small', 'figures']], where: ['home'], of: '9021' },
		{ id: '9023', kind: 'fashion' }
	],
	faces: { seats: '11' },
	tiles: { decor: [{ file: 'one.webp', high: 50, left: 10, low: 0 }] }
};

describe.runIf(process.env.TEST_BROWSER)('the book of items', () => {
	let root: string;
	let site: { origin: string; server: Server };
	let browser: Browser;
	beforeAll(async () => {
		root = await mkdtemp(join(tmpdir(), 'space-book-'));
		await mkdir(join(root, 'book'));
		await writeFile(join(root, 'book/book.json'), JSON.stringify(BOOK));
		await writeFile(join(root, 'book/one.webp'), Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64'));
		const f = fixture();
		const [pebble] = f.datasets.items as Record<string, unknown>[];
		for (const [id, name] of [[9021, 'Vase (Red)'], [9022, 'Vase (Blue)'], [9023, 'Hat']] as const) {
			(f.datasets.items as unknown[]).push({ ...pebble, id, config_names: [`int_${id}`] });
			for (const locale of ['en', 'ja']) (f.datasets[`localization/${locale}`] as unknown[]).push({ dataset: 'items', id, field: 'name', key: `IntKey_9${id}`, text: name });
		}
		await withPackage(f, (directory) => buildSite({ directory, book: join(root, 'book'), out: join(root, 'site') }));
		site = await serve(() => join(root, 'site/files'), 0, () => false);
		browser = await openBrowser();
	}, 300_000);
	afterAll(async () => {
		await browser?.close();
		site?.server.closeAllConnections();
		site?.server.close();
		if (root) await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
	}, PATIENCE);

	const visit = async (path: string, size = WIDE) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: false });
		await tab.open(site.origin + path);
		await tab.until(`document.querySelector('[data-test-mark], .test-mark')`);
		return tab;
	};
	/** Where the first one that is seen lies. It fails if something else lies on it. */
	const press = async (tab: Tab, selector: string) => {
		const find = `[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.checkVisibility())`;
		await tab.until(find);
		const { x, y, free } = await tab.run<{ x: number; y: number; free: boolean }>(`(() => {
			const e = ${find};
			e.scrollIntoView({ block: 'nearest' });
			const { left, top, width, height } = e.getBoundingClientRect();
			const [x, y] = [left + width / 2, top + height / 2];
			const there = document.elementFromPoint(x, y);
			return { x, y, free: e === there || e.contains(there) };
		})()`);
		expect(free, `${selector} can be hit`).toBe(true);
		for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
	};
	const card = (id: string) => `[data-part=list] [data-id="${id}"]`;
	const shown = (tab: Tab) => tab.run<string[]>(`[...new Set([...document.querySelectorAll('[data-part=list] [data-id]')].map((e) => e.dataset.id))].sort()`);
	const count = (tab: Tab, words: string) => tab.until(`document.querySelector('[data-part=count]').textContent === ${JSON.stringify(words)}`);

	it('opens with thirteen kinds, instead of the old list, and says how much one has', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/items');
		expect(await tab.run('location.pathname')).toBe('/en/book');
		expect(await tab.run(`[...document.querySelectorAll('main a')].map((a) => a.getAttribute('href').split('/').at(-1))`)).toEqual([...BOOK_KINDS]);
		await tab.until(`document.querySelector('[data-count=decor]').textContent === '0 / 4'`);
		expect(await tab.run(`document.querySelector('[data-count=tools]')`)).toBeNull();
		await press(tab, 'main a.decor');
		await tab.until(`location.pathname === '/en/book/decor' && document.querySelector(${JSON.stringify(card('11'))})`);
		await press(tab, `${card('11')} .mark`);
		await count(tab, '1 / 4');
		await press(tab, '.back');
		await tab.until(`document.querySelector('[data-count=decor]')?.textContent === '1 / 4'`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('finds a thing by its name among all kinds', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book');
		await press(tab, 'input[type=search]');
		await tab.send('Input.insertText', { text: 'hat' });
		await tab.key('Enter');
		await tab.until(`location.pathname === '/en/book/all' && document.querySelector(${JSON.stringify(card('9023'))})`);
		expect(await shown(tab)).toEqual(['9023']);
		await tab.close();
	});

	it('shows a thing in both of its sections, narrows by the switches, and keeps the choice in the address', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor');
		await tab.until(`document.querySelectorAll(${JSON.stringify(card('12'))}).length === 2`);
		// Two colours are one card, and count as two.
		expect(await shown(tab)).toEqual(['11', '12', '9021']);
		await count(tab, '0 / 4');
		await press(tab, '.bar [data-filter=place] [data-value=waystation]');
		expect(await shown(tab)).toEqual(['11']);
		await press(tab, '.views [data-value=ways]');
		await tab.until(`document.querySelector('.ways')`);
		expect(await tab.run('location.search')).toBe('?view=ways&place=waystation');
		await tab.open(`${site.origin}/en/book/decor?view=ways&place=waystation`);
		await tab.until(`document.querySelector('.ways')`);
		expect(await shown(tab)).toEqual(['11']);
		await press(tab, '[data-part=filter]');
		await press(tab, 'dialog [data-filter=does] [data-value=light]');
		await tab.until(`document.querySelector('[data-part=badge]').textContent === '1'`);
		await press(tab, 'dialog .go');
		await press(tab, '.none button');
		await tab.until(`document.querySelectorAll('[data-part=list] [data-id]').length > 2`);
		await tab.close();
	});

	it('shows one thing beside the list, with its other colours, and closes it', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor');
		await press(tab, `${card('9021')} .open`);
		await tab.until(`document.querySelector('[data-part=facts] h2')?.textContent === 'Vase (Red)'`);
		await tab.until(`document.querySelector('[data-part=stage] [data-look-of="9021"]')`);
		await press(tab, '.swatches [data-id="9022"]');
		await tab.until(`document.querySelector('[data-part=facts] h2')?.textContent === 'Vase (Blue)'`);
		await press(tab, '.buttons .wide');
		await count(tab, '1 / 4');
		await tab.key('Escape');
		await tab.until(`document.querySelector('[data-part=look]').hidden`);
		await tab.close();
	});

	it('makes several mood boards beside every way of showing the list', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor');
		await tab.until(`document.querySelector(${JSON.stringify(card('11'))})`);
		expect(await tab.run(`getComputedStyle(document.querySelector('.pin')).display`)).toBe('none');
		const at = (n: number) => `document.querySelectorAll('.board')[${n}]`;
		const pins = (n: number) => tab.run<number>(`${at(n)}.querySelectorAll('.cork li').length`);
		await press(tab, '.top [data-make]');
		await press(tab, '.question button:nth-of-type(2)');
		// Only what can stand there is offered.
		await tab.until(`document.querySelector('.board') && document.querySelectorAll('[data-part=list] [data-id]').length === 1`);
		await press(tab, `${card('11')} .pin`);
		await tab.until(`${at(0)}.querySelectorAll('.cork li').length === 1`);
		await press(tab, '.cork .step:last-child');
		await tab.until(`${at(0)}.querySelector('.steps b').textContent === '2'`);
		await press(tab, '.new');
		await press(tab, '.question button:nth-of-type(1)');
		await tab.until(`document.querySelectorAll('.board').length === 2`);
		for (const view of ['ways', 'sets']) await press(tab, `.views [data-value=${view}]`);
		await press(tab, `${card('12')} .pin`);
		await tab.until(`${at(1)}.querySelectorAll('.cork li').length === 1`);
		expect(await pins(0)).toBe(1);
		// It is on the other board, and says so.
		expect(await tab.run(`document.querySelector(${JSON.stringify(`${card('11')} .other`)}).hidden`)).toBe(false);
		await press(tab, `${card('12')} .pin`);
		await tab.until(`!${at(1)}.querySelector('.cork li')`);
		await press(tab, '.fold');
		await tab.until(`document.querySelectorAll('.tab').length === 3 && !document.querySelector('.board')`);
		// It is as the reader left it, and off when the reader is done.
		await tab.open(`${site.origin}/en/book/decor`);
		await tab.until(`document.querySelectorAll('.tab').length === 3`);
		await press(tab, '.top [data-make]');
		await tab.until(`document.querySelector('[data-part=boards]').hidden && getComputedStyle(document.querySelector('.pin')).display === 'none'`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('asks before a board is deleted', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor');
		await press(tab, '.top [data-make]');
		await press(tab, '.question button:nth-of-type(4)');
		await press(tab, '.foot > .small');
		expect(await tab.run(`document.querySelector('.sure').textContent`)).toContain(w.sure);
		await press(tab, '.sure .small:last-child');
		await tab.until(`document.querySelector('.board') && !document.querySelector('.sure')`);
		await press(tab, '.foot > .small');
		await press(tab, '.sure .small');
		await tab.until(`!document.querySelector('.board')`);
		await tab.close();
	});

	it('has everything behind one button on a phone, and nothing is wider than it', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor', PHONE);
		await tab.until(`document.querySelector(${JSON.stringify(card('11'))})`);
		expect(await tab.run(`[...document.querySelectorAll('.top [data-filter], .top [data-make]')].some((e) => e.checkVisibility())`)).toBe(false);
		await press(tab, '[data-part=filter]');
		await press(tab, 'dialog [data-filter=own] [data-value=no]');
		await press(tab, 'dialog [data-filter=view] [data-value=ways]');
		await press(tab, 'dialog .go');
		await tab.until(`document.querySelector('.ways') && !document.querySelector('dialog[open]')`);
		for (const path of ['/en/book/decor', '/de/book', '/en/book/fashion']) {
			await tab.open(site.origin + path);
			await tab.until(`document.querySelector('[data-test-mark]')`);
			expect(await tab.run('document.documentElement.scrollWidth <= innerWidth'), path).toBe(true);
		}
		await tab.close();
	});
});
