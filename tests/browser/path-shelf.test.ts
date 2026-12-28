/**
 * The next quest at the place of the first steps, and the articles at the place of the world, with the invented records
 * of the sample (`npm run build`). Everything is pressed with a mouse, so that what lies over it would be noticed.
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
const m = MESSAGES.en.firstSteps;
const shown = (what: string) => `(document.querySelector('${what}')?.checkVisibility() ?? false)`;
const text = (what: string) => `document.querySelector('${what}').textContent`;
/** As many and as long as in a real release: the first with everything, the last without a name. */
const MANY = `const ask = window.fetch; window.fetch = async (address, ...rest) => {
	const answer = await ask(address, ...rest);
	const page = '/en/guide/start?after=4#next';
	if (String(address).endsWith('/shelf/start')) return Response.json(Array.from({ length: 17 }, (_, i) => ({ name: i < 16 ? { text: 'An invented quest with a long name, number ' + (i + 1) } : null, todo: [{ text: 'Go to the invented place behind the invented mill and help whoever is there with whatever they need. '.repeat(2) }], giver: { text: 'An invented neighbour' }, needs: Array.from({ length: 5 - Math.min(i, 5) }, (_, n) => [{ text: 'An invented material ' + n }, { text: ' ×1,200' }]), waits: i % 2 === 0, together: false, page })));
	if (String(address).endsWith('/shelf/world')) return Response.json(Array.from({ length: 2 }, (_, i) => ({ title: { text: 'An invented article about the world ' + i }, text: [{ text: 'What it says first, in one or two sentences of this site that are not short. ' }], page: '/en/guide/world' })));
	return answer;
};`;

