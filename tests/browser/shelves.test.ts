/**
 * The places of the songs and of the questions on the front page, with the invented records of the sample (`npm run build`).
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
const { songs: s, questions: q } = MESSAGES.en;
const hear = `document.querySelector('#songs [data-hear]')`;
const shown = (what: string) => `(document.querySelector('${what}')?.checkVisibility() ?? false)`;
const text = (what: string) => `document.querySelector('${what}').textContent`;
/** The sample has one of each. Here are as many as in a real release, with long words. */
const MANY = `const ask = window.fetch; window.fetch = async (address, ...rest) => {
	const answer = await ask(address, ...rest);
	if (!String(address).includes('/shelf/')) return answer;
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

	it('says so when nothing comes, leads to the page all the same, and tries again', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en');
		await tab.send('Network.setBlockedURLs', { urls: ['*/shelf/*'] });
		for (const [id, words] of [['songs', s.shelfFailed], ['questions', q.shelfFailed]] as const) {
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
		await tab.run(`document.querySelector('.shell > header').style.paddingBottom = '90px'`);
		expect(await tab.run(clear)).toBe(false);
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
				for (const e of place.querySelectorAll('.speech, .hi, [data-shelf], .find, .bar, .answer, .door')) {
					if (!e.checkVisibility()) continue;
					const r = e.getBoundingClientRect();
					if (r.top < head - 1 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.push((e.className || e.dataset.shelf) + ' ' + [head, r.top, r.bottom, r.left, r.right].map(Math.round));
				}
				const parts = [...place.querySelector('.speech').children].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect());
				parts.forEach((r, i) => i > 0 && parts[i - 1].bottom > r.top + 1 && bad.push('on each other'));
				const back = place.querySelector('.back').getBoundingClientRect(), speech = place.querySelector('.speech').getBoundingClientRect();
				if (back.bottom > speech.top && back.left < speech.right) bad.push('below the button that leads back');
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
		expect(await tab.run<number>(room)).toBeGreaterThan(50);
		await tab.run(`document.querySelector('#songs .back').click()`);
		await enter(tab, 'questions');
		await tab.until(shown('#questions [data-part=rows] button'));
		found.push(...(await wrong('questions', 'list')));
		await tab.run(`document.querySelector('#questions [data-part=rows] button').click()`);
		found.push(...(await wrong('questions', 'answer')));
		if (width > 1000) expect(await tab.run('[document.documentElement.scrollHeight - innerHeight, scrollY]')).toEqual([0, 0]);
		expect(found).toEqual([]);
		await tab.close();
	});
});
