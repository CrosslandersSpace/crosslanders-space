/**
 * The screen of a person in a real browser, with the invented records of the sample (`npm run build`).
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { globSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
const SIZES = [[1366, 650, false], [390, 760, true], [320, 640, true]] as const;

describe.runIf(process.env.TEST_BROWSER)('the screen of a person', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);

	const visit = async (width: number, height: number, mobile: boolean) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
		await tab.open(`${site.origin}/en/guide/people/3`);
		await tab.until(`document.readyState === 'complete' && document.querySelector('[data-tabs][data-live]')`);
		return tab;
	};
	/** With a real mouse. */
	const press = async (tab: Tab, what: string) => {
		const [x, y] = await tab.run<[number, number]>(`((r) => [r.x + r.width / 2, r.y + r.height / 2])(document.querySelector('${what}').getBoundingClientRect())`);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
	};

	it.each(SIZES)('at %i by %i nothing moves sideways, and the second tab opens with the mouse', { timeout: PATIENCE }, async (width, height, mobile) => {
		const tab = await visit(width, height, mobile);
		const sideways = `[document.documentElement, ...document.querySelectorAll('[data-pane], [data-pane] *')].filter((e) => (e.scrollWidth > e.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowX)) || (e === document.documentElement && e.scrollWidth > innerWidth)).map((e) => e.tagName + '.' + e.className)`;
		expect(await tab.run(sideways)).toEqual([]);
		// The page itself does not move: only the panes do.
		if (!mobile) expect(await tab.run(`document.documentElement.scrollHeight <= innerHeight`)).toBe(true);
		// The sample has few rewards: here every row has many, with pictures and long names, and one name is shown.
		await tab.run(`(() => {
			const picture = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
			const one = document.querySelector('[data-pane=facts] .mention');
			const made = one.cloneNode(true);
			made.classList.add('pictured');
			if (!made.querySelector('img')) made.insertAdjacentHTML('afterbegin', '<img width="36" height="36" alt="" src="' + picture + '">');
			made.querySelector('.name').textContent = 'A very long name of a reward that goes on and on';
			const rows = [...document.querySelectorAll('[data-pane=facts] :is(dd, .rewards)')].filter((r) => !r.querySelector('.rewards'));
			for (const row of rows) row.append(...Array.from({ length: 14 }, () => made.cloneNode(true)));
			window.rows = rows.length;
		})()`);
		expect(await tab.run<number>('rows')).toBeGreaterThan(0);
		expect(await tab.run(sideways)).toEqual([]);
		for (const at of [0, 3, 6, 13]) {
			await tab.run(`((all) => { all.at(-1 - ${at}).focus({ focusVisible: true }); })([...document.querySelectorAll('[data-pane=facts] .mention.pictured')])`);
			if (mobile) expect(await tab.run(sideways)).toEqual([]);
		}
		await press(tab, '[data-tab=about]');
		await tab.until(`document.querySelector('#tab-about').checkVisibility() && !document.querySelector('#tab-levels').checkVisibility()`);
		expect(await tab.run(sideways)).toEqual([]);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it.each(SIZES)('at %i by %i the number of things in shops opens them on the same screen, and one of them opens its card over them', { timeout: PATIENCE }, async (width, height, mobile) => {
		const tab = await visit(width, height, mobile);
		const at = await tab.run('location.href');
		await tab.run(`document.querySelector('.buys button').scrollIntoView({ block: 'center' })`);
		await press(tab, '.buys button');
		await tab.until(`document.querySelector('#goods:popover-open')`);
		expect(await tab.run(`((r) => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight)(document.querySelector('#goods').getBoundingClientRect())`)).toBe(true);
		await press(tab, '#goods [data-mention]');
		await tab.until(`document.querySelector('[data-small-card]:popover-open')`);
		expect(await tab.run(`document.querySelector('#goods').matches(':popover-open')`)).toBe(true);
		await tab.key('Escape');
		await tab.until(`!document.querySelector('[data-small-card]')`);
		await press(tab, '.goods-head button');
		await tab.until(`!document.querySelector('#goods:popover-open')`);
		expect(await tab.run('location.href')).toBe(at);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it.each(SIZES)('at %i by %i the questions about somebody stand at the end of the second tab, in a bubble that fits, and lead there and back', { timeout: PATIENCE }, async (width, height, mobile) => {
		const tab = await visit(width, height, mobile);
		const link = '[data-questions-about] a[href*="about="]';
		// Nobody has opened the tab yet, so nothing is asked for.
		expect(tab.sent.filter((r) => r.url.includes('about='))).toEqual([]);
		await press(tab, '[data-tab=about]');
		await tab.until(`document.querySelector('#tab-about').checkVisibility()`);
		await tab.run(`document.querySelector('${link}').scrollIntoView({ block: 'center' })`);
		const [box, high] = await tab.run<[boolean, number]>(`((b, l) => [b.left >= 0 && b.right <= innerWidth, l.height])(document.querySelector('.asks').getBoundingClientRect(), document.querySelector('${link}').getBoundingClientRect())`);
		expect(box).toBe(true);
		expect(high).toBeGreaterThanOrEqual(43.5);
		await press(tab, link);
		await tab.until(`location.pathname + location.search === '/en/community/questions?about=character:3' && document.querySelector('[data-screen] .says')`);
		await tab.run('history.back()');
		await tab.until(`location.pathname === '/en/guide/people/3' && document.querySelector('[data-pane=facts]')?.checkVisibility()`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});
	it('from the list to somebody and back to it stays one page, and nothing that belongs to them is missing', { timeout: PATIENCE }, async () => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 1, mobile: true });
		await tab.open(`${site.origin}/en/guide/people`);
		await tab.until(`document.documentElement.dataset.steps !== undefined`);
		await tab.run(`window.same = true`);
		await press(tab, '.people a[href="/en/guide/people/3"]');
		await tab.until(`location.pathname === '/en/guide/people/3' && document.querySelector('[data-tabs][data-live]')`);
		await press(tab, '[data-back]');
		await tab.until(`location.pathname === '/en/guide/people' && document.querySelector('#filter-text')?.checkVisibility()`);
		expect(await tab.run('window.same')).toBe(true);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('typing a name leaves those who have it, and says when nobody does', { timeout: PATIENCE }, async () => {
		const tab = await visit(1366, 650, false);
		// The sample has too few people for a field: here it is, with the script that comes with it.
		const [finder] = globSync('.svelte-kit/output/client/_app/immutable/workers/people-*.js');
		await tab.run(`import(${JSON.stringify(finder!.replaceAll('\\', '/').replace('.svelte-kit/output/client', ''))}).then(() => true)`);
		await tab.run(`(() => {
			const people = document.querySelector('.people');
			people.insertAdjacentHTML('beforebegin', '<form data-people><input id="find" type="search"></form><p data-nobody="Nobody"></p>');
			people.innerHTML = ['Olda', 'Birk', 'Oldric'].map((n) => '<li><a href="#x">' + n + '</a></li>').join('');
		})()`);
		const left = `[...document.querySelectorAll('.people > li')].filter((e) => e.checkVisibility()).map((e) => e.textContent)`;
		const said = `document.querySelector('[data-nobody]').textContent`;
		await press(tab, '#find');
		await tab.send('Input.insertText', { text: 'OLD' });
		await tab.until(`(${left}).length < 3`);
		expect(await tab.run(left)).toEqual(['Olda', 'Oldric']);
		expect(await tab.run(said)).toBe('');
		await tab.send('Input.insertText', { text: 'zz' });
		await tab.until(`(${left}).length === 0`);
		expect(await tab.run(said)).toBe('Nobody');
		for (let n = 0; n < 5; n++) await tab.key('Backspace');
		await tab.until(`(${left}).length === 3 && ${said} === ''`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});
});
