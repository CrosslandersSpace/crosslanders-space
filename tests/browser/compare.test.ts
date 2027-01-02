/** Laying things of the list aside and seeing them beside each other, in a real browser with a real mouse. Runs only with TEST_BROWSER. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
type Size = readonly [string, number, number];
const WIDE: Size = ['a wide window', 1366, 650];
const PHONE: Size = ['a phone', 390, 760];
const SMALL: Size = ['a small phone', 320, 640];
const LIST = `[data-pane='list']`;
const CARD = `[data-pane='facts'][data-key^='compare:']`;
const MARK = `${LIST} [data-compare]`;
const GO = '[data-compare-go]';
const q = (what: string) => `document.querySelector(${JSON.stringify(what)})`;
const seen = (what: string) => `(${q(what)}?.checkVisibility() ?? false)`;

describe.runIf(process.env.TEST_BROWSER)('things of the list beside each other', () => {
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
		await tab.open(site.origin + path);
		await tab.until(`document.readyState === 'complete'`);
		return tab;
	};
	const press = async (tab: Tab, what: string) => {
		await tab.until(seen(what));
		const [x, y] = await tab.run<[number, number]>(`((e) => { e.scrollIntoView({ block: 'nearest', behavior: 'instant' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })(${q(what)})`);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
	};
	const idsOf = (tab: Tab) => tab.run<string[]>(`[...new Set([...document.querySelectorAll(${JSON.stringify(MARK)})].filter((e) => e.checkVisibility()).map((e) => e.dataset.compare))]`);
	const mark = (id: string) => `${LIST} [data-compare='${id}']`;
	const pressed = (tab: Tab) => tab.run<string[]>(`[...new Set([...document.querySelectorAll('[data-compare][aria-pressed=true]')].map((e) => e.dataset.compare))].sort()`);
	const address = (tab: Tab) => tab.run<string>('location.pathname + location.search');
	const isWithin = 'document.documentElement.scrollWidth <= innerWidth';

	it.each([WIDE, PHONE])('lays things aside in a list that is narrowed by what is noted too, on %s', async (...size) => {
		const tab = await visit('/en/items', size as unknown as Size);
		await tab.until(seen(MARK));
		const names = (part: string) => tab.run<string[]>(`[...document.querySelectorAll('[data-part="${part}"] [data-compare]')].map((e) => e.dataset.compare + ' ' + e.ariaLabel)`);
		const every = await names('every');
		const [a, b] = (await idsOf(tab)) as [string, string];
		await press(tab, mark(a));
		await tab.run(`{ const e = document.querySelector('#narrow-owned'); e.value = 'none'; e.dispatchEvent(new Event('change', { bubbles: true })); }`);
		const row = (id: string) => `[data-part='narrow-rows'] [data-compare='${id}']`;
		await tab.until(seen(row(a)));
		expect(await names('narrow-rows')).toEqual(every);
		// What was laid aside before is marked here as well.
		expect(await pressed(tab)).toEqual([a]);
		expect(await tab.run(`((e) => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })(${q(row(b))})`)).toBe(true);
		await press(tab, row(b));
		await press(tab, GO);
		await tab.until(seen(CARD));
		expect(await address(tab)).toBe(`/en/items?compare=${a},${b}`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	}, PATIENCE);

	it.each([WIDE, PHONE, SMALL])('opens two that were marked, and goes back to the same list, on %s', async (...size) => {
		const tab = await visit('/en/items', size as unknown as Size);
		await tab.until(seen(MARK));
		const [a, b] = (await idsOf(tab)) as [string, string];
		// Large enough for a finger, and the middle of the picture still opens the thing.
		expect(await tab.run(`((e) => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })(${q(mark(a))})`)).toBe(true);
		expect(await tab.run(`((e) => { e.scrollIntoView({ block: 'center' }); const link = e.closest('li').querySelector('a[href]'); const r = link.getBoundingClientRect(); return link.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 3)); })(${q(mark(a))})`)).toBe(true);
		await tab.run(`${q(LIST)}.dataset.same = 'yes'`);
		await press(tab, mark(a));
		await tab.until(seen('[data-compare-bar]'));
		expect(await address(tab)).toBe('/en/items');
		expect(await tab.run(seen(GO))).toBe(false);
		await press(tab, mark(b));
		await press(tab, GO);
		await tab.until(seen(CARD));
		expect(await address(tab)).toBe(`/en/items?compare=${a},${b}`);
		expect(await tab.run(isWithin)).toBe(true);
		expect(await tab.run(`((e) => e.scrollWidth <= e.clientWidth)(${q(`${CARD} [data-moves]`)})`)).toBe(true);
		expect(await tab.run(`document.querySelectorAll(${JSON.stringify(`${CARD} thead th`)}).length`)).toBe(2);
		// The card has the whole height that is there.
		expect(await tab.run(`((e) => e.getBoundingClientRect().height > innerHeight * 0.55)(${q(CARD)})`)).toBe(true);
		if (size[1] < 800) await press(tab, '[data-back]');
		else await tab.run('history.back()');
		await tab.until(`!${q(CARD)} && ${seen(LIST)}`);
		expect(await address(tab)).toBe('/en/items');
		expect(await tab.run(`${q(LIST)}.dataset.same`)).toBe('yes');
		expect(await pressed(tab)).toEqual([a, b].sort());
	}, PATIENCE);

	it.each(['en', 'de', 'fr', 'pl', 'tr'])('keep to their columns on a small phone: %s', async (locale) => {
		const tab = await visit(`/${locale}/items?compare=1,2,3`, SMALL);
		await tab.until(seen(CARD));
		expect(await tab.run(isWithin)).toBe(true);
		expect(await tab.run(`[...${q(CARD)}.querySelectorAll('td, thead th')].flatMap((cell) => { const c = cell.getBoundingClientRect(); return [...cell.querySelectorAll('*')].filter((e) => e.checkVisibility() && !e.closest('.raw')).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && (r.left < c.left - 1 || r.right > c.right + 1); }).map((e) => e.textContent.trim()); })`)).toEqual([]);
	}, PATIENCE);

	it('follows each press while they stand beside each other, three at most', async () => {
		const tab = await visit('/en/items', WIDE);
		await tab.until(seen(MARK));
		const [a, b] = (await idsOf(tab)) as [string, string];
		// The sample has no more than two things: two tiles more, whose things the site does not know and leaves out of the card.
		const [c, d] = ['901', '902'] as const;
		await tab.run(`{ const li = ${q(mark(a))}.closest('li'); for (const id of ${JSON.stringify([c, d])}) { const more = li.cloneNode(true); more.querySelector('[data-compare]').dataset.compare = id; li.parentElement.append(more); } }`);
		await press(tab, mark(a));
		await press(tab, mark(b));
		await press(tab, GO);
		await tab.until(`location.search === '?compare=${a},${b}' && ${seen(CARD)}`);
		await press(tab, mark(c));
		await tab.until(`location.search === '?compare=${a},${b},${c}' && ${seen(CARD)}`);
		await press(tab, mark(d));
		expect(await tab.run(`${q('[data-compare-bar] [role=status]')}.textContent`)).toBe('Three at most.');
		expect(await pressed(tab)).toEqual([a, b, c].sort());
		await press(tab, mark(c));
		await tab.until(`location.search === '?compare=${a},${b}' && ${seen(CARD)}`);
		// Nothing is left to say below the list.
		expect(await tab.run(seen('[data-compare-bar]'))).toBe(false);
		await press(tab, `${CARD} [data-compare-clear]`);
		await tab.until(`location.search === '' && !${q(CARD)}`);
		expect(await pressed(tab)).toEqual([]);
		expect(await tab.run('sessionStorage.length')).toBe(0);
	}, PATIENCE);

	it('are no longer marked once they are taken out of the card', async () => {
		const tab = await visit('/en/items?compare=1,2', WIDE);
		await tab.until(`${seen(CARD)} && ${q(mark('1'))}?.getAttribute('aria-pressed') === 'true'`);
		await press(tab, `${CARD} [data-compare-out='1']`);
		await tab.until(`location.search === '' && !${q(CARD)}`);
		expect(await pressed(tab)).toEqual(['2']);
	}, PATIENCE);

	it('stay beside a list that is searched or narrowed, and when it is opened anew', async () => {
		const tab = await visit('/en/items?compare=1,2', WIDE);
		await tab.until(seen(CARD));
		await tab.run(`(${q('#search-text')}.focus(), ${q('#search-text')}.value = 'a', ${q('#item-search')}.requestSubmit())`);
		await tab.until(`location.search.includes('q=a')`);
		expect(await tab.run('new URLSearchParams(location.search).get("compare")')).toBe('1,2');
		expect(await tab.run(seen(CARD))).toBe(true);
		await tab.send('Page.reload');
		await tab.until(`document.readyState === 'complete' && ${seen(CARD)}`);
		expect(await tab.run(`document.querySelectorAll(${JSON.stringify(`${CARD} thead th`)}).length`)).toBe(2);
	}, PATIENCE);

	it('can be marked with the keyboard', async () => {
		const tab = await visit('/en/items', WIDE);
		await tab.until(seen(MARK));
		const [a] = (await idsOf(tab)) as [string];
		await tab.run(`${q(mark(a))}.focus()`);
		for (const type of ['keyDown', 'keyUp']) await tab.send('Input.dispatchKeyEvent', { type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32, ...(type === 'keyDown' && { text: ' ' }) });
		expect(await pressed(tab)).toEqual([a]);
	}, PATIENCE);

	it('have each currency on one line with its number, also where the column is too narrow for all', async () => {
		const tab = await visit('/en/items?compare=1,2', SMALL);
		// Invented: three currencies, each with a picture and a large number.
		const lines = await tab.run<number[][]>(`(() => {
			const cell = document.querySelector(${JSON.stringify(`${CARD} tbody td`)});
			cell.innerHTML = '<p class="tile-foot"><span class="price"><span></span></span></p>';
			const all = cell.querySelector('.price span');
			for (const i of [0, 1, 2]) all.insertAdjacentHTML('beforeend', (i > 0 ? ' ' : '') + '<span class="cost">' + (i > 0 ? '+ ' : '') + '<img class="coin" alt=""> <b>12,345</b></span>');
			return [...all.children].map((e) => [e.getClientRects().length, Math.round(e.getBoundingClientRect().top)]);
		})()`);
		expect(lines.map(([rects]) => rects)).toEqual([1, 1, 1]);
		expect(new Set(lines.map(([, top]) => top)).size).toBeGreaterThan(1);
	}, PATIENCE);

	it('are there without a script, and no mark that would do nothing', async () => {
		const tab = await visit('/en/items?compare=1,2', PHONE, false);
		expect(await tab.run(seen(CARD))).toBe(true);
		expect(await tab.run(`[...document.querySelectorAll('[data-compare], [data-compare-bar]')].some((e) => e.checkVisibility())`)).toBe(false);
		await tab.run(`${q('[data-compare-out]')}.click()`);
		await tab.until(`location.search === '' && document.readyState === 'complete'`);
	}, PATIENCE);
});
