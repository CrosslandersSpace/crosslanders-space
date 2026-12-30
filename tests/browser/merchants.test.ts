/**
 * The merchants in a real browser, with the invented records of the sample (`npm run build`).
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
const SIZES = [[1366, 650, false], [390, 760, true], [320, 640, true]] as const;

describe.runIf(process.env.TEST_BROWSER)('the merchants', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);

	/** With a real mouse. */
	const press = async (tab: Tab, what: string) => {
		const [x, y] = await tab.run<[number, number]>(`((r) => [r.x + r.width / 2, r.y + r.height / 2])(document.querySelector('${what}').getBoundingClientRect())`);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
	};

	it.each(SIZES)('at %i by %i the first merchant is in sight at once, a currency chooses, and the filter opens from its button', { timeout: PATIENCE }, async (width, height, mobile) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
		await tab.open(`${site.origin}/en/guide/economy`);
		await tab.until(`document.readyState === 'complete' && document.querySelector('[data-pane=list] [data-tiles] a')`);
		expect(await tab.run(`((r) => r.top >= 0 && r.top + 60 < innerHeight)(document.querySelector('[data-pane=list] [data-tiles] a').getBoundingClientRect())`)).toBe(true);
		// Only the lines of the currencies and of the parts may move sideways.
		const sideways = `[document.documentElement, ...document.querySelectorAll('[data-pane], [data-pane] *')].filter((e) => !e.matches('.coins, .slides > ul') && ((e.scrollWidth > e.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowX)) || (e === document.documentElement && e.scrollWidth > innerWidth))).map((e) => e.tagName + '.' + e.className)`;
		expect(await tab.run(sideways)).toEqual([]);

		expect(await tab.run(`document.querySelector('#narrow').checkVisibility()`)).toBe(false);
		await press(tab, '[popovertarget=narrow]');
		await tab.until(`document.querySelector('#narrow:popover-open #filter-text')?.checkVisibility()`);
		expect(await tab.run(`((r) => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight)(document.querySelector('#narrow').getBoundingClientRect())`)).toBe(true);
		await tab.run(`document.querySelector('#narrow').hidePopover()`);

		await press(tab, '[data-pane=list] .coins a');
		await tab.until(`new URLSearchParams(location.search).has('list') && document.querySelector('[data-pane=facts] h1')?.checkVisibility()`);
		// Those who take it: beside the card on a wide window, in the card on a narrow one.
		const pane = mobile ? 'facts' : 'list';
		expect(await tab.run<number>(`[...document.querySelectorAll('[data-pane=${pane}] [data-tiles] a')].filter((a) => a.checkVisibility()).length`)).toBeGreaterThan(0);
		expect(await tab.run<number>(`[...document.querySelectorAll('[data-pane=${mobile ? 'list' : 'facts'}] [data-tiles] a')].filter((a) => a.checkVisibility()).length`)).toBe(0);
		expect(await tab.run(sideways)).toEqual([]);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});
});
