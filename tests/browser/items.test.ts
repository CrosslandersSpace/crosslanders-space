/**
 * The screen of the items in a real browser: the list first, one card beside it, what is mentioned in a small card over it.
 * Presses are those of a real mouse. Runs only with TEST_BROWSER, because it needs the build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import type { WebItem } from '../../src/lib/contracts/web.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import type { AssetSource } from '../../src/lib/server/assets/source.ts';
import { sampleArticleSource } from '../../src/lib/server/editorial/sample.ts';
import { changed, openPage } from '../fixtures/pages.ts';
import { card, openModel } from '../fixtures/drawn.ts';
import { inHalves } from '../fixtures/halves.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
/** One dot, as a picture. */
const DOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
/** The card of an item that costs one thing and some of a group, as the site makes it. The sample has no such price. */
async function priced(pictured: boolean): Promise<string> {
	const given = (value: number) => ({ state: 'given' as const, value });
	const item = (id: string) => ({ state: 'resolved' as const, ref: { type: 'item' as const, id } });
	const reader = changed((copy) => {
		const one = copy.entities.find((e): e is WebItem => e.type === 'item' && e.id === '2')!;
		one.acquisition = [{ method: 'buy', viaKind: 'merchant', via: { state: 'not_given' }, match: 'not_given', level: null, quantity: given(1), costs: [{ kind: 'target', target: item('1'), conditional: false, tags: null, quantity: given(20) }, { kind: 'choice', options: 2, items: [item('1'), item('2')], quantity: given(6) }] }];
	});
	const index = await sampleAssets.index();
	const pictures = Object.fromEntries(['1', '2'].map((id) => [`item|${id}`, [{ file: `${id.padStart(64, 'a')}.webp`, width: 160, height: 160, bytes: 9 }]]));
	const assets = { ...sampleAssets, index: async () => ({ ...index, pictures: pictured ? pictures : {} }) } as unknown as AssetSource;
	return (await openPage('/en/items/2', reader, sampleArticleSource, assets)).html;
}
/** The card of an item with two ways that ask for the same: twelve of whatever fits. */
async function shared(): Promise<string> {
	const given = (value: number) => ({ state: 'given' as const, value });
	const item = (id: string) => ({ state: 'resolved' as const, ref: { type: 'item' as const, id } });
	const reader = changed((copy) => {
		const one = copy.entities.find((e): e is WebItem => e.type === 'item' && e.id === '2')!;
		// The sample has one person, who gives one or two of it.
		const { id } = copy.entities.find((e) => e.type === 'character')!;
		one.acquisition = [1, 2].map((gets) => ({ method: 'buy', viaKind: 'merchant', via: { state: 'resolved', ref: { type: 'character', id } }, match: 'not_given', level: null, quantity: given(gets), costs: [{ kind: 'condition', tags: [{ role: 'all', state: 'resolved', label: 1 }], matches: [item('1'), item('2')], quantity: given(12) }] }));
	});
	const index = await sampleAssets.index();
	const pictures = Object.fromEntries(['1', '2'].map((id) => [`item|${id}`, [{ file: `${id.padStart(64, 'a')}.webp`, width: 160, height: 160, bytes: 9 }]]));
	return (await openPage('/en/items/2', reader, sampleArticleSource, { ...sampleAssets, index: async () => ({ ...index, pictures }) } as unknown as AssetSource)).html;
}
/** The card of a plant that likes what item 2 is, as the site makes it. The sample has no plant. */
async function planted(): Promise<string> {
	const reader = changed((copy) => {
		const one = copy.entities.find((e): e is WebItem => e.type === 'item' && e.id === '1')!;
		one.plant = { highest: 3, likes: [{ tags: [{ role: 'all', state: 'resolved', label: 1 }], examples: [{ state: 'resolved', ref: { type: 'item', id: '2' } }] }] };
	});
	return (await openPage('/en/items/1', reader, sampleArticleSource, sampleAssets)).html;
}
/** The thing with several looks, as the site makes it: `grades` of an invented item without a model. Each picture is a dot. */
async function graded(locale: string, grades: string[]): Promise<string> {
	const index = await sampleAssets.index();
	const pictures = { 'item|1': grades.map((rarity, i) => ({ file: `${i + 1}`.repeat(64), media: 'image/webp', width: 1024, height: 1024, bytes: 9, variant: rarity === 'lunker' ? 7 : i + 1, rarity })) };
	const assets = { ...sampleAssets, index: async () => ({ ...index, pictures }) } as unknown as AssetSource;
	const { html } = await openPage(`/${locale}/items/1`, undefined, sampleArticleSource, assets);
	return html.replace(/src="[^"]*?(\d)\1{63}\.webp"/g, (_, n) => `src="${DOT}#${n}"`);
}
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

	const visit = async (path: string, [, width, height]: Size, script = true, before = '', origin = site.origin) => {
		const tab = await browser.tab({ apart: true, script });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 800 });
		// What moves without the reader is counted from the first moment on.
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.moved = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.moved += e.value; }).observe({ type: 'layout-shift', buffered: true });` });
		// The thing in the middle comes by itself there; starts.test.ts has the other machines.
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `${before};${card(true)}` });
		await tab.open(origin + path);
		await tab.until(`document.readyState === 'complete'`);
		return tab;
	};
	/** In the middle of what is in sight of it. */
	const press = async (tab: Tab, what: string) => {
		await tab.until(`${seen(what)} && ${still}`);
		const [x, y] = await tab.run<[number, number]>(`((e) => { e.scrollIntoView({ block: 'nearest', behavior: 'instant' }); const r = e.getClientRects()[0]; return [r.x + r.width / 2, r.y + r.height / 2]; })(${q(what)})`);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
	};
	/** In place of the card of the sample. The styles are those of the site. */
	const put = async (tab: Tab, html: string) => {
		await tab.run(`((html) => { const now = document.importNode(new DOMParser().parseFromString(html, 'text/html').querySelector(${JSON.stringify("[data-pane='facts']")}), true); document.querySelector(${JSON.stringify(FACTS)}).replaceWith(now); document.dispatchEvent(new CustomEvent('screen-in', { detail: [now] })); })(${JSON.stringify(html)})`);
	};
	const THING = `[data-screen] > [data-pane='thing']`;
	const putThing = (tab: Tab, html: string) =>
		tab.run(`((html) => document.querySelector(${JSON.stringify(THING)}).replaceWith(document.importNode(new DOMParser().parseFromString(html, 'text/html').querySelector("[data-pane='thing']"), true)))(${JSON.stringify(html)})`);
	/** The large pictures that one sees, and the names. */
	const looksNow = (tab: Tab) =>
		tab.run(`((all) => [all('.still').filter((e) => e.checkVisibility()).map((e) => e.src.split('#')[1]), all('.name').filter((e) => getComputedStyle(e).clipPath === 'none').map((e) => e.textContent)])((what) => [...document.querySelectorAll(${JSON.stringify(THING)} + ' ' + what)])`.replace(`${JSON.stringify(THING)} + ' ' + what`, `${JSON.stringify(`${THING} `)} + what`));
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
	it.each([['/en/items', '<div class="later'], ['/en/items/2', `data-pane="list"`], ['/en/items/2', 'class="search compact'], ['/en/items?dye=1', 'id="found"'], ['/en/items?dye=1', 'class="search compact']])('%s: nothing moves when the page comes in two parts', { timeout: PATIENCE }, async (path, cut) => {
		const slow = await inHalves(site.origin, path, cut);
		const tab = await visit(path, WIDE, true, '', slow.origin);
		await tab.until(`!!${q(FACTS)} && ${still}`);
		expect(slow.halves()).toBeGreaterThan(0);
		expect(await tab.run<number>('moved')).toBeLessThan(0.01);
		await tab.close();
		await slow.close();
	});
	it('the tabs of the card are as wide as they stay, on a phone too', { timeout: PATIENCE }, async () => {
		const slow = await inHalves(site.origin, '/en/items/2', ' data-tab="', { last: true, pause: 300 });
		const tab = await visit('/en/items/2', PHONE, true, `window.tabs = 0; new PerformanceObserver((l) => l.getEntries().forEach((e) => (tabs += e.sources.filter((s) => s.node?.parentElement?.closest('[data-tabs] > nav')).length))).observe({ type: 'layout-shift', buffered: true })`, slow.origin);
		await tab.until(`${seen(`${FACTS} [role="tab"]`)} && ${still}`);
		expect(slow.halves()).toBeGreaterThan(0);
		expect(await tab.run('tabs')).toBe(0);
		await tab.close();
		await slow.close();
	});
	it.each([WIDE, PHONE])('the way back to a search covers nothing of the list, on %s', { timeout: PATIENCE }, async (...size) => {
		const tab = await visit('/en/items/2?from=search%3Fq%3Dreed', size);
		await tab.until(seen(FACTS));
		const under = `((back) => [...document.querySelectorAll('.shell > header a, h1, h2, input, button')].filter((e) => e.checkVisibility() && !e.closest('[popover]')).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.right > back.left && r.left < back.right && r.bottom > back.top && r.top < back.bottom; }).map((e) => e.outerHTML.slice(0, 90)))(${q('[data-back]')}.getBoundingClientRect())`;
		expect(await tab.run(seen('[data-back]'))).toBe(true);
		expect(await tab.run(under)).toEqual([]);
		await tab.close();
	});
	it('the page says before its first part whether it fills the window', { timeout: PATIENCE }, async () => {
		const pages = ['items', 'items/2', 'items/studio', 'items/studio?for=outfit', 'search', 'songs', 'world', 'guide', 'questions', 'people', 'collection', 'outfits', 'rights', 'about', '', 'items/999999', 'nothing/here'];
		const said = await Promise.all(pages.map(async (path) => {
			const answer = await fetch(`${site.origin}/en/${path}`, { headers: { accept: 'text/html' } });
			const html = await answer.text();
			const shell = / class="(shell[^"]*)"/.exec(html)![1]!.split(' ');
			return { path, wrong: !answer.ok, room: shell.includes('room'), fills: /<html[^>]* data-fills/.test(html), island: shell.includes('island'), there: /<[^>]* data-room[ >=]/.test(html), screen: /<[^>]* data-screen=/.test(html), searched: /<header class="[^"]*searched/.test(html), search: html.includes('class="search compact') };
		}));
		expect(said.filter((p) => (p.room && !p.there) || (p.screen && !p.room))).toEqual([]);
		expect(said.filter((p) => p.fills !== (p.room || p.island) || p.searched !== p.search)).toEqual([]);
		expect(said.filter((p) => p.wrong).map((p) => [p.path, p.fills])).toEqual(expect.arrayContaining([['items/999999', false], ['nothing/here', false]]));
		expect(said.filter((p) => p.room).map((p) => p.path)).toEqual(expect.arrayContaining(['items', 'items/2', 'search']));
	});
	it.each([WIDE, PHONE])('from a dye to what takes it, in the small card and in the list, on %s', { timeout: PATIENCE }, async (...size) => {
		const tab = await visit('/en/items/1', size);
		await press(tab, `${FACTS} [href='#tab-use']`);
		await press(tab, '#part-takers-all [data-mention]');
		await tab.until(seen(`${CARD} [data-card]`));
		expect(await tab.run('location.pathname')).toBe('/en/items/1');
		await tab.open(`${site.origin}/en/items?dye=1`);
		await tab.until(seen(TILE));
		expect(await tab.run(`[...document.querySelectorAll(${JSON.stringify(TILE)})].map((a) => a.pathname)`)).toEqual(['/en/items/2']);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});
	it.each([WIDE, PHONE])('on what a dye is shown stands below the picture, on one line and over no button, on %s', { timeout: PATIENCE }, async (...size) => {
		const tab = await visit('/en/items/2', size);
		await openModel(tab);
		// No invented dye has a sample: the line is put there as the page of one writes it, which has no cells, no switch and no other dye to choose.
		await tab.run(`document.querySelectorAll('.look :is([data-part="cells"], [data-part="lamp"], [data-dye-open])').forEach((e) => e.remove())`);
		await tab.run(`((look) => look.insertAdjacentHTML('beforeend', '<p class="on ' + [...look.classList].find((c) => c.startsWith('svelte-')) + '">On: A quite usual name</p>'))(document.querySelector('.look'))`);
		const [on, others] = await tab.run<[DOMRect, DOMRect[]]>(`((box) => [box(document.querySelector('.look .on')), [...document.querySelectorAll('.look canvas, .look .bar button, .look .bar summary')].filter((e) => e.checkVisibility()).map(box)])((e) => e.getBoundingClientRect().toJSON())`);
		expect(on.height).toBeGreaterThan(10);
		expect(on.height).toBeLessThan(35);
		expect(others.length).toBeGreaterThan(1);
		expect(others.filter((o) => o.left < on.right && o.right > on.left && o.top < on.bottom && o.bottom > on.top)).toEqual([]);
		await tab.close();
	});
	it('on a phone nothing is open at first, and nothing of an item is asked for', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/items', PHONE);
		await new Promise((done) => setTimeout(done, 3000));
		expect(await tab.run(`[!!${q(FACTS)}, ${seen('[data-later]')}, ${seen(LIST)}]`)).toEqual([false, false, true]);
		expect(asked(tab, /\/(items|card)\/\d/)).toEqual([]);
		await tab.close();
	});
	it.each([WIDE, PHONE])('a name on a tile has up to four lines if it needs them, and no more room if it does not, on %s', { timeout: PATIENCE }, async (...size) => {
		const tab = await visit('/en/items', size as unknown as typeof WIDE);
		/** How much of it is hidden, and how high the name is. */
		const named = (...lines: string[]) => tab.run<[number, number]>(`((a) => { a.innerHTML = ${JSON.stringify(lines.join('<br>'))}; return [a.scrollHeight - a.clientHeight, a.clientHeight]; })(document.querySelector('[data-look=tiles] > li > a'))`);
		const [none, one] = await named('Tree');
		expect(none).toBe(0);
		expect(await named('Old', 'tree')).toEqual([0, one]);
		const [hidden, three] = await named('Very', 'old', 'tree');
		expect(hidden).toBe(0);
		expect(three).toBeGreaterThan(one);
		const [end, four] = await named('Very', 'very', 'old', 'tree');
		expect(end).toBe(0);
		expect(four).toBeGreaterThan(three);
		expect((await named('Very', 'very', 'very', 'old', 'tree'))[1]).toBe(four);
		await tab.close();
	});
	it.each([WIDE, PHONE])('the pictures of the list are as large as one chose, also in a new page, on %s', { timeout: PATIENCE }, async (...size) => {
		const tab = await visit('/en/items', size as unknown as typeof WIDE);
		const FIELD = '[data-tile-size]';
		const width = () => tab.run<number>(`Math.round(document.querySelector('[data-look=tiles] > li').getBoundingClientRect().width)`);
		const usual = await width();
		await press(tab, '[popovertarget="narrow"]');
		await tab.until(seen(FIELD));
		const choose = (value: string) => tab.run(`((s) => { s.value = '${value}'; s.dispatchEvent(new Event('change', { bubbles: true })); })(${q(FIELD)})`);
		await choose('small');
		const small = await width();
		expect(small).toBeLessThan(usual);
		await choose('large');
		const large = await width();
		expect(large).toBeGreaterThan(usual);
		await tab.open(await tab.run<string>('location.href'));
		await tab.until(`document.readyState === 'complete' && ${q(FIELD)}.value === 'large'`);
		expect(await width()).toBe(large);
		expect(await tab.run('document.documentElement.scrollWidth <= innerWidth')).toBe(true);
		// It is no condition of the search.
		expect(await tab.run(`[...new FormData(${q('#item-search')}).keys()].join()`)).not.toContain('size');
		await choose('');
		expect([await width(), await tab.run('localStorage.length')]).toEqual([usual, 0]);
	});

	it('without a script the list has the whole width, and its tiles are links', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/items', WIDE, false);
		const [list, window, tiles] = await tab.run<[number, number, number]>(`[${q(LIST)}.getBoundingClientRect().width, innerWidth, document.querySelectorAll(${JSON.stringify(TILE)}).length]`);
		expect(list).toBeGreaterThan(window * 0.8);
		expect(tiles).toBeGreaterThan(0);
		await tab.close();
	});

	describe.each([WIDE, PHONE])('on %s', (...size) => {
		it.each([true, false])('each grade of a thing is a small picture that brings its large one, with the mouse and the keyboard (script: %s)', { timeout: PATIENCE }, async (script) => {
			const tab = await visit('/en/items/1', size, script);
			await putThing(tab, await graded('en', ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'lunker']));
			const away = () => tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
			await away();
			expect(await looksNow(tab)).toEqual([['1'], []]);
			// All in sight, none smaller than a finger, all below the thing.
			const [wide, , sizes, low, bottom] = await tab.run<[number, number, [number, number, number, number][], number, number]>(`[${q(THING)}.getBoundingClientRect().width, 0, [...document.querySelectorAll('[data-looks] label')].map((e) => ((r) => [r.width, r.height, r.x, r.right])(e.getBoundingClientRect())), ${q('[data-looks]')}.getBoundingClientRect().top, ${q('[data-looks] .still')}.getBoundingClientRect().bottom]`);
			expect(sizes).toHaveLength(7);
			for (const [w, h, from, to] of sizes) expect([w >= 44, h >= 44, from >= 0, to <= size[1], wide > 0]).toEqual([true, true, true, true, true]);
			expect(low).toBeGreaterThanOrEqual(bottom - 1);
			await press(tab, '[data-looks] .one:nth-of-type(7) label');
			expect(await looksNow(tab)).toEqual([['7'], ['Lunker']]);
			await away();
			expect((await looksNow(tab) as unknown[])[0]).toEqual(['7']);
			// The arrows go from one to the next, and round.
			for (const [key, look, name] of [['ArrowRight', '1', 'Common'], ['ArrowRight', '2', 'Uncommon'], ['ArrowLeft', '1', 'Common']] as const) {
				await tab.key(key);
				expect(await looksNow(tab)).toEqual([[look], [name]]);
			}
			expect(await tab.run(`[...document.querySelectorAll('[data-looks] input')].map((e) => e.labels[0].textContent.trim())`)).toEqual(['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic', 'Lunker']);
			expect(await tab.run('document.documentElement.scrollWidth <= innerWidth')).toBe(true);
			await tab.close();
		});
		it('of a thing whose usual look is not known the rare one stands there with its name', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items/1', size);
			await putThing(tab, await graded('ja', ['lunker']));
			expect(await looksNow(tab)).toEqual([['1'], ['大物']]);
			await tab.close();
		});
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
		describe.each([['a picture', true], ['no picture', false]] as const)('a cost with %s', (_, pictured) => {
			it('is a sign or a word with its number, opens on the same screen, and closes in three ways', { timeout: PATIENCE }, async () => {
				const tab = await visit('/en/items/2', size);
				await tab.until(seen(`${FACTS} h1`));
				await put(tab, await priced(pictured));
				const mention = `${FACTS} .foot a[data-mention]`;
				await tab.until(seen(mention));
				expect(await tab.run(`[!!${q(`${mention} img`)}, getComputedStyle(${q(mention)}).textDecorationLine, ${q(mention)}.textContent.replace(/\\s+/g, ' ').trim().endsWith(' 20')]`)).toEqual([pictured, 'none', true]);
				// What joins two prices is a plain word: another part of the page once made a small round field of it.
				expect(await tab.run(`((s) => [s.backgroundColor, s.borderRadius])(getComputedStyle(${q(`${FACTS} .foot .joint`)}))`)).toEqual(['rgba(0, 0, 0, 0)', '0px']);
				// The name is there for a mouse and for the keyboard; without a picture always.
				const named = `getComputedStyle(${q(`${mention} .name`)}).clipPath === 'none'`;
				expect(await tab.run(named)).toBe(!pictured);
				await tab.run(`${q(mention)}.focus({ focusVisible: true })`);
				expect(await tab.run(named)).toBe(true);
				await tab.run('document.activeElement.blur()');
				if (pictured) {
					// A picture that comes late takes the room that is kept for it.
					const boxes = `JSON.stringify([...document.querySelectorAll(${JSON.stringify(`${FACTS} .foot, ${FACTS} .foot *`)})].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }))`;
					const before = await tab.run(boxes);
					await tab.run(`(async () => { for (const i of document.querySelectorAll('a[data-mention] img')) { i.loading = 'eager'; i.src = ${JSON.stringify(DOT)}; await i.decode(); } })()`);
					expect(await tab.run(boxes)).toBe(before);
				}
				expect(asked(tab, /\/card\//)).toEqual([]);
				const place = await tab.run<string>('location.href');
				await press(tab, mention);
				await tab.until(seen(`${CARD} h2`));
				expect(await tab.run('location.href')).toBe(place);
				expect(asked(tab, /\/card\//)).toHaveLength(1);
				expect(await tab.run(`((r) => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight)(${q(CARD)}.getBoundingClientRect())`)).toBe(true);
				// Escape, and the focus is where it was.
				await tab.key('Escape');
				await tab.until(`!${seen(CARD)}`);
				expect(await tab.run(`document.activeElement === ${q(mention)}`)).toBe(true);
				// By the keyboard, and closed by a press beside it.
				await tab.key('Enter');
				await tab.until(seen(`${CARD} h2`));
				for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x: 3, y: 3, button: 'left', clickCount: 1 });
				await tab.until(`!${seen(CARD)}`);
				// The cross.
				await press(tab, mention);
				await tab.until(seen(`${CARD} h2`));
				await press(tab, `${CARD} [data-card-close]`);
				await tab.until(`!${seen(CARD)}`);
				expect(await tab.run('location.href')).toBe(place);
				await tab.close();
			});
			it('of a group says what belongs to it, and one of them opens in the same card with a way back', { timeout: PATIENCE }, async () => {
				const tab = await visit('/en/items/2', size);
				await tab.until(seen(`${FACTS} h1`));
				await put(tab, await priced(pictured));
				const group = `${FACTS} .foot summary[data-group]`;
				await tab.until(seen(group));
				expect(await tab.run(`!!${q(`${group} img`)}`)).toBe(pictured);
				await press(tab, group);
				const name = `${q(`${CARD} [data-card-name]`)}?.textContent.trim()`;
				await tab.until(seen(`${CARD} [data-card-name]`));
				const outer = await tab.run<string>(name);
				await press(tab, `${CARD} a[data-mention]`);
				await tab.until(`${name} && ${name} !== ${JSON.stringify(outer)}`);
				expect(await tab.run(`document.querySelectorAll(${JSON.stringify(CARD)}).length`)).toBe(1);
				await press(tab, `${CARD} [data-card-back]`);
				await tab.until(`${name} === ${JSON.stringify(outer)}`);
				await tab.close();
			});
		});
		it('the name over a picture stays in its panel at every edge and scrolls nothing sideways, with the mouse and the keyboard', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items/2', size);
			await tab.until(seen(`${FACTS} h1`));
			await put(tab, await priced(true));
			// Rows full of them, from one edge to the other, the first at the very top; the names are long. Those of the price stand in the foot.
			await tab.run(`((moves, all) => { const row = document.createElement('div'); row.dataset.rows = ''; row.style.cssText = 'display:flex;flex-wrap:wrap'; for (let i = 0; i < 24; i++) row.append(all[i % 2].cloneNode(true)); moves.prepend(row); document.querySelectorAll('[data-pane="facts"] [data-bubble]').forEach((e) => { e.textContent = 'The young plant of a bunny cactus'; }); })(${q(`${FACTS} [data-moves]`)}, [${q(`${FACTS} .foot a[data-mention]`)}, ${q(`${FACTS} .foot details`)}])`);
			const marks = `[...document.querySelectorAll('[data-pane="facts"] :is([data-rows], .foot) :is(a[data-mention], summary[data-group])')].filter((e) => !e.closest('[data-card]'))`;
			const many = await tab.run<number>(`${marks}.length`);
			expect(many).toBeGreaterThan(24);
			/** Seen, in the part that would cut it, and that part no wider than it is. */
			const inside = (i: number) =>
				tab.run(`((mark) => { const name = mark.querySelector('[data-bubble]'); let part = mark.parentElement; while (getComputedStyle(part).overflowY === 'visible') part = part.parentElement; const [n, p] = [name, part].map((e) => e.getBoundingClientRect()); return [getComputedStyle(name).clipPath, n.width > 60, n.left >= p.left - 0.5, n.right <= p.left + part.clientWidth + 0.5, n.top >= p.top - 0.5, n.bottom <= p.bottom + 0.5, part.scrollWidth - part.clientWidth, part.scrollLeft]; })(${marks}[${i}])`);
			const good = ['none', true, true, true, true, true, 0, 0];
			for (let i = 0; i < many; i++) {
				const [x, y] = await tab.run<[number, number]>(`((e) => { e.scrollIntoView({ block: 'nearest', behavior: 'instant' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })(${marks}[${i}])`);
				await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
				expect([i, await inside(i)]).toEqual([i, good]);
			}
			await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
			for (let i = 0; i < many; i++) {
				await tab.run(`${marks}[${i}].focus({ focusVisible: true })`);
				expect([i, await inside(i)]).toEqual([i, good]);
			}
			await tab.close();
		});
		it('what fits a condition stands among the ways as pictures with one number, and each of them opens all that fit', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items/2', size);
			await tab.until(seen(`${FACTS} h1`));
			await put(tab, await shared());
			await press(tab, `${FACTS} [href='#tab-get']`);
			const [first, second] = [`${FACTS} #list-1 > summary`, `${FACTS} a[href='#list-1'][data-group]`];
			for (const mark of [first, second]) {
				await tab.until(seen(mark));
				expect(await tab.run(`[${q(mark)}.querySelectorAll('img').length, ${q(mark)}.querySelector('b').textContent.trim()]`)).toEqual([2, '×12']);
				await press(tab, mark);
				await tab.until(seen(`${CARD} [data-card-name]`));
				expect(await tab.run(`[...document.querySelectorAll('${CARD} a[data-mention]')].map((a) => a.pathname)`)).toEqual(['/en/items/1', '/en/items/2']);
				expect(await tab.run('location.pathname + location.hash')).not.toContain('list-1');
				await press(tab, `${CARD} [data-card-close]`);
				await tab.until(`!${seen(CARD)}`);
			}
			await tab.close();
		});
		it('the price of a thing whose name one knows is there after typing it and one press', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items', size);
			await press(tab, '#search-text');
			await tab.send('Input.insertText', { text: 'lantern' });
			await press(tab, '#item-search .words button');
			await tab.until(`location.search.includes('q=lantern') && ${seen(TILE)}`);
			// While the browser shows a change from page to page it takes no press, and on a slow machine that lasts.
			expect(await tab.run(`[...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => /@view-transition/.test(r.cssText)).length`)).toBe(0);
			await press(tab, TILE);
			await tab.until(seen(`${FACTS} .foot .price`));
			expect(await tab.run(`((r) => r.top >= 0 && r.bottom <= innerHeight + 1)(${q(`${FACTS} .foot .price`)}.getBoundingClientRect())`)).toBe(true);
			await tab.close();
		});
		it('the list answers while one types: the field, the focus and what is typed stay, and the whole search is one step back', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items', size);
			await press(tab, '#search-text');
			const all = await tab.run<number>(`document.querySelectorAll(${JSON.stringify(TILE)}).length`);
			await tab.run(`void (window.field = ${q('#search-text')}, window.entries = history.length)`);
			const kept = `document.activeElement === window.field && window.field.isConnected`;
			await tab.send('Input.insertText', { text: 'lan' });
			await tab.until(`location.search === '?q=lan' && ${kept}`);
			await tab.send('Input.insertText', { text: 'tern' });
			await tab.until(`location.search === '?q=lantern' && ${kept} && ${seen(TILE)}`);
			expect(await tab.run<number>(`document.querySelectorAll(${JSON.stringify(TILE)}).length`)).toBeLessThan(all);
			expect(await tab.run(`[window.field.value, history.length - window.entries, document.querySelector('body > [role=status].raw').textContent === ${q('#found')}.textContent]`)).toEqual(['lantern', 1, true]);
			// The other conditions belong to the field that stayed.
			expect(await tab.run(`${q('#search-method')}.form === window.field.form`)).toBe(true);
			// Nothing with this name: the same field, and from there back to something.
			await tab.send('Input.insertText', { text: 'zzz' });
			await tab.until(`location.search === '?q=lanternzzz' && ${kept} && !${q(TILE)}`);
			for (let i = 0; i < 3; i++) for (const type of ['rawKeyDown', 'keyUp']) await tab.send('Input.dispatchKeyEvent', { type, key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
			await tab.until(`location.search === '?q=lantern' && ${kept} && ${seen(TILE)}`);
			await press(tab, TILE);
			await tab.until(seen(`${FACTS} .foot .price`));
			await tab.run('history.back()');
			await tab.until(`location.search === '?q=lantern' && ${q('#search-text')}.value === 'lantern' && ${seen(TILE)}`);
			await tab.run('history.back()');
			await tab.until(`location.search === '' && ${q('#search-text')}.value === '' && document.querySelectorAll(${JSON.stringify(TILE)}).length === ${all}`);
			await tab.close();
		});
		it('a word that is still being put together, as in Japanese, is answered and not disturbed', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items', size);
			await press(tab, '#search-text');
			await tab.run(`void (window.field = ${q('#search-text')}, window.ends = 0, window.field.addEventListener('compositionend', () => window.ends++))`);
			await tab.send('Input.imeSetComposition', { text: 'lante', selectionStart: 5, selectionEnd: 5 });
			await tab.until(`location.search === '?q=lante' && ${seen(TILE)}`);
			await tab.send('Input.imeSetComposition', { text: 'lantern', selectionStart: 7, selectionEnd: 7 });
			await tab.until(`location.search === '?q=lantern'`);
			expect(await tab.run('[window.ends, document.activeElement === window.field, window.field.value]')).toEqual([0, true, 'lantern']);
			await tab.close();
		});
		it('all that belong to a tag of the card are listed after one press', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items/2', size);
			await press(tab, `${FACTS} a[data-rarity], ${FACTS} a[href*="category="]`);
			await tab.until(`location.search.includes('category=') && ${seen(TILE)}`);
			await tab.close();
		});
		it('from what a plant likes one press leads to all that are so, on the same screen, and the back of the browser to the plant', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items/1', size);
			await tab.until(seen(`${FACTS} h1`));
			await put(tab, await planted());
			await press(tab, `${FACTS} a[data-tab="place"]`);
			const liked = `${FACTS} [data-tab-body="place"] .plant .kinds`;
			// One of them opens in the small card.
			const place = await tab.run<string>('location.href');
			await press(tab, `${liked} a[data-mention]`);
			await tab.until(seen(`${CARD} h2`));
			expect(await tab.run('location.href')).toBe(place);
			await tab.key('Escape');
			await tab.until(`!${seen(CARD)}`);
			await tab.run('window.same = true');
			await press(tab, `${liked} a[href*="category="]`);
			await tab.until(`location.pathname === '/en/items' && location.search.startsWith('?category=') && ${seen(TILE)}`);
			expect(await tab.run(`[window.same, [...document.querySelectorAll(${JSON.stringify(TILE)})].map((a) => a.getAttribute('href').split('?')[0])]`)).toEqual([true, ['/en/items/2']]);
			await tab.run('history.back()');
			await tab.until(`location.href === ${JSON.stringify(place)} && ${seen(`${FACTS} h1`)}`);
			expect(await tab.run('window.same')).toBe(true);
			await tab.close();
		});
		it('with the dyes open one press changes the colour, says what the dye costs, and closes nothing', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items/2', size);
			await openModel(tab);
			await press(tab, '[data-dye-open]');
			const dye = '[data-dye-tiles] a[data-dye]';
			await tab.until(seen(dye));
			const place = await tab.run<string>('location.href');
			await press(tab, dye);
			await tab.until(`${q(dye)}.getAttribute('aria-pressed') === 'true' && ${seen('[data-dye-cost] [data-card]')}`);
			expect(await tab.run(`[...document.querySelectorAll('select[data-place]')].some((c) => c.value === ${q(dye)}.dataset.dye)`)).toBe(true);
			expect(await tab.run(`[location.href, ${seen(dye)}, ${seen('[data-model] canvas')}]`)).toEqual([place, true, true]);
			expect(await tab.run('document.documentElement.scrollWidth <= innerWidth')).toBe(true);
			// The price stays, the page does not move, and the rare choices stay away until they are asked for, and then lie over no dye.
			expect(await tab.run(`((r) => r.height > 0 && r.bottom <= innerHeight + 1)(${q(`${FACTS} .foot`)}.getBoundingClientRect())`)).toBe(true);
			// On a phone the foot of the site stands below the screen.
			if (size[1] === WIDE[1]) expect(await tab.run('document.documentElement.scrollHeight <= innerHeight')).toBe(true);
			const lies = `(() => { const end = ${q('[data-dye-box]')}.getBoundingClientRect().top; return [...document.querySelectorAll('[data-model] [data-part="stage"] > *')].some((e) => e.checkVisibility() && e.getBoundingClientRect().bottom > end + 1); })()`;
			expect(await tab.run(lies)).toBe(false);
			await press(tab, '[data-model] .rest summary');
			await tab.until(`${q('[data-model] .rest')}.open`);
			expect(await tab.run(lies)).toBe(false);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		});
		it('the thing is put away when the reader goes on, and drawn again when they come back', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items', size, true, `(() => {
				const real = HTMLCanvasElement.prototype.getContext;
				window.drawn = new Set();
				HTMLCanvasElement.prototype.getContext = function (...asked) {
					const context = real.apply(this, asked);
					if (context instanceof WebGL2RenderingContext) window.drawn.add(context);
					return context;
				};
			})()`);
			const tile = (id: string) => `${TILE}[href^="/en/items/${id}"]`;
			const alive = '[...window.drawn].filter((c) => !c.isContextLost()).length';
			const shown = `(${q('[data-model] canvas')}?.checkVisibility() && 'shown' in ${q('[data-model] canvas')}.dataset)`;
			const around = `[...document.querySelectorAll('.shell > header a[href], .shell > footer a[href]')].filter((a) => !a.closest('ul')).map((a) => a.href)`;
			const led = await tab.run<string[]>(around);
			expect(led.length).toBeGreaterThan(2);
			await press(tab, tile('2'));
			for (let times = 0; times < 2; times++) {
				await tab.until(shown);
				expect(await tab.run(alive)).toBe(1);
				if (size[1] === PHONE[1]) await press(tab, '[data-back]');
				await press(tab, tile('1'));
				await tab.until(`location.pathname === '/en/items/1' && !document.querySelector('[data-model]')`);
				// Else it would go on drawing where nobody sees it.
				await tab.until(`${alive} === 0`);
				if (size[1] === PHONE[1]) await press(tab, '[data-back]');
				await press(tab, tile('2'));
			}
			await tab.until(shown);
			// The address has changed under the links around it, and they lead where they did.
			expect(await tab.run(around)).toEqual(led);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		});
		if (size === WIDE)
			it('of three things chosen quickly only the last is drawn, and one that is on its way does not come over the next', { timeout: PATIENCE }, async () => {
				// The sample has one model. Here three tiles have it, each with a file of its own, and the first answer takes long.
				const tab = await visit('/en/items', size, true, `(() => {
					const context = HTMLCanvasElement.prototype.getContext;
					const all = new Set();
					window.most = 0;
					HTMLCanvasElement.prototype.getContext = function (...asked) {
						const made = context.apply(this, asked);
						if (made instanceof WebGL2RenderingContext) all.add(made);
						window.most = Math.max(window.most, [...all].filter((c) => !c.isContextLost()).length);
						return made;
					};
					const real = fetch;
					window.models = [];
					window.fetch = async (what, how) => {
						const [, kind, id] = /\\/en\\/(items|models)\\/(\\d+)(?:\\?|$)/.exec(String(what)) ?? [];
						if (!kind) return real(what, how);
						if (kind === 'items') {
							const answer = await real(String(what).replace(/items\\/\\d+/, 'items/2'), how);
							const html = (await answer.text()).replaceAll('/models/2"', '/models/' + id + '"').replaceAll('data-look-of="2"', 'data-look-of="' + id + '"').replace(/(data-pane="(?:facts|thing)" data-key=")/g, '$1' + id + '-');
							return Object.defineProperty(new Response(html, { headers: { 'content-type': 'text/html' } }), 'url', { value: new URL(String(what), location.href).href });
						}
						window.models.push(id);
						const shown = await (await real('/en/models/2', how)).json();
						for (const m of shown.models) m.path += '?of=' + id;
						if (window.slow) await new Promise((done) => (window.go = done));
						return new Response(JSON.stringify(shown));
					};
				})()`);
				await tab.until(seen(`${FACTS} h2`));
				const tiles = await tab.run<{ id: string; x: number; y: number }[]>(`[...document.querySelectorAll(${JSON.stringify(TILE)})].slice(1).map((a) => { const r = a.getClientRects()[0]; return { id: /items\\/(\\d+)/.exec(a.getAttribute('href'))[1], x: r.x + r.width / 2, y: r.y + r.height / 2 }; }).filter(({ y }) => y < innerHeight - 60).slice(0, 4)`);
				expect(tiles.length).toBe(4);
				const choose = async ({ x, y }: { x: number; y: number }) => {
					for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
				};
				const canvas = q('[data-model] canvas');
				const shows = (id: string) => `location.pathname === '/en/items/${id}' && ${q('[data-model]')}?.dataset.model === '/en/models/${id}' && ${canvas}?.checkVisibility() && 'shown' in ${canvas}.dataset`;
				const files = () => [...new Set(tab.sent.flatMap((r) => new URL(r.url).searchParams.getAll('of')))];
				await tab.until(`!${q('[data-model]')} || 'shown' in (${canvas}?.dataset ?? {})`);
				await tab.run('window.models = []');
				const before = files();
				const [a, b, c, d] = tiles as [typeof tiles[0], typeof tiles[0], typeof tiles[0], typeof tiles[0]];
				for (const one of [a, b, c]) await choose(one);
				await tab.until(shows(c.id));
				expect(await tab.run('window.models')).toEqual([c.id]);
				expect(files().filter((f) => !before.includes(f))).toEqual([c.id]);
				// The answer for one comes only when the reader has long gone on.
				await tab.run('window.models = []; window.slow = true');
				await choose(a);
				await tab.until(`window.models.length === 1 && Boolean(window.go)`);
				await tab.run('window.slow = false');
				await choose(d);
				await tab.until(shows(d.id));
				await tab.run('window.go()');
				await tab.run('new Promise((done) => setTimeout(done, 500))');
				expect(await tab.run(`[${shows(d.id)}, window.models, window.most, document.querySelectorAll('canvas').length]`)).toEqual([true, [a.id, d.id], 1, 1]);
				expect(files()).not.toContain(a.id);
				expect(tab.complaints).toEqual([]);
				await tab.close();
			});
		it('the next thing comes with its colours closed', { timeout: PATIENCE }, async () => {
			const tab = await visit('/en/items', size);
			const tile = (id: string) => `${TILE}[href^="/en/items/${id}"]`;
			await press(tab, tile('2'));
			await tab.until(`location.pathname === '/en/items/2' && ${seen('[data-model]')}`);
			await openModel(tab);
			await press(tab, '[data-dye-open]');
			await tab.until(`!!document.querySelector('[data-dyeing]')`);
			if (size[1] === PHONE[1]) await press(tab, '[data-back]');
			await press(tab, tile('1'));
			await tab.until(`location.pathname === '/en/items/1' && !document.querySelector('[data-dyeing]') && ${seen(`${FACTS} .moves`)}`);
			await tab.close();
		});
	});
});
