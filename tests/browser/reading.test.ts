/**
 * What only a browser can say about the pages: how large, where and in which colours their parts are, where the
 * keyboard gets to, and what moves. On the site as it is built with the sample data (`npm run build`).
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openModel } from '../fixtures/drawn.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
/** One of every kind of page. */
const PATHS = [
	...['', '/search', '/search?q=a', '/search?q=lantren', '/items', '/items?q=a&method=craft', '/items?dye=stated&order=name', '/items?q=nothing-has-this-name', '/items/1', '/items/2', '/items?songs=all', '/items?songs=all&q=nothing-has-this-name'],
	...['/items/collection', '/items/studio?for=boards', '/guide/start', '/guide/start?ask=friendship', '/guide/start?ask=gathering', '/guide/start?show=lists', '/guide/world', '/guide/world?ask=crosslands', '/guide/world?show=ways', '/guide/world?show=people', '/guide/world?article=sample-tale&step=sample-tale-two'],
	...['/guide/quests', '/guide/quests?q=a&by=goal', '/guide/quests/83', '/guide/tasks', '/guide/tasks/4'],
	...['/guide/people', '/guide/people/3', '/guide/economy', '/guide/economy?list=sales', '/guide/crafting', '/guide/crafting/7', '/guide/crafting?q=a&by=material'],
	...['/guide/crafting?list=resources', '/guide/living?list=buildings', '/guide/living?list=houses', '/guide/guild', '/guide/guild?list=offerings'],
	...['/guide/activities', '/guide/activities?list=tournaments', '/guide/explore', '/guide/explore?list=mounts', '/guide/social', '/guide/help', '/guide/news'],
	...['/dialogue/4', '/dialogue/4?q=invented', '/dialogue/5', '/rights', '/about', '/community/questions', '/community/questions?show=topics', '/community/questions?show=players', '/community/questions?about=quest:81'],
	...['/guide/people/999999', '/nowhere']
];
const ADDRESSES = ['/xx', ...['/ja', '/en'].flatMap((locale) => PATHS.map((path) => locale + path)), '/de/items/1'];

/** What a page looks like at the moment: everything that a reader could not see, tell apart or hit. */
const LOOK = `((least) => {
	const bad = [];
	// The island is wider than a phone, and a finger moves it. Its places are below it once more, and those have to fit.
	const say = (what, e) => bad.push(what + ': ' + (e.outerHTML ?? '').slice(0, 110));
	const wide = document.documentElement.clientWidth;
	if (document.documentElement.scrollWidth > wide) bad.push('the page scrolls sideways: ' + document.documentElement.scrollWidth);
	const parts = (c) => c.match(/[\\d.]+/g).map(Number);
	const light = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
	const behind = (e) => { for (; e; e = e.parentElement) { const p = parts(getComputedStyle(e).backgroundColor); if (p.length === 3 || p[3] === 1) return p; } return [255, 255, 255]; };
	const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
	let seen = 0;
	for (let text; (text = texts.nextNode()); ) {
		const e = text.parentElement;
		if (!text.data.trim() || !e.checkVisibility({ visibilityProperty: true }) || e.closest('.skip, .raw, [data-part="frame"]')) continue;
		seen++;
		const drawing = e.closest('svg');
		const style = getComputedStyle(e);
		const [a, b] = [parts(drawing ? style.fill : style.color), behind(drawing ? drawing.parentElement : e)].map(light).sort((x, y) => y - x);
		if ((a + 0.05) / (b + 0.05) < 4.5) say('too little contrast', e);
		if (parseFloat(style.fontSize) < 12) say('small letters', e);
		if (drawing || e.closest('select')) continue;
		const range = document.createRange();
		range.selectNodeContents(text);
		// In a line that moves sideways a reader gets to it.
		const line = e.closest('.slides ul');
		if (line && getComputedStyle(line).overflowX === 'auto') continue;
		if ([...range.getClientRects()].some((r) => r.width > 1 && (r.right > wide + 1 || r.left < -1))) say('cut off', e);
	}
	if (seen < 3) bad.push('hardly any text');
	for (const e of document.querySelectorAll('a[href]:not(.skip), button, input:not([type=hidden]), select, summary')) {
		if (!e.checkVisibility({ visibilityProperty: true })) continue;
		const { width, height } = (e.closest('label') ?? e).getBoundingClientRect();
		// A link inside a sentence is as high as its line and as wide as its word.
		if (e.localName === 'a' && getComputedStyle(e).display === 'inline') { if (height < 24) say('a low target', e); }
		else if (!e.closest('svg') && (width < least || height < least)) say('a small target', e);
	}
	// The currencies and, on a phone, the parts of the merchants are lines that are moved sideways, as the drawings are.
	// Wrongly measured before: a piece that is not its turn ([data-off]) is hidden on purpose, as the words for screen readers are.
	for (const e of document.querySelectorAll('body *')) {
		if (!e.checkVisibility({ visibilityProperty: true }) || e.closest('svg') || e.closest('[data-part="frame"]') || e.matches('.drawing, .coins, .slides *, .skip, .raw, [data-off], input, select, .waystation')) continue;
		if (getComputedStyle(e).overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1) say('hides or moves what is in it', e);
	}
	return bad;
})`;

