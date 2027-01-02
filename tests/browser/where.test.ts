/** Where somebody is, in a real browser with the sample data. Runs only with TEST_BROWSER. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
const SIZES = [[1366, 650, false], [390, 760, true], [320, 640, true]] as const;

describe.runIf(process.env.TEST_BROWSER)('where somebody is', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);

	/** With a real mouse, on what is in sight there. */
	const press = async (tab: Tab, what: string) => {
		const [x, y, hit] = await tab.run<[number, number, boolean]>(`(() => { const e = document.querySelector('${what}'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return [x, y, e.contains(document.elementFromPoint(x, y))]; })()`);
		expect(hit, what).toBe(true);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
	};

	it.each(SIZES)('at %i by %i the line is in sight, the mouse leads to the landmark, and there to the card of a thing', { timeout: PATIENCE }, async (width, height, mobile) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
		await tab.open(`${site.origin}/en/guide/people/3`);
		await tab.until(`document.readyState === 'complete' && document.querySelector('[data-where] a')`);
		const small = `[...document.querySelectorAll('[data-where] a')].filter((a) => { const r = a.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).length`;
		const sideways = `document.documentElement.scrollWidth > innerWidth`;
		expect(await tab.run(`((r) => r.top >= 0 && r.bottom <= innerHeight)(document.querySelector('[data-where]').getBoundingClientRect())`)).toBe(true);
		expect([await tab.run(small), await tab.run(sideways)]).toEqual([0, false]);
		await press(tab, '[data-where] a');
		await tab.until(`location.pathname === '/en/guide/explore/15' && document.readyState === 'complete' && document.querySelector('[data-mention="/en/card/1"]')`);
		expect(await tab.run(sideways)).toBe(false);
		await press(tab, '[data-mention="/en/card/1"]');
		await tab.until(`document.querySelector('[data-card="1"] [data-where]')?.checkVisibility()`);
		expect(await tab.run('location.pathname')).toBe('/en/guide/explore/15');
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});
});