describe.runIf(process.env.TEST_BROWSER)('the first steps and the world on the front page', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);

	const visit = async (path: string, before = '', width = 1280, height = 620) => {
		const tab = await browser.tab({ apart: true });
		if (before) await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: before });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
		await tab.open(site.origin + path);
		return tab;
	};
	const press = async (tab: Tab, what: string) => {
		await tab.until(shown(what));
		await tab.until(`document.getAnimations().every((a) => a.playState === 'finished' || a.effect.getTiming().iterations === Infinity)`);
		const [x, y] = await tab.run<[number, number]>(`((e) => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })(document.querySelector('${what}'))`);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
	};
	const enter = (tab: Tab, id: string) => tab.run(`document.querySelector('.sign a[href="#${id}"]').click()`);

	it('one quest is shown at a time, and a press goes on to the next and back', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en', MANY);
		await tab.until(`document.readyState === 'complete'`);
		const asked = () => tab.sent.filter((r) => r.url.includes('/shelf/')).map((r) => new URL(r.url).pathname);
		expect(asked()).toEqual([]);
		await enter(tab, 'start');
		await tab.until(shown('#start [data-part=card]'));
		expect(asked()).toEqual(['/en/shelf/start']);
		const at = () => tab.run<string[]>(`[${text('#start [data-part=at]')}, ${text('#start [data-part=name]')}]`);
		expect(await at()).toEqual([m.shelf.at('1', '17'), 'An invented quest with a long name, number 1']);
		// What comes later is not even in the page.
		expect(await tab.run(`document.body.innerHTML.includes('number 2')`)).toBe(false);
		expect(await tab.run(`document.querySelectorAll('#start [data-part=needs] li').length`)).toBe(5);
		await press(tab, '#start [data-part=before]');
		expect((await at())[0]).toBe(m.shelf.at('1', '17'));
		await press(tab, '#start [data-part=next]');
		await tab.until(`${text('#start [data-part=at]')} === ${JSON.stringify(m.shelf.at('2', '17'))}`);
		expect(await tab.run(shown('#start [data-part=waits]'))).toBe(false);
		// Who leaves and comes back goes on there.
		await press(tab, '#start .back');
		await enter(tab, 'start');
		expect((await at())[0]).toBe(m.shelf.at('2', '17'));
		for (let i = 0; i < 20; i++) await tab.run(`document.querySelector('#start [data-part=next]').click()`);
		expect((await at())[0]).toBe(m.shelf.at('17', '17'));
		expect(await tab.run(`[${shown('#start [data-part=name]')}, ${shown('#start [data-part=needs]')}, document.querySelector('#start [data-part=next]').getAttribute('aria-disabled')]`)).toEqual([false, false, 'true']);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('the step leads to the guide where it is next, an answer takes the place of the quest, and an article opens', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en#start');
		await press(tab, '#start .asks a');
		await tab.until(shown('#start-1'));
		expect(await tab.run(shown('#start [data-shelf]'))).toBe(false);
		await tab.open(`${site.origin}/en`);
		await enter(tab, 'start');
		await press(tab, '#start [data-part=page]');
		await tab.until(`location.pathname === '/en/guide/start'`);
		await tab.open(`${site.origin}/en`);
		await enter(tab, 'world');
		await press(tab, '#world [data-part=title]');
		await tab.until(`location.pathname === '/en/guide/world' && location.search.startsWith('?article=')`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('says so when nothing comes, and tries again', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en');
		await tab.send('Network.setBlockedURLs', { urls: ['*/shelf/*'] });
		for (const [id, words] of [['start', m.shelf.failed], ['world', MESSAGES.en.articles.shelfFailed]] as const) {
			await enter(tab, id);
			await tab.until(`${text(`#${id} [data-part=state]`)} === ${JSON.stringify(words)}`);
			expect(await tab.run(shown(`#${id} a.door`))).toBe(true);
			await press(tab, `#${id} .back`);
		}
		await tab.send('Network.setBlockedURLs', { urls: [] });
		await enter(tab, 'start');
		await tab.until(shown('#start [data-part=card]'));
		await tab.close();
	});

	it.each([[1920, 960, 0], [1366, 620, 0], [1280, 620, 28], [390, 760, 0], [390, 760, 60], [320, 640, 0], [320, 640, 130]])('both fit into a window of %i by %i, with a mark of %i above the page', { timeout: PATIENCE }, async (width, height, mark) => {
		const tab = await visit('/en', MANY, width, height);
		// As the mark of the test site: it stands above the page, which is told how high it is.
		await tab.run(`document.body.insertAdjacentHTML('afterbegin', '<div id=above></div>'); document.querySelector('#above').style.height = '${mark}px'; document.documentElement.style.setProperty('--above', '${mark}px')`);
		const wrong = async (id: string) =>
			(await tab.run<string[]>(`(() => {
				const place = document.querySelector('#${id}');
				const head = document.querySelector('.shell > header').getBoundingClientRect().bottom;
				const back = place.querySelector('.back').getBoundingClientRect();
				const bad = [];
				const parts = [...place.querySelector('.speech').children].filter((e) => e.checkVisibility());
				for (const e of [...parts, ...place.querySelectorAll('.told, .top, .turn, .turn button, [data-part=rows]')]) {
					const r = e.getBoundingClientRect();
					if (r.top < head - 1 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.push((e.className || e.dataset.shelf) + ' ' + [head, r.top, r.bottom, r.left, r.right].map(Math.round));
					if (back.bottom > r.top && back.top < r.bottom && back.left < r.right) bad.push('below the button that leads back');
				}
				parts.map((e) => e.getBoundingClientRect()).forEach((r, i, all) => i > 0 && all[i - 1].bottom > r.top + 1 && bad.push('on each other'));
				// Nothing sticks out of the bubble over what comes next.
				for (const e of place.querySelectorAll('.bubble')) if (e.scrollHeight > e.clientHeight + 1 || e.parentElement.scrollHeight > e.parentElement.clientHeight + 1) bad.push('more than its bubble ' + [e.scrollHeight, e.clientHeight, e.parentElement.scrollHeight, e.parentElement.clientHeight]);
				for (const e of place.querySelectorAll('.told, [data-part=rows]')) if (e.getBoundingClientRect().height < 55) bad.push('hardly any room ' + e.getBoundingClientRect().height);
				for (const e of place.querySelectorAll('[data-shelf] :is(button, a)')) if (e.checkVisibility() && e.getBoundingClientRect().height < 43.5) bad.push('small ' + e.outerHTML.slice(0, 80));
				if (document.documentElement.scrollWidth > innerWidth) bad.push('sideways');
				return [...new Set(bad)];
			})()`)).map((b) => `${id}: ${b}`);
		const found: string[] = [];
		await enter(tab, 'start');
		await tab.until(shown('#start [data-part=card]'));
		await tab.run('document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))))');
		found.push(...(await wrong('start')));
		await tab.run(`document.querySelector('#start .back').click()`);
		await enter(tab, 'world');
		await tab.until(shown('#world [data-part=title]'));
		await tab.run('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))');
		found.push(...(await wrong('world')));
		if (width > 1000) expect(await tab.run('[document.documentElement.scrollHeight - innerHeight, scrollY]')).toEqual([0, 0]);
		expect(found).toEqual([]);
		await tab.close();
	});
});
