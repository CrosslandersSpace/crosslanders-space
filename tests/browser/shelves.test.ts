/**
 * The places of the songs and of the items on the front page, with the invented records of the sample (`npm run build`).
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';
import { MANY } from '../fixtures/shelves.ts';

const PATIENCE = 120_000;
const { songs: s } = MESSAGES.en;
const hear = `document.querySelector('#songs [data-hear]')`;
const tile = '#items [data-pane="list"] .results a';
const [card, back] = ['#items [data-pane="facts"]', '#items [data-back]'];
const shown = (what: string) => `(document.querySelector('${what}')?.checkVisibility() ?? false)`;
const text = (what: string) => `document.querySelector('${what}').textContent`;
describe.runIf(process.env.TEST_BROWSER)('the shelves of the front page', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);

	const visit = async (path: string, before = '') => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `const Own = AudioContext; window.made = []; window.AudioContext = class extends Own { constructor(...a) { super(...a); made.push(this); } };${before}` });
		await tab.open(site.origin + path);
		return tab;
	};
	const enter = (tab: Tab, id: string) => tab.run(`document.querySelector('.sign a[href="#${id}"]').click()`);

	it('a song is asked for when the place is opened, plays there with one press, and is silent when the reader leaves', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en');
		await tab.until(`document.readyState === 'complete'`);
		await new Promise((done) => setTimeout(done, 500));
		const asked = () => tab.sent.filter((r) => /songs=all|\/songs\/|play-/.test(r.url)).map((r) => new URL(r.url)).map((u) => u.pathname + u.search);
		expect(asked()).toEqual([]);
		await enter(tab, 'songs');
		await tab.until(`${hear} && ${shown('#songs [data-hear]')}`);
		expect(asked()).toEqual(['/en/items?songs=all']);
		expect(await tab.run('made.length')).toBe(0);
		await tab.run(`${hear}.focus()`);
		await tab.key('Enter');
		await tab.until(`Number(document.querySelector('[data-song] [data-part=seek]')?.value) > 0.3`);
		expect(await tab.run(`[${hear}.dataset.playing, ${hear}.getAttribute('aria-label')]`)).toEqual(['true', s.pauseSong.replace('{song}', await tab.run<string>(`${hear}.dataset.name`))]);
		await tab.run(`document.querySelector('#songs .back').click()`);
		await tab.until(`made.every((c) => c.state === 'closed') && !document.querySelector('[data-song]')`);
		// It is asked for once, and can be heard again.
		await enter(tab, 'songs');
		await tab.run(`${hear}.click()`);
		await tab.until(`Number(document.querySelector('[data-song] [data-part=seek]')?.value) > 0.3`);
		expect(asked().filter((p) => p.includes('songs=all'))).toHaveLength(1);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	/** With a real mouse, once the place stands still. */
	const press = async (tab: Tab, what: string) => {
		await tab.until(`document.getAnimations().every((a) => a.playState === 'finished' || a.effect.getTiming().iterations === Infinity)`);
		const [x, y] = await tab.run<[number, number]>(`((r) => [r.x + r.width / 2, r.y + r.height / 2])(document.querySelector('${what}').getBoundingClientRect())`);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
	};

	it('what stands on a shelf is what the mouse hits, not the scene behind it', { timeout: PATIENCE }, async () => {
		for (const [place, what, then] of [
			['songs', '#songs [data-hear]', `${hear}.dataset.playing === 'true'`],
			['items', tile, `/^\\/en\\/items\\/\\d+$/.test(location.pathname)`]
		] as const) {
			const tab = await visit(`/en#${place}`);
			await tab.until(shown(what));
			await press(tab, what);
			await tab.until(then);
			await tab.close();
		}
	});

	it.each([[1366, 650], [390, 760]])('at %i by %i the name of a song opens its card on the same page, with the one player that goes on, and its price', { timeout: PATIENCE }, async (width, height) => {
		const tab = await visit('/en');
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
		await enter(tab, 'songs');
		await tab.until(shown('#songs [data-hear]'));
		await tab.run('window.same = true');
		await press(tab, '#songs [data-hear]');
		await tab.until(`Number(document.querySelector('[data-song] [data-part=seek]')?.value) > 0.3`);
		await tab.run(`window.player = document.querySelector('[data-song]')`);
		await press(tab, '#songs .called a');
		const own = '#songs .tune [data-hear]';
		await tab.until(`${shown(own)} && document.querySelector('${own}').dataset.playing === 'true'`);
		expect(await tab.run(`[location.pathname, location.hash, window.same, made.length, document.querySelectorAll('[data-song]').length, player.isConnected && player.checkVisibility(), document.querySelector('#songs .tune').contains(player), ${shown('#songs [data-pane="facts"] .price')}]`)).toEqual(['/en/items/2', '#songs', true, 1, 1, true, true, true]);
		expect(await tab.run(shown('#songs [data-songs] .results'))).toBe(width > 1000);
		// The tune of the sample is over in seconds: from its beginning, and slowly.
		for (const [name, value] of [['speed', 50], ['seek', 0]]) await tab.run(`((e) => { e.value = ${value}; e.dispatchEvent(new Event('input', { bubbles: true })); })(document.querySelector('#songs :is([data-song], [data-fine]) [data-part=${name}]'))`);
		// The large button is the same as the small one.
		await press(tab, own);
		await tab.until(`document.querySelector('${own}').dataset.playing === 'false'`);
		await press(tab, own);
		await tab.until(`document.querySelector('${own}').dataset.playing === 'true'`);
		// Back on the list it goes on, and leaving the place ends it.
		await press(tab, '#songs [data-back]');
		await tab.until(`!${shown(own)} && player.checkVisibility()`);
		expect(await tab.run(`[made.length, made[0].state, document.querySelector('#songs [data-pane="list"]').contains(player), location.pathname + location.hash]`)).toEqual([1, 'running', true, '/en#songs']);
		await tab.run(`document.querySelector('#songs > .back').click()`);
		await tab.until(`made[0].state === 'closed' && !document.querySelector('[data-song]')`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it.each([[1366, 650], [390, 760]])('at %i by %i a song that plays leaves three rows of the list in sight, and the rest of its player is behind a mark', { timeout: PATIENCE }, async (width, height) => {
		const tab = await visit('/ja#songs', MANY.replace('.repeat(3)', ''));
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
		await tab.until(shown('#songs [data-hear]'));
		await press(tab, '#songs [data-hear]');
		await tab.until(`Number(document.querySelector('[data-song] [data-part=seek]')?.value) > 0.1`);
		const whole = `((box) => [...document.querySelectorAll('#songs [data-keys]')].filter((e) => { const r = e.getBoundingClientRect(); return r.top >= box.top - 1 && r.bottom <= box.bottom + 1; }).length)(document.querySelector('#songs [data-pane=list] [data-moves]').getBoundingClientRect())`;
		expect(await tab.run<number>(whole)).toBeGreaterThanOrEqual(3);
		const seen = async () => Promise.all(['name', 'play', 'seek', 'solo', 'all', 'speed'].map((p) => tab.run<boolean>(`document.querySelector('[data-song] [data-part=${p}]').checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })`)));
		expect(await seen()).toEqual([true, true, true, false, false, false]);
		await press(tab, '[data-song] summary');
		await tab.until(`document.querySelector('[data-song] details').open`);
		expect(await seen()).toEqual([true, true, true, true, true, true]);
		// What it opens stays below the list, and the list is still there.
		expect(await tab.run(`((shelf, bar, rows) => [bar.bottom <= shelf.bottom + 1, rows.height > 50])(...['[data-pane=list]', '[data-pane=list] .foot', '[data-moves]'].map((p) => document.querySelector('#songs ' + p).getBoundingClientRect()))`)).toEqual([true, true]);
		await press(tab, '[data-song] [data-part=all]');
		await tab.until(`document.querySelector('[data-song] [data-part=all]').getAttribute('aria-pressed') === 'true'`);
		// The mark is where it was.
		await tab.run(`document.querySelector('#songs [data-pane=list] .foot').scrollTop = 0`);
		await press(tab, '[data-song] summary');
		await tab.until(`!document.querySelector('[data-song] details').open`);
		await press(tab, '[data-song] [data-part=play]');
		await tab.until(`document.querySelector('[data-song]').dataset.playing === 'false'`);
		await tab.close();
	});

	it('what is typed narrows the songs and leaves the address of the place alone', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en#songs');
		await tab.until(shown('#songs [data-hear]'));
		const type = (words: string) => tab.run(`((e) => { e.value = ${JSON.stringify(words)}; e.dispatchEvent(new Event('input', { bubbles: true })); })(document.querySelector('#songs [data-songs] input[type=search]'))`);
		await type('zzz');
		expect(await tab.run(`[${shown('#songs [data-hear]')}, ${text('#songs [data-part=found]')}, location.hash, location.search]`)).toEqual([false, s.nothing, '#songs', '']);
		await type('');
		expect(await tab.run(shown('#songs [data-hear]'))).toBe(true);
		await tab.close();
	});

	/** What was asked of the site for the place of the items. */
	const asked = (tab: Tab) => tab.sent.map((r) => new URL(r.url)).filter((u) => /^\/en\/items(\/|$)/.test(u.pathname)).map((u) => u.pathname + u.search);
	/** Without the list that the reader came from. */
	const at = (tab: Tab) => tab.run<string>(`location.pathname + location.search.replace(/\\?from=[^&]*$/, '') + location.hash`);

	it('the tiles are asked for when their place is opened; a card and a kind are steps of their own, and back goes the same way', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en');
		await tab.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 650, deviceScaleFactor: 1, mobile: false });
		await tab.until(`document.readyState === 'complete'`);
		await new Promise((done) => setTimeout(done, 500));
		expect(asked(tab)).toEqual([]);
		await enter(tab, 'items');
		await tab.until(shown(tile));
		// Nothing is chosen before the reader does, and the resident says hello.
		await new Promise((done) => setTimeout(done, 2500));
		expect([await at(tab), asked(tab), await tab.run(shown('#items [data-pane="thing"], #items [data-later]')), await tab.run(shown('#items .hi'))]).toEqual(['/en#items', ['/en/items'], false, true]);
		await tab.run('window.same = true');
		const title = await tab.run('document.title');
		const around = `[...document.querySelectorAll('.sign a:not([href^="#"]), a.door, a.site, a.records-link, a.find, footer .links a')].map((a) => a.href)`;
		const led = await tab.run<string[]>(around);
		expect(led.length).toBeGreaterThan(5);

		await press(tab, tile);
		await tab.until(shown(card));
		const thing = await tab.run<string>('location.pathname');
		expect([await at(tab), await tab.run(shown(tile)), await tab.run(shown('#items .hi'))]).toEqual([`${thing}#items`, true, false]);
		expect(thing).toMatch(/^\/en\/items\/\d+$/);
		// The links around it lead where they did before the address changed.
		expect(await tab.run(around)).toEqual(led);
		// One button leads back at a time: this one to the list.
		expect(await tab.run(shown('#items > .back'))).toBe(false);
		await press(tab, back);
		await tab.until(`!${shown(card)}`);
		expect([await at(tab), await tab.run('document.title'), await tab.run('document.activeElement.pathname')]).toEqual(['/en#items', title, thing]);
		await tab.run('history.back()');
		await tab.until(shown(card));
		expect(await at(tab)).toBe(`${thing}#items`);
		await tab.run('history.back()');
		await tab.until(`!${shown(card)}`);
		expect([await at(tab), await tab.run(shown(tile))]).toEqual(['/en#items', true]);

		// First the card closes, then the place.
		await press(tab, tile);
		await tab.until(shown(card));
		await tab.key('Escape');
		await tab.until(`!${shown(card)}`);
		expect(await at(tab)).toBe('/en#items');
		await tab.run(`document.querySelector('#items #kinds a[href*="kind=furniture"]').click()`);
		await tab.until(`location.search === '?kind=furniture'`);
		expect(await at(tab)).toBe('/en/items?kind=furniture#items');
		await new Promise((done) => setTimeout(done, 2500));
		expect(await tab.run(shown(card))).toBe(false);
		await tab.key('Escape');
		await tab.until(`location.hash === '#island'`);
		expect([await at(tab), await tab.run(shown('#items')), await tab.run('Boolean(document.querySelector("[data-screen]"))'), await tab.run('window.same')]).toEqual(['/en#island', false, false, true]);
		// The list is there again without being asked for.
		await enter(tab, 'items');
		await tab.until(shown(tile));
		expect(asked(tab).filter((a) => a === '/en/items')).toHaveLength(1);
		// Another place does not find it.
		await tab.run(`location.hash = 'songs'`);
		await tab.until(shown('#songs [data-hear]'));
		expect(await tab.run('document.querySelectorAll("[data-screen]").length + "" + Boolean(document.querySelector("#items [data-screen]"))')).toBe('1false');
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('a line that is cut without an end does not hold the reader: the browser goes there itself', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en#items', `const ask = window.fetch; window.fetch = (address, more) => /\\/items\\/\\d/.test(address) ? new Promise((_, no) => more.signal.addEventListener('abort', () => no(more.signal.reason))) : ask(address, more);`);
		await tab.until(shown(tile));
		await tab.run('window.same = true');
		await press(tab, tile);
		await tab.until(`document.documentElement.hasAttribute('data-waiting')`);
		await tab.until(`window.same === undefined && ${shown('[data-screen] > [data-pane="facts"]')}`);
		expect(await at(tab)).toMatch(/^\/en\/items\/\d+/);
		await tab.close();
	});

	it('without the script the place of the items is a search and a link to the list', { timeout: PATIENCE }, async () => {
		const html = await (await fetch(site.origin + '/en')).text();
		for (const part of ['action="/en/items#found"', 'href="/en/items"']) expect(html).toContain(part);
		expect(html).not.toContain('data-screen=');
	});

	it('says so when nothing comes, leads to the page all the same, and tries again', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en');
		await tab.send('Network.setBlockedURLs', { urls: ['*/en/items', '*/en/items?songs=all'] });
		await enter(tab, 'songs');
		await tab.until(`${shown('#songs a.door')} && !document.documentElement.hasAttribute('data-waiting')`);
		expect(await tab.run(shown('#songs [data-hear]'))).toBe(false);
		await tab.run(`document.querySelector('#songs .back').click()`);
		await enter(tab, 'items');
		await tab.until(`${shown('#items a.door')} && !document.documentElement.hasAttribute('data-waiting')`);
		expect([await at(tab), await tab.run(shown(tile))]).toEqual(['/en#items', false]);
		await tab.run(`document.querySelector('#items .back').click()`);
		await tab.send('Network.setBlockedURLs', { urls: [] });
		await enter(tab, 'items');
		await tab.until(shown(tile));
		await tab.run(`document.querySelector('#items .back').click()`);
		await enter(tab, 'songs');
		await tab.until(shown('#songs [data-hear]'));
		await tab.close();
	});

	it.each([[1920, 960], [1366, 620], [1280, 620], [390, 760], [320, 640]])('full shelves fit into a window of %i by %i, and only they scroll', { timeout: PATIENCE }, async (width, height) => {
		const tab = await visit('/en', MANY);
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
		const wrong = async (id: string, state: string) =>
			(await tab.run<string[]>(`(() => {
				const place = document.querySelector('#${id}');
				const head = document.querySelector('.shell > header').getBoundingClientRect().bottom;
				const bad = [];
				for (const e of place.querySelectorAll('.speech, .hi, [data-pane], .find, .foot > [data-player-slot], .door')) {
					if (!e.checkVisibility()) continue;
					const r = e.getBoundingClientRect();
					if (r.top < head - 1 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.push(e.className + ' ' + [head, r.top, r.bottom, r.left, r.right].map(Math.round));
				}
				const parts = [...place.querySelector('.speech').children].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect());
				parts.forEach((r, i) => i > 0 && parts[i - 1].bottom > r.top + 1 && bad.push('on each other'));
				const back = place.querySelector('.back').getBoundingClientRect();
				for (const speech of [...place.querySelectorAll('.hi, [data-pane]')].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect())) if (back.bottom > speech.top && back.top < speech.bottom && back.left < speech.right) bad.push('below the button that leads back');
				if (document.documentElement.scrollWidth > innerWidth) bad.push('sideways');
				for (const e of place.querySelectorAll('[data-pane] :is(button, input, a, summary)')) if (e.checkVisibility() && getComputedStyle(e).display !== 'inline' && (e.closest('label') ?? e).getBoundingClientRect().height < 43.5) bad.push('small ' + e.outerHTML.slice(0, 80));
				return [...new Set(bad)];
			})()`)).map((b) => `${id} ${state}: ${b}`);
		const found: string[] = [];
		await enter(tab, 'songs');
		await tab.until(shown('#songs [data-hear]'));
		found.push(...(await wrong('songs', 'list')));
		const room = `(() => { const r = document.querySelector('#songs [data-moves]').getBoundingClientRect(); return r.height; })()`;
		expect(await tab.run<number>(room)).toBeGreaterThan(90);
		await tab.run(`${hear}.click()`);
		await tab.until(`'playing' in (document.querySelector('[data-song]')?.dataset ?? {})`);
		found.push(...(await wrong('songs', 'playing')));
		expect(await tab.run<number>(room)).toBeGreaterThan(width > 350 ? 150 : 70);
		await tab.run(`document.querySelector('#songs .called a').click()`);
		await tab.until(shown('#songs [data-pane=facts]'));
		found.push(...(await wrong('songs', 'card')));
		await tab.run(`document.querySelector('#songs [data-back]').click()`);
		await tab.until(`!${shown('#songs [data-pane=facts]')}`);
		await tab.run(`document.querySelector('#songs .back').click()`);
		await enter(tab, 'items');
		await tab.until(shown(tile));
		found.push(...(await wrong('items', 'tray')));
		expect(await tab.run<number>(`document.querySelector('#items [data-pane=list] [data-moves]').getBoundingClientRect().height`)).toBeGreaterThan(200);
		await tab.run(`document.querySelector('${tile}').click()`);
		await tab.until(shown(card));
		found.push(...(await wrong('items', 'card')));
		if (width > 1000) expect(await tab.run('[document.documentElement.scrollHeight - innerHeight, scrollY]')).toEqual([0, 0]);
		expect(found).toEqual([]);
		await tab.close();
	});
});
