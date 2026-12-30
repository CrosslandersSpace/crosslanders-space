/** The search of the whole site in a real browser, as it is built with the sample data. Runs only with TEST_BROWSER. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openBrowser, type Browser } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
describe.runIf(process.env.TEST_BROWSER)('the search of the whole site', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);

	it.each([[1366, 650, false, true], [390, 760, true, true], [390, 760, true, false]] as const)('at %i by %i (mobile: %s, scripts: %s) the kind is chosen with the mouse beside the field, and keeps the words', { timeout: PATIENCE }, async (width, height, mobile, script) => {
		const tab = await browser.tab({ apart: true, script });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
		const press = async (what: string) => {
			const [x, y] = await tab.run<[number, number]>(`(() => { const r = document.querySelector('${what}').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
			for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
		};
		await tab.open(`${site.origin}/en/search?q=sample`);
		const top = (what: string) => tab.run<number>(`Math.round(document.querySelector('${what}').getBoundingClientRect().top)`);
		// One line: the field and the sign beside it.
		expect(Math.abs((await top('#site-search')) - (await top('.now')))).toBeLessThan(3);
		expect(await tab.run(`[document.documentElement, ...document.querySelectorAll('[data-pane] *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowX)).map((e) => e.className)`)).toEqual([]);
		// The results that are whole in sight.
		const inSight = await tab.run<number>(`[...document.querySelectorAll('[aria-labelledby^="found-"] > li')].filter((e) => { const r = e.getBoundingClientRect(), p = e.closest('[data-moves]').getBoundingClientRect(); return r.top >= p.top && r.bottom <= Math.min(p.bottom, innerHeight); }).length`);
		const total = await tab.run<number>(`document.querySelectorAll('[aria-labelledby^="found-"] > li').length`);
		// The sample has fewer than a wide window can show.
		expect(inSight).toBeGreaterThanOrEqual(Math.min(total, mobile ? 6 : 10));
		await press('.now');
		await tab.until(`document.querySelector('#site-kinds').matches(':popover-open')`);
		await press('#site-kinds a[href*="type=quest"]');
		await tab.until(`location.search === '?q=sample&type=quest' && document.readyState === 'complete' && document.querySelector('#site-search')?.value === 'sample'`);
		expect(await tab.run(`document.querySelectorAll('#found-item').length`)).toBe(0);
	});

	it.each([[1366, 650], [390, 760]] as const)('at %i by %i it answers while one types, and Enter leads to the results without asking again', { timeout: PATIENCE }, async (width, height) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 800 });
		await tab.open(`${site.origin}/en/search`);
		await tab.until(`'steps' in document.documentElement.dataset`);
		const [x, y] = await tab.run<[number, number]>(`(() => { window.field = document.querySelector('#site-search'); const r = window.field.getBoundingClientRect(); return [r.left + 30, r.top + r.height / 2]; })()`);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
		await tab.send('Input.insertText', { text: 'sample' });
		await tab.until(`location.search === '?q=sample' && document.querySelectorAll('[aria-labelledby^="found-"] > li').length > 0 && document.activeElement === window.field && window.field.isConnected`);
		// The kinds go with what was typed.
		expect(await tab.run(`document.querySelector('#site-kinds a[href*="type=quest"]').getAttribute('href')`)).toContain('q=sample');
		const asked = tab.sent.filter((r) => r.url.includes('/search')).length;
		for (const type of ['keyDown', 'keyUp']) await tab.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' && { text: '\r' }) });
		await tab.until(`document.activeElement.id === 'found'`);
		expect(tab.sent.filter((r) => r.url.includes('/search')).length).toBe(asked);
		await tab.close();
	});

	it.each([[1366, 650], [390, 760]] as const)('at %i by %i a question in the words of a player is answered in sight, and a press leads to its page', { timeout: PATIENCE }, async (width, height) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 800 });
		await tab.open(`${site.origin}/en/search?q=weekly+reset#found`);
		const seen = `(() => { const pane = document.querySelector('[data-site-answers]').closest('[data-moves]').getBoundingClientRect(); return ['#site-search', '[data-site-answers] a', '[data-site-answers] p'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return r.top >= pane.top && r.bottom <= Math.min(pane.bottom, innerHeight); }); })()`;
		expect(await tab.run(seen)).toEqual([true, true, true]);
		expect(await tab.run(`document.documentElement.scrollWidth > innerWidth`)).toBe(false);
		// The words of the answer lead there as its title does.
		const [x, y] = await tab.run<[number, number]>(`(() => { const r = document.querySelector('[data-site-answers] p').getBoundingClientRect(); return [r.left + 20, r.top + 8]; })()`);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
		await tab.until(`location.pathname + location.search === '/en/guide/start?ask=renewal' && document.readyState === 'complete'`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it.each([[1366, 650], [390, 760]] as const)('at %i by %i a whole name is answered at first place, and a result opens its card on the same screen', { timeout: PATIENCE }, async (width, height) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 800 });
		const press = async (what: string) => {
			const [x, y] = await tab.run<[number, number]>(`(() => { const e = document.querySelector('${what}'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
			for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
		};
		await tab.open(`${site.origin}/en/search?q=sample+lantern`);
		// Its name and the first way to get it are in sight at once.
		expect(await tab.run(`(() => { const a = document.querySelector('[data-answer="item"]'), pane = a.closest('[data-moves]').getBoundingClientRect(); return [a.querySelector('h2'), a.querySelector('dd')].map((e) => { const r = e.getBoundingClientRect(); return r.top >= pane.top && r.bottom <= Math.min(pane.bottom, innerHeight); }); })()`)).toEqual([true, true]);
		expect(await tab.run(`document.querySelectorAll('.groups [data-mention$="/card/2"]').length`)).toBe(0);
		expect(await tab.run(`document.documentElement.scrollWidth > innerWidth`)).toBe(false);

		await tab.open(`${site.origin}/en/search?q=sample`);
		expect(await tab.run(`document.querySelector('[data-answer]')`)).toBeNull();
		await tab.until(`'steps' in document.documentElement.dataset`);
		await press('.groups [data-mention$="/card/1"]');
		await tab.until(`document.querySelector('[data-small-card]:popover-open [data-card="1"]') !== null`);
		expect(await tab.run(`location.pathname + location.search`)).toBe('/en/search?q=sample');
		await press('[data-small-card] [data-card-close]');
		await tab.until(`document.querySelector('[data-small-card]') === null && document.activeElement.matches('[data-mention$="/card/1"]')`);
		await tab.close();
	});
});
