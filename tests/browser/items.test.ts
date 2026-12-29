/**
 * The screen of the items in a real browser: the list first, one card beside it, what is mentioned in a small card over it.
 * Presses are those of a real mouse. Runs only with TEST_BROWSER, because it needs the build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
type Size = readonly [string, number, number];
const WIDE: Size = ['a wide window', 1366, 650];
const PHONE: Size = ['a phone', 390, 760];
const FACTS = `[data-screen] > [data-pane='facts']`;
const LIST = `[data-screen] > [data-pane='list']`;
const TILE = `${LIST} [data-part='every'] .results > li > a`;
const CARD = '[data-small-card]';
const q = (what: string) => `document.querySelector(${JSON.stringify(what)})`;
const seen = (what: string) => `(${q(what)}?.checkVisibility() ?? false)`;
const still = `document.getAnimations().every((a) => a.playState === 'finished' || a.effect.getTiming().iterations === Infinity)`;

describe.runIf(process.env.TEST_BROWSER)('the screen of the items', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);

	const visit = async (path: string, [, width, height]: Size, script = true) => {
		const tab = await browser.tab({ apart: true, script });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 800 });
		// What moves without the reader is counted from the first moment on.
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.moved = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.moved += e.value; }).observe({ type: 'layout-shift', buffered: true });` });
		await tab.open(site.origin + path);
		await tab.until(`document.readyState === 'complete'`);
		return tab;
	};
	/** In the middle of what is in sight of it. */
	const press = async (tab: Tab, what: string) => {
		await tab.until(`${seen(what)} && ${still}`);
		const [x, y] = await tab.run<[number, number]>(`((e) => { e.scrollIntoView({ block: 'nearest', behavior: 'instant' }); const r = e.getClientRects()[0]; return [r.x + r.width / 2, r.y + r.height / 2]; })(${q(what)})`);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
	};
	const asked = (tab: Tab, part: RegExp) => tab.sent.map((r) => new URL(r.url).pathname).filter((p) => part.test(p));

	it('brings the first of the list on a wide window, into the room kept for it, and changes nothing else', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/items', WIDE);
		await tab.until(`!!${q(FACTS)}`);
		await tab.until(still);
		expect(await tab.run(`[location.pathname, history.length, document.querySelectorAll('h1').length, document.activeElement === document.body, !!${q('[data-later]')}, ${seen(LIST)}]`)).toEqual(['/en/items', 2, 1, true, false, true]);
		expect(await tab.run<number>('moved')).toBeLessThan(0.01);
		expect(await tab.run(`${q(`${TILE}[aria-current]`)}.getAttribute('href')`)).toBe(await tab.run(`${q(TILE)}.getAttribute('href')`));
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});
	it('on a phone nothing is open at first, and nothing of an item is asked for', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/items', PHONE);
		await new Promise((done) => setTimeout(done, 3000));
		expect(await tab.run(`[!!${q(FACTS)}, ${seen('[data-later]')}, ${seen(LIST)}]`)).toEqual([false, false, true]);
		expect(asked(tab, /\/(items|card)\/\d/)).toEqual([]);
		await tab.close();
	});
	it('without a script the list has the whole width, and its tiles are links', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/items', WIDE, false);
		const [list, window, tiles] = await tab.run<[number, number, number]>(`[${q(LIST)}.getBoundingClientRect().width, innerWidth, document.querySelectorAll(${JSON.stringify(TILE)}).length]`);
		expect(list).toBeGreaterThan(window * 0.8);
		expect(tiles).toBeGreaterThan(0);
		await tab.close();
	});

	describe.each([WIDE, PHONE])('on %s', (...size) => {
		it('a tile opens beside the list with one press, and the back of the browser leads to the same place', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items', size);
			if (size[1] > 800) await tab.until(`!!${q(FACTS)}`);
			const last = `${LIST} [data-part='every'] .results > li:last-child > a`;
			const href = await tab.run<string>(`${q(last)}.getAttribute('href')`);
			await tab.until(seen(last));
			await tab.run(`${q(last)}.scrollIntoView({ block: 'nearest', behavior: 'instant' })`);
			const at = () => tab.run<number>(`${q(LIST)}.scrollTop + [...${q(LIST)}.querySelectorAll('*')].reduce((n, e) => n + e.scrollTop, 0)`);
			const before = await at();
			await press(tab, last);
			await tab.until(`location.pathname === ${JSON.stringify(href.split('?')[0])} && ${seen(FACTS)}`);
			await tab.run('history.back()');
			await tab.until(`location.pathname === '/en/items' && ${seen(LIST)}`);
			expect(Math.abs((await at()) - before)).toBeLessThan(4);
			await tab.close();
		});
		it('with an item open, the whole look is free of buttons, and the card says name, way and price without scrolling', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items/2', size);
			await tab.until(`${seen(`${FACTS} h1`)} && ${still}`);
			const inside = await tab.run<boolean[]>(`[${JSON.stringify(`${FACTS} h1`)}, ${JSON.stringify(`${FACTS} dl dd`)}, ${JSON.stringify(`${FACTS} .foot`)}].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; })`);
			expect(inside).toEqual([true, true, true]);
			expect(await tab.run('document.documentElement.scrollWidth <= innerWidth')).toBe(true);
			// Over the picture or the model there lies nothing that can be pressed.
			const over = await tab.run<number>(`((w) => { if (!w) return 0; const r = w.getBoundingClientRect(); return [...document.querySelectorAll('[data-pane="thing"] :is(button, a, summary, select, input)')].filter((b) => b.checkVisibility()).map((b) => b.getBoundingClientRect()).filter((b) => b.left < r.right - 1 && b.right > r.left + 1 && b.top < r.bottom - 1 && b.bottom > r.top + 1).length; })(${q(`[data-pane='thing'] .window`)})`);
			expect(over).toBe(0);
			await tab.close();
		});
		it('what is mentioned opens on the same screen, goes one step deeper and back, and closes in three ways', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items/2', size);
			const mention = `${FACTS} .foot a[data-mention]`;
			await tab.until(seen(mention));
			expect(asked(tab, /\/card\//)).toEqual([]);
			const place = await tab.run<string>('location.href');
			const name = () => tab.run<string>(`${q(`${CARD} h2`)}.textContent.trim()`);
			await press(tab, mention);
			await tab.until(seen(`${CARD} h2`));
			expect(await tab.run('location.href')).toBe(place);
			expect(asked(tab, /\/card\//)).toHaveLength(1);
			const first = await name();
			expect(first).not.toBe('');
			expect(await tab.run(`((r) => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight)(${q(CARD)}.getBoundingClientRect())`)).toBe(true);
			// Escape, and the focus is where it was.
			await tab.key('Escape');
			await tab.until(`!${seen(CARD)}`);
			expect(await tab.run(`document.activeElement === ${q(mention)}`)).toBe(true);
			// By the keyboard, and closed by a press beside it.
			await tab.key('Enter');
			await tab.until(seen(`${CARD} h2`));
			for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x: 3, y: size[2] - 3, button: 'left', clickCount: 1 });
			await tab.until(`!${seen(CARD)}`);
			// The cross.
			await press(tab, mention);
			await tab.until(seen(`${CARD} h2`));
			await press(tab, `${CARD} [data-card-close]`);
			await tab.until(`!${seen(CARD)}`);
			expect(await tab.run('location.href')).toBe(place);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		});
		it('a group says of itself what belongs to it, and one of them opens in the same card with a way back', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items/2', size);
			const group = `${FACTS} .foot summary[data-group]`;
			if (!(await tab.run(`!!${q(group)}`))) await press(tab, `${FACTS} [data-tabs] a, ${FACTS} [role='tab']`);
			const any = (await tab.run(`!!${q(group)}`)) ? group : `${FACTS} summary[data-group]`;
			await press(tab, any);
			await tab.until(seen(`${CARD} h2`));
			const outer = await tab.run<string>(`${q(`${CARD} h2`)}.textContent.trim()`);
			await press(tab, `${CARD} a[data-mention]`);
			await tab.until(`${q(`${CARD} h2`)}.textContent.trim() !== ${JSON.stringify(outer)}`);
			expect(await tab.run(`document.querySelectorAll(${JSON.stringify(CARD)}).length`)).toBe(1);
			await press(tab, `${CARD} [data-card-back]`);
			await tab.until(`${q(`${CARD} h2`)}.textContent.trim() === ${JSON.stringify(outer)}`);
			await tab.close();
		});
		it('the price of a thing whose name one knows is there after typing it and one press', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items', size);
			await press(tab, '#search-text');
			await tab.send('Input.insertText', { text: 'lantern' });
			await press(tab, '#item-search .words button');
			await tab.until(`location.search.includes('q=lantern') && ${seen(TILE)}`);
			await press(tab, TILE);
			await tab.until(seen(`${FACTS} .foot .price`));
			expect(await tab.run(`((r) => r.top >= 0 && r.bottom <= innerHeight + 1)(${q(`${FACTS} .foot .price`)}.getBoundingClientRect())`)).toBe(true);
			await tab.close();
		});
		it('all that belong to a tag of the card are listed after one press', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items/2', size);
			await press(tab, `${FACTS} a[data-rarity], ${FACTS} a[href*="category="]`);
			await tab.until(`location.search.includes('category=') && ${seen(TILE)}`);
			await tab.close();
		});
		it('with the dyes open one press changes the colour, says what the dye costs, and closes nothing', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items/2', size);
			await press(tab, '[data-dye-open]');
			const dye = '[data-dye-tiles] a[data-dye]';
			await tab.until(seen(dye));
			const place = await tab.run<string>('location.href');
			await press(tab, dye);
			await tab.until(`${q(dye)}.getAttribute('aria-pressed') === 'true' && ${seen('[data-dye-cost] [data-card]')}`);
			expect(await tab.run(`[...document.querySelectorAll('select[data-place]')].some((c) => c.value === ${q(dye)}.dataset.dye)`)).toBe(true);
			expect(await tab.run(`[location.href, ${seen(dye)}, ${seen('[data-model] canvas')}]`)).toEqual([place, true, true]);
			expect(await tab.run('document.documentElement.scrollWidth <= innerWidth')).toBe(true);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		});
	});
	it('without a script a thing that is mentioned is a link to its page', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/items/2', WIDE, false);
		const mention = `${FACTS} a[data-mention]`;
		const href = await tab.run<string>(`${q(mention)}.getAttribute('href')`);
		expect(href).toMatch(/^\/en\/items\/\d+$/);
		await tab.close();
	});
});
