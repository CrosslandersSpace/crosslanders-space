/**
 * The places of the songs, of the questions and of the items on the front page, with the invented records of the sample (`npm run build`).
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
const { songs: s, questions: q } = MESSAGES.en;
const hear = `document.querySelector('#songs [data-hear]')`;
const tile = '#items [data-item]';
const shown = (what: string) => `(document.querySelector('${what}')?.checkVisibility() ?? false)`;
const text = (what: string) => `document.querySelector('${what}').textContent`;
/** The sample has one of each. Here are as many as in a real release, with long words. */
const MANY = `const ask = window.fetch; window.fetch = async (address, ...rest) => {
	const answer = await ask(address, ...rest);
	if (!String(address).includes('/shelf/')) return answer;
	if (String(address).includes('/shelf/items')) {
		const found = await answer.json();
		const long = (item, i) => ({ ...item, name: { text: 'An invented thing with a long name, number ' + i } });
		if (!found.items) return Response.json({ ...long(found, 0), rows: Array.from({ length: 12 }, (_, i) => ({ title: 'A way', lines: [[{ text: 'An invented place, for 1,200 of an invented currency ' + i }]], mark: 'Open' })) });
		return Response.json({ ...found, items: Array.from({ length: 60 }, (_, i) => long(found.items[i % found.items.length], i)), total: 4000, pages: 67 });
	}
	const [one] = await answer.json();
	const songs = String(address).endsWith('songs');
	const more = (i) => songs ? { ...one, name: { text: i + ' ' + one.name.text.repeat(3) }, get: [{ text: 'An invented currency' }, { text: ' ×1200' }] } : { ...one, question: { text: 'What does one do with invented thing ' + i + '?' }, answer: [{ text: 'A long answer of this site. '.repeat(12) }] };
	return Response.json(Array.from({ length: songs ? 60 : 6 }, (_, i) => more(i)));
};`;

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
		const asked = () => tab.sent.filter((r) => /\/shelf\/|\/songs\/|play-/.test(r.url)).map((r) => new URL(r.url).pathname);
		expect(asked()).toEqual([]);
		await enter(tab, 'songs');
		await tab.until(`${hear} && ${shown('#songs [data-hear]')}`);
		expect(asked()).toEqual(['/en/shelf/songs']);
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
		expect(asked().filter((p) => p.includes('shelf'))).toHaveLength(1);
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
			['questions', '#questions [data-part=rows] button', shown('#questions .answer')],
			['items', tile, `location.search.includes('item=')`]
		] as const) {
			const tab = await visit(`/en#${place}`);
			await tab.until(shown(what));
			await press(tab, what);
			await tab.until(then);
			await tab.close();
		}
	});

	it.each([[1366, 650], [390, 760]])('at %i by %i a song that plays leaves three rows of the list in sight, and the rest of its player is behind a mark', { timeout: PATIENCE }, async (width, height) => {
		const tab = await visit('/ja#songs', MANY.replace('.repeat(3)', ''));
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
		await tab.until(shown('#songs [data-hear]'));
		await press(tab, '#songs [data-hear]');
		await tab.until(`Number(document.querySelector('[data-song] [data-part=seek]')?.value) > 0.1`);
		const whole = `((box) => [...document.querySelectorAll('#songs [data-keys]')].filter((e) => { const r = e.getBoundingClientRect(); return r.top >= box.top - 1 && r.bottom <= box.bottom + 1; }).length)(document.querySelector('#songs [data-part=rows]').getBoundingClientRect())`;
		expect(await tab.run<number>(whole)).toBeGreaterThanOrEqual(3);
		const seen = async () => Promise.all(['name', 'play', 'seek', 'solo', 'all', 'speed'].map((p) => tab.run<boolean>(`document.querySelector('[data-song] [data-part=${p}]').checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })`)));
		expect(await seen()).toEqual([true, true, true, false, false, false]);
		await press(tab, '[data-song] summary');
		await tab.until(`document.querySelector('[data-song] details').open`);
		expect(await seen()).toEqual([true, true, true, true, true, true]);
		// What it opens stays in the shelf, and the list is still there.
		expect(await tab.run(`((shelf, bar, rows) => [bar.bottom <= shelf.bottom + 1, rows.height > 50])(...['.shelf', '.bar', '[data-part=rows]'].map((p) => document.querySelector('#songs ' + p).getBoundingClientRect()))`)).toEqual([true, true]);
		await press(tab, '[data-song] [data-part=all]');
		await tab.until(`document.querySelector('[data-song] [data-part=all]').getAttribute('aria-pressed') === 'true'`);
		// The mark is where it was.
		await tab.run(`document.querySelector('#songs .bar').scrollTop = 0`);
		await press(tab, '[data-song] summary');
		await tab.until(`!document.querySelector('[data-song] details').open`);
		await press(tab, '[data-song] [data-part=play]');
		await tab.until(`document.querySelector('[data-song]').dataset.playing === 'false'`);
		await tab.close();
	});

	it('on a phone the questions and their answer are one box that scrolls', { timeout: PATIENCE }, async () => {
		const tab = await visit('/ja#questions', MANY);
		await tab.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 640, deviceScaleFactor: 1, mobile: false });
		const button = '#questions [data-part=rows] button';
		await tab.until(shown(button));
		const boxes = `[...document.querySelectorAll('#questions .speech, #questions .speech *')].filter((e) => e.checkVisibility() && e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => e.dataset.part ?? e.className)`;
		expect((await tab.run<string[]>(boxes)).length).toBeLessThanOrEqual(1);
		await press(tab, button);
		await tab.until(shown('#questions .answer'));
		expect(await tab.run(boxes)).toEqual(['filled']);
		// From the last question the new answer is in sight again.
		await tab.run(`document.querySelector('#questions [data-part=filled]').scrollTop = 1e5`);
		await press(tab, '#questions [data-part=rows] li:last-child button');
		expect(await tab.run(`[document.querySelector('#questions [data-part=filled]').scrollTop, document.querySelector('#questions li:last-child button').getAttribute('aria-pressed')]`)).toEqual([0, 'true']);
		await tab.close();
	});

	it('all items: the bag says its order, and not for one kind', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en#items', MANY);
		await tab.until(shown(tile));
		const said = '#items [data-part=pictured]';
		expect(await tab.run(shown(said))).toBe(true);
		await tab.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 650, deviceScaleFactor: 1, mobile: false });
		const choose = async (kind: string) => {
			if (await tab.run(shown('#items .kind-now'))) await press(tab, '#items .kind-now');
			await tab.until(shown(`#items [data-kind-choice="${kind}"]`));
			await press(tab, `#items [data-kind-choice="${kind}"]`);
		};
		await choose('furniture');
		await tab.until(`location.search === '?kind=furniture' && !${shown(said)}`);
		await choose('');
		await tab.until(shown(said));
		await tab.close();
	});

	it('what is typed narrows the songs and leaves the address of the place alone', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en#songs');
		await tab.until(shown('#songs [data-hear]'));
		const type = (words: string) => tab.run(`((e) => { e.value = ${JSON.stringify(words)}; e.dispatchEvent(new Event('input')); })(document.querySelector('#songs input[type=search]'))`);
		await type('zzz');
		expect(await tab.run(`[${shown('#songs [data-hear]')}, ${text('#songs [data-part=found]')}, location.hash, location.search]`)).toEqual([false, s.nothing, '#songs', '']);
		await type('');
		expect(await tab.run(shown('#songs [data-hear]'))).toBe(true);
		await tab.close();
	});

	it('a question is answered at once, with whose answer it is, and the greeting comes back', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en#questions');
		const button = '#questions [data-part=rows] button';
		await tab.until(shown(button));
		expect(await tab.run(`[${shown('#questions .hi')}, ${shown('#questions .answer')}]`)).toEqual([true, false]);
		await tab.run(`document.querySelector('${button}').click()`);
		expect(await tab.run(`[${shown('#questions .hi')}, ${text('#questions .answer h3')} === ${text(button)}, ${text('#questions .answer')}.includes(${JSON.stringify(q.byUs)}), document.querySelector('${button}').getAttribute('aria-pressed')]`)).toEqual([false, true, true, 'true']);
		const page = await tab.run<string>(`document.querySelector('#questions .answer a').href`);
		expect(await (await fetch(page)).text()).toContain(`id="${new URL(page).hash.slice(1)}"`);
		await tab.run(`document.querySelector('#questions .back').click()`);
		await enter(tab, 'questions');
		await tab.until(shown('#questions .hi'));
		await tab.close();
	});

	it('items are asked for when their place is opened; a kind, a search and a card are in the address, and back goes the same way', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en');
		await tab.until(`document.readyState === 'complete'`);
		const asked = () => tab.sent.filter((r) => r.url.includes('/shelf/') || r.url.includes('/models/')).map((r) => new URL(r.url).pathname + new URL(r.url).search);
		const at = () => tab.run<string>('location.pathname + location.search + location.hash');
		expect(asked()).toEqual([]);
		await enter(tab, 'items');
		await tab.until(shown(tile));
		expect(asked()).toEqual(['/en/shelf/items']);
		const all = await tab.run<number>(`document.querySelectorAll('${tile}').length`);
		const door = () => tab.run<string>(`document.querySelector('#items .foot .door').pathname + document.querySelector('#items .foot .door').search`);

		await tab.run(`document.querySelector('#items [data-kind-choice="furniture"]').click()`);
		await tab.until(`document.querySelectorAll('${tile}').length < ${all}`);
		expect([await at(), await door()]).toEqual(['/en?kind=furniture#items', '/en/items?kind=furniture']);
		await tab.run(`document.querySelector('#items [data-kind-choice=""]').click()`);
		await tab.until(`document.querySelectorAll('${tile}').length === ${all}`);
		// It was kept.
		expect(asked()).toHaveLength(2);

		await tab.run(`document.querySelector('${tile}').focus()`);
		const id = await tab.run<string>(`document.activeElement.dataset.item`);
		await tab.key('Enter');
		await tab.until(shown('#items .card dt'));
		expect(await at()).toBe(`/en?item=${id}#items`);
		expect(await tab.run(`document.querySelector('#items .card > .door').pathname`)).toBe(`/en/items/${id}`);
		await tab.run('history.back()');
		await tab.until(`!${shown('#items .card')}`);
		expect([await at(), await tab.run(shown(tile))]).toEqual(['/en#items', true]);
		await tab.run('history.forward()');
		await tab.until(shown('#items .card'));
		// First the card closes, then the place.
		await tab.key('Escape');
		expect([await at(), await tab.run(shown('#items .card')), await tab.run('document.activeElement.dataset.item')]).toEqual(['/en#items', false, id]);
		await tab.key('Escape');
		await tab.until(`location.hash === '#island'`);
		expect(await tab.run(shown('#items'))).toBe(false);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('an address opens the search and the card that it names; what is typed is searched for once', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en?q=zzz#items');
		await tab.until(`${text('#items [data-part=found]')} === ${JSON.stringify(MESSAGES.en.item.bag.nothing)}`);
		expect(await tab.run(`document.querySelector('#items input').value`)).toBe('zzz');
		const type = (words: string) => tab.run(`((e) => { e.focus(); e.value = ${JSON.stringify(words)}; e.dispatchEvent(new InputEvent('input', { bubbles: true })); })(document.querySelector('#items input[type=search]'))`);
		for (const words of ['z', 'zz', '']) await type(words);
		await tab.until(shown(tile));
		expect(tab.sent.filter((r) => r.url.includes('/shelf/')).map((r) => new URL(r.url).search)).toEqual(['?q=zzz', '']);
		await tab.open(`${site.origin}/en?item=1#items`);
		await tab.until(shown('#items .card dt'));
		// On a phone the card lies over the tray, where it is marked all the same.
		const marked = `[...document.querySelectorAll('#items [data-item][aria-current]')].map((e) => e.dataset.item)`;
		expect([await tab.run(marked), await tab.run(shown(tile))]).toEqual([['1'], false]);
		await tab.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
		expect(await tab.run(shown('#items [data-item="1"][aria-current]'))).toBe(true);
		await tab.run(`document.querySelector('#items .back').click()`);
		await tab.until(`location.hash === '#island' && location.search === ''`);
		await tab.close();
	});

	it('a model is loaded when the reader asks for it, and goes with its card', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en#items');
		await tab.until(shown(tile));
		const ids = await tab.run<string[]>(`[...document.querySelectorAll('${tile}')].map((e) => e.dataset.item)`);
		const open = '#items .model > [data-part=open]';
		let of = '';
		for (const id of ids) {
			await tab.run(`document.querySelector('#items [data-item="${id}"]').click()`);
			await tab.until(`${shown('#items .card dt')} && !${text('#items [data-part=card-state]')}`);
			if (await tab.run(shown(open))) {
				of = id;
				break;
			}
		}
		expect(of).not.toBe('');
		expect(tab.sent.some((r) => r.url.includes('/models/'))).toBe(false);
		for (let i = 0; i < 2; i++) {
			await tab.run(`document.querySelector('${open}').click()`);
			await tab.until(`document.querySelector('#items canvas').dataset.shown === ''`);
			await tab.run(`document.querySelector('#items [data-item="${ids.find((id) => id !== of)}"]').click()`);
			await tab.until(`!${shown('#items [data-part=stage]')}`);
			await tab.run(`document.querySelector('#items [data-item="${of}"]').click()`);
			await tab.until(`${shown(open)} && !document.querySelector('${open}').disabled`);
		}
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('without the script the bag is a search and links to the list', { timeout: PATIENCE }, async () => {
		const tab = await browser.tab({ apart: true, script: false });
		await tab.open(site.origin + '/en');
		const html = await (await fetch(site.origin + '/en')).text();
		for (const part of ['/en/items#found"', '/en/items?kind=dye"']) expect(html).toContain(part);
		await tab.close();
	});

	it('says so when nothing comes, leads to the page all the same, and tries again', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en');
		await tab.send('Network.setBlockedURLs', { urls: ['*/shelf/*'] });
		for (const [id, words] of [['songs', s.shelfFailed], ['questions', q.shelfFailed], ['items', MESSAGES.en.item.bag.failed]] as const) {
			await enter(tab, id);
			await tab.until(`${text(`#${id} [data-part=state]`)} === ${JSON.stringify(words)}`);
			expect(await tab.run(shown(`#${id} a.door`))).toBe(true);
			await tab.run(`document.querySelector('#${id} .back').click()`);
		}
		await tab.send('Network.setBlockedURLs', { urls: [] });
		await enter(tab, 'songs');
		await tab.until(shown('#songs [data-hear]'));
		await tab.close();
	});

	it('makes room when the header or what stands above it grows while a place is open', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en#songs', MANY);
		await tab.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 1, mobile: false });
		await tab.until(shown('#songs [data-hear]'));
		const clear = `document.querySelector('#songs .speech').getBoundingClientRect().top >= Math.max(document.querySelector('.shell > header').getBoundingClientRect().bottom, document.querySelector('#songs .back').getBoundingClientRect().bottom)`;
		await tab.until(clear);
		expect(await tab.run(`(document.querySelector('.shell > header').style.paddingBottom = '180px', ${clear})`)).toBe(false);
		await tab.until(clear);
		await tab.run(`document.querySelector('.shell > header').style.paddingBottom = ''; document.body.insertAdjacentHTML('afterbegin', '<p id=grown>One line</p>'); document.querySelector('#grown').style.height = '40px'`);
		await tab.until(clear);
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
				// The room of the items is wider than what stands in it, and its card scrolls. An answer scrolls with the questions, in their box.
				for (const e of place.querySelectorAll('.speech, .hi, [data-shelf], .bag, .card, .find, .bar, .filled, [data-part=filled], .door')) {
					if (!e.checkVisibility() || e.matches('#items .speech, .card > .door')) continue;
					const r = e.getBoundingClientRect();
					if (r.top < head - 1 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.push((e.className || e.dataset.shelf) + ' ' + [head, r.top, r.bottom, r.left, r.right].map(Math.round));
				}
				const parts = [...place.querySelector('.speech').children].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect());
				parts.forEach((r, i) => i > 0 && parts[i - 1].bottom > r.top + 1 && bad.push('on each other'));
				const back = place.querySelector('.back').getBoundingClientRect();
				for (const speech of (${id === 'items'} ? [...place.querySelectorAll('.hi, .bag, .card')].filter((e) => e.checkVisibility()) : [place.querySelector('.speech')]).map((e) => e.getBoundingClientRect())) if (back.bottom > speech.top && back.top < speech.bottom && back.left < speech.right) bad.push('below the button that leads back');
				if (document.documentElement.scrollWidth > innerWidth) bad.push('sideways');
				for (const e of place.querySelectorAll('[data-shelf] :is(button, input, a, summary)')) if (e.checkVisibility() && getComputedStyle(e).display !== 'inline' && (e.closest('label') ?? e).getBoundingClientRect().height < 43.5) bad.push('small ' + e.outerHTML.slice(0, 80));
				return [...new Set(bad)];
			})()`)).map((b) => `${id} ${state}: ${b}`);
		const found: string[] = [];
		await enter(tab, 'songs');
		await tab.until(shown('#songs [data-hear]'));
		found.push(...(await wrong('songs', 'list')));
		const room = `(() => { const r = document.querySelector('#songs [data-part=rows]').getBoundingClientRect(); return r.height; })()`;
		expect(await tab.run<number>(room)).toBeGreaterThan(90);
		await tab.run(`${hear}.click()`);
		await tab.until(`'playing' in (document.querySelector('[data-song]')?.dataset ?? {})`);
		found.push(...(await wrong('songs', 'playing')));
		expect(await tab.run<number>(room)).toBeGreaterThan(width > 350 ? 150 : 70);
		await tab.run(`document.querySelector('#songs .back').click()`);
		await enter(tab, 'questions');
		await tab.until(shown('#questions [data-part=rows] button'));
		found.push(...(await wrong('questions', 'list')));
		await tab.run(`document.querySelector('#questions [data-part=rows] button').click()`);
		found.push(...(await wrong('questions', 'answer')));
		await tab.run(`document.querySelector('#questions .back').click()`);
		await enter(tab, 'items');
		await tab.until(shown(tile));
		found.push(...(await wrong('items', 'tray')));
		expect(await tab.run<number>(`document.querySelector('#items [data-part=rows]').getBoundingClientRect().height`)).toBeGreaterThan(90);
		await tab.run(`document.querySelector('${tile}').click()`);
		await tab.until(`document.querySelectorAll('#items dt').length > 5`);
		found.push(...(await wrong('items', 'card')));
		if (width > 1000) expect(await tab.run('[document.documentElement.scrollHeight - innerHeight, scrollY]')).toEqual([0, 0]);
		expect(found).toEqual([]);
		await tab.close();
	});
});