describe.skipIf(!process.env.TEST_BROWSER)('the pages in a browser (needs a build and TEST_BROWSER)', () => {
	let browser: Browser;
	let site: Awaited<ReturnType<typeof openPreview>>;
	let tab: Tab;
	beforeAll(async () => {
		site = await openPreview();
		browser = await openBrowser();
		tab = await browser.tab();
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, 60_000);
	const screen = (width: number, height = 800) => tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
	const media = (...features: [string, string][]) => tab.send('Emulation.setEmulatedMedia', { features: features.map(([name, value]) => ({ name, value })) });
	const style = (css: string) => tab.run(`{ const s = new CSSStyleSheet(); s.replaceSync(${JSON.stringify(css)}); document.adoptedStyleSheets = [s]; }`);
	/** The script has started: the records, the boards and the songs, each if the page has them, show what needs it; elsewhere the steps in place. */
	const started = `(() => { const there = [['[data-records]', '[data-when="on"]'], ['[data-boards]', '[data-when="on"]'], ['[data-songs]', '[data-hear]']].filter(([area]) => document.querySelector(area)); return there.length === 0 ? document.documentElement.dataset.steps !== undefined : there.every(([area, part]) => document.querySelector(area + ' ' + part + ':not([hidden])')); })()`;
	// Wrongly measured before: a talk page has none of these areas, so its script never counted as started.
	const settled = () => tab.until(`!document.querySelector('script[type=module]') || document.querySelector('[data-waystation]') || ${started}`);
	const open = async (address: string) => {
		await tab.open(site.origin + address);
		await settled();
	};

	it('asks nobody for a language: the address of the site leads to the one of the browser', async () => {
		for (const [wanted, to] of [['ja,en;q=0.9', '/ja'], ['pt-PT', '/pt-BR'], ['sv', '/en']] as const) {
			const answer = await fetch(`${site.origin}/`, { redirect: 'manual', headers: { 'accept-language': wanted } });
			expect([answer.status, answer.headers.get('location'), answer.headers.get('cache-control')], wanted).toEqual([302, to, 'no-store']);
		}
	});

	it.each(ADDRESSES)('%s can be read and used on the smallest phone, whatever colours the device is set to, with large letters, and with everything open', async (address) => {
		await screen(320);
		await media(['prefers-color-scheme', 'light']);
		await open(address);
		// The 3D view comes by itself sooner or later, or not at all without a graphics card. Its buttons are always looked at.
		if (await tab.run(`Boolean(document.querySelector('[data-model]'))`)) await openModel(tab);
		const found: Record<string, string[]> = {};
		const look = async (name: string, least = 43.5) => (found[name] = await tab.run<string[]>(`${LOOK}(${least})`));
		await look('light');
		await tab.run(`document.querySelectorAll('details').forEach((d) => (d.open = true))`);
		await look('open');
		await media(['prefers-color-scheme', 'dark']);
		await look('dark');
		// Twice the size of the letters alone, which is more than zooming in.
		await style(':root { font-size: 200% }');
		await look('large letters');
		// The spacing that WCAG 1.4.12 asks a page to bear.
		await style('* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important } p { margin-block-end: 2em !important }');
		// Such a page only has to stay readable: a line can be lower than ours.
		await look('spaced letters', 24);
		await style('');
		await screen(1280);
		await look('desktop');
		expect(Object.entries(found).filter(([, bad]) => bad.length > 0)).toEqual([]);
	}, PATIENCE);

	it.each(['/ja', '/en', '/de'])('%s is in the window of a computer as a whole, and its places open in it and close again', async (address) => {
		await media(['prefers-color-scheme', 'light']);
		await screen(1280, 620);
		await open(address);
		const go = (link: string) => tab.run(`document.querySelector('${link}').click()`);
		const shown = () => tab.run<string[]>(`[...document.querySelectorAll('.place')].filter((e) => e.checkVisibility()).map((e) => e.id)`);
		const said = () => tab.run<string[]>(`[...document.querySelectorAll('.says')].filter((e) => e.checkVisibility()).map((e) => e.id)`);
		const found: Record<string, unknown> = {};
		/** Nothing to scroll, everything to read and to hit, and the words within the window. On a phone the footer is below it. */
		const look = async (name: string) => {
			const bad = await tab.run<string[]>(`${LOOK}(43.5)`);
			const out = await tab.run<string[]>(`[...document.querySelectorAll('.speech, .talk, .back, .ask' + (innerWidth > 1000 ? ', .island > footer' : ''))].filter((e) => e.checkVisibility({ visibilityProperty: true })).flatMap((e) => { const r = e.getBoundingClientRect(); return r.top < 0 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight ? [e.className] : []; })`);
			if (bad.length + out.length > 0) found[name] = [...bad, ...out];
		};
		const answering = await tab.run<number>(`document.querySelectorAll('.place > .talking .choices a').length`);
		expect(answering).toBeGreaterThan(8);
		const places = await tab.run<string[]>(`[...document.querySelectorAll('.place')].map((e) => e.id)`);
		expect(places).toHaveLength(8);
		for (const [width, height] of [[1920, 960], [1366, 620], [1280, 620], [320, 640]] as const) {
			await screen(width, height);
			await look(`${width}: whole`);
			if (width > 1000) expect(await tab.run('[document.documentElement.scrollHeight - innerHeight, scrollY]'), `${width}`).toEqual([0, 0]);
			for (const id of places) {
				await go(`.sign a[href="#${id}"]`);
				await tab.until(`location.hash === '#${id}'`);
				expect(await shown()).toEqual([id]);
				expect(await tab.run(`[...document.querySelectorAll('.sign a, .ask a')].some((e) => e.checkVisibility({ visibilityProperty: true }))`)).toBe(false);
				await look(`${width}: ${id}`);
				// What one can ask a resident who answers, each a step of its own; the others say theirs at the place.
				// Wrongly measured before: a link that counted from the page was compared with a whole address. The sample tells no main story, so that step has no page here.
				const steps = await tab.run<[string, string][]>(`[...document.querySelectorAll('#${id} > .talking .choices a:not([href$="story=main"])')].map((e) => [e.getAttribute('href'), e.pathname + e.search])`);
				for (const [href, step] of steps) {
					await go(`#${id} > .talking .choices a[href="${href}"]`);
					await tab.until(`location.pathname + location.search === '${step}' && Boolean(document.querySelector('#${id} [data-screen]'))`);
					expect(await shown()).toEqual([id]);
					await look(`${width}: ${step}`);
					await tab.run('history.back()');
					await tab.until(`location.hash === '#${id}' && !document.querySelector('[data-screen]')`);
				}
				const asks = await tab.run<string[]>(`[...document.querySelectorAll('#${id} .asks:not(.folk) [data-ask]')].map((e) => e.hash)`);
				for (const ask of asks) {
					await go(`#${id} [data-ask][href="${ask}"]`);
					await tab.until(`location.hash === '${ask}'`);
					expect([await shown(), await said()]).toEqual([[id], [ask.slice(1)]]);
					await look(`${width}: ${ask}`);
				}
				if (id === 'items') {
					// The tiles are there, and then a card is open.
					const tile = "#items [data-pane='list'] .results a";
					await tab.until(`Boolean(document.querySelector(${JSON.stringify(tile)})?.checkVisibility())`);
					await look(`${width}: items, tray`);
					await tab.run(`document.querySelector(${JSON.stringify(tile)}).click()`);
					await tab.until(`Boolean(document.querySelector("#items [data-pane='facts']")?.checkVisibility())`);
					await look(`${width}: items, card`);
					await go('#items [data-back]');
					await tab.until(`!document.querySelector("#items [data-pane='facts']")`);
				}
				if (width > 1000) expect(await tab.run('[document.documentElement.scrollHeight - innerHeight, scrollY]'), `${width} ${id}`).toEqual([0, 0]);
				await go(`#${id} .back`);
				await tab.until(`location.hash === '#island'`);
				expect(await shown()).toEqual([]);
			}
		}
		await go('.sign a[href="#world"]');
		await tab.until(`location.hash === '#world'`);
		await tab.run('history.back()');
		await tab.until(`location.hash === '#island'`);
		expect(await shown()).toEqual([]);
		expect(found).toEqual({});
	}, PATIENCE);

	it.each(['/ja', '/en/items', '/en/items/1', '/ja/items/collection', '/en/guide/quests/83', '/en/search?q=a', '/ja/guide/help', '/en/nowhere'])(
		'the keyboard gets to everything on %s in its order, and shows where it is',
		async (address) => {
			await screen(320, 640);
			await open(address);
			// A box that moves in itself is a stop once the page has measured it.
			await tab.until(`document.fonts.status === 'loaded' && (!('talks' in document.documentElement.dataset) || [...document.querySelectorAll('[data-moves]:not(nav)')].every((box) => !box.checkVisibility() || box.hasAttribute('tabindex')))`);
			const all = await tab.run<number>(`(() => {
				const found = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, summary, [tabindex="0"]')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.disabled && !(e.matches('[role=tab][aria-selected=false]') && e.tabIndex < 0));
				// Of several boxes with one name the keyboard stops at one. Wrongly measured before: all tabs of a row were counted as stops, but Tab stops at the open one and the arrows lead to the others.
				const stops = found.filter((e) => e.type !== 'radio' || e === found.find((o) => o.name === e.name));
				stops.forEach((e, i) => (e.dataset.stop = i));
				return stops.length;
			})()`);
			expect(all).toBeGreaterThan(5);
			const bad: string[] = [];
			for (let i = 0; i < all; i++) {
				await tab.key('Tab');
				const at = await tab.run<{ stop: string | undefined; what: string; mark: boolean; seen: boolean }>(`(() => {
					const e = document.activeElement;
					const r = e.getBoundingClientRect();
					const drawn = e.closest('svg') && e.querySelector('rect');
					const s = getComputedStyle(drawn || e);
					return { stop: e.dataset.stop, what: e.outerHTML.slice(0, 110), mark: drawn ? parseFloat(s.strokeWidth) >= 3 : s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2,
						seen: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth };
				})()`);
				if (at.stop !== String(i)) bad.push(`stop ${i} is ${at.stop}: ${at.what}`);
				if (!at.mark) bad.push(`no mark of the focus: ${at.what}`);
				if (!at.seen) bad.push(`out of view: ${at.what}`);
			}
			expect(bad).toEqual([]);
		},
		PATIENCE
	);

	it.each([['/en', '#site-search'], ['/en/items', '#search-text'], ['/en/search', '#site-search'], ['/en/guide/quests', '#quest-text'], ['/en/guide/crafting', '#filter-text'], ['/en/nowhere', '#site-search']])(
		'a search from %s leads to what was found, and the keyboard goes on from there',
		async (address, field) => {
			await screen(320);
			await open(address);
			await tab.run(`{ const f = document.querySelector('${field}'); f.closest('details')?.setAttribute('open', ''); f.focus(); f.value = 'a'; }`);
			await tab.key('Enter');
			await tab.until(`location.hash === '#found' && document.readyState === 'complete'`);
			await settled();
			const top = () => tab.run<number>(`document.querySelector('#found').getBoundingClientRect().top`);
			await tab.until(`Math.abs(document.querySelector('#found').getBoundingClientRect().top) < innerHeight / 2`);
			expect(Math.abs(await top())).toBeLessThan(400);
			expect(await tab.run(`document.title`)).toMatch(/: a \(\d+/);
			await tab.key('Tab');
			expect(await tab.run(`Boolean(document.querySelector('#found').compareDocumentPosition(document.activeElement) & Node.DOCUMENT_POSITION_FOLLOWING)`)).toBe(true);
		},
		PATIENCE
	);

	it('has a header of one line on a phone, with the search one press away and the records in the menu', async () => {
		const box = (what: string) => tab.run<number[]>(`(() => { const r = document.querySelector('${what}').getBoundingClientRect(); return [r.left, r.right, r.width, r.height].map(Math.round); })()`);
		const press = async (x: number, y: number) => {
			for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
		};
		const middle = (what: string) => tab.run<[number, number]>(`(() => { const r = document.querySelector('${what}').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
		for (const width of [320, 390])
			for (const address of ['/ja', '/ja/items', '/en/items/1', '/de/guide/start', '/ja/items?songs=all', '/en/community/questions', '/zh-Hant/items', '/es-ES/items', '/pt-BR/items', '/en/nowhere']) {
				await screen(width);
				await open(address);
				const at = `${address} ${width}`;
				expect((await box('.shell > header'))[3], at).toBeLessThan(70);
				const field = '.shell > header .search input';
				// A screen that fills the window has the room of the field; then the menu alone leads to the search.
				const fills = await tab.run<boolean>(`document.querySelector('[data-room]') !== null`);
				expect(await tab.run(`document.querySelector('${field}').checkVisibility()`), at).toBe(!fills);
				if (!fills) {
					expect((await box(field))[2], at).toBeLessThan(50);
					await press(...(await middle(field)));
					expect(await tab.run(`document.activeElement === document.querySelector('${field}')`), at).toBe(true);
					expect((await box('.shell > header .search'))[2], at).toBeGreaterThan(width - 45);
					expect((await box('.shell > header'))[3], at).toBeLessThan(70);
				}
				await tab.run(`document.querySelector('.menu').open = true`);
				expect(await tab.run(`document.querySelector('.menu a[href$="/search"]').checkVisibility()`), at).toBe(true);
				expect(await tab.run(`document.querySelector('.menu a[href$="/items/collection"]').checkVisibility()`), at).toBe(true);
			}
		// The button of the field is there while it is open, also for a finger.
		await open('/en/about');
		await press(...(await middle('.shell > header .search input')));
		await tab.run(`document.querySelector('.shell > header .search input').value = 'a'`);
		await press(...(await middle('.shell > header .search button')));
		await tab.until(`location.pathname === '/en/search' && location.search.includes('q=a')`);
	}, PATIENCE);

	it.each(['/en/items', '/ja/items?q=a', '/en/items/1', '/ja/items/collection', '/en/items/studio?for=boards'])('nothing on %s moves when the script starts', async (address) => {
		const fresh = await browser.tab({ apart: true });
		await fresh.send('Page.addScriptToEvaluateOnNewDocument', {
			source: `window.moved = 0; new PerformanceObserver((list) => { for (const e of list.getEntries()) moved += e.value; }).observe({ type: 'layout-shift', buffered: true });`
		});
		// The script comes late, as over a slow connection.
		await fresh.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 200_000, uploadThroughput: 100_000 });
		await fresh.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 2000, deviceScaleFactor: 1, mobile: false });
		await fresh.open(site.origin + address);
		await fresh.until(started);
		await fresh.run(`new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 100))))`);
		expect(await fresh.run<number>('moved')).toBeLessThan(0.02);
		await fresh.close();
	}, PATIENCE);

	it('the room for the script is given back where it cannot work', async () => {
		const without = await browser.tab({ apart: true });
		await without.send('Page.addScriptToEvaluateOnNewDocument', { source: `IDBFactory.prototype.open = () => { throw new DOMException('no', 'SecurityError'); }` });
		await without.open(`${site.origin}/en/items`);
		await without.until(`document.querySelector('[data-part="narrow"]').getBoundingClientRect().height === 0`);
		await without.close();
	}, PATIENCE);
});
