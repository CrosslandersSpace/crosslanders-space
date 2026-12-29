/**
 * The residents who answer: at their places on the front page and as pages of their own, with the invented records of the
 * sample (`npm run build`). Everything is pressed with a mouse, so that what lies over it would be noticed.
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
const m = MESSAGES.en;
const shown = (what: string) => `(document.querySelector(${JSON.stringify(what)})?.checkVisibility() ?? false)`;
const AT = 'location.pathname + location.search + location.hash';
const WORLD = '/en/guide/world';
const link = (place: string, query: string) => `#${place} .choices a[href*="${query}"]`;
const STILL = `document.getAnimations().every((a) => a.playState === 'finished' || a.effect.getTiming().iterations === Infinity)`;

describe.runIf(process.env.TEST_BROWSER)('the residents who answer', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);

	const visit = async (path: string, width = 1366, height = 650) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
		await tab.open(site.origin + path);
		await tab.until(`document.documentElement.dataset.steps !== undefined`);
		return tab;
	};
	/** With a real mouse, once everything stands still. */
	const press = async (tab: Tab, what: string) => {
		await tab.until(shown(what));
		await tab.until(STILL);
		const [x, y] = await tab.run<[number, number]>(`((e) => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })(document.querySelector(${JSON.stringify(what)}))`);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
	};
	const now = (tab: Tab, address: string) => tab.until(`${AT} === ${JSON.stringify(address)}`);

	it('an answer takes the place of the greeting on the island, with its address, and back goes one step each time', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en');
		// Nothing of a step is asked for before somebody asks.
		expect(tab.sent.filter((r) => r.url.includes('/guide/'))).toEqual([]);
		const home = await tab.run<string>('document.title');
		await press(tab, '.sign a[href="#world"]');
		await press(tab, link('world', 'ask=crosslands'));
		await now(tab, `${WORLD}?ask=crosslands#world`);
		await tab.until(shown('#world [data-screen]'));
		const asked = await tab.run<string>('document.title');
		expect(asked).not.toBe(home);
		// The scene is still there, and the greeting is not beside the answer.
		expect(await tab.run(`[document.querySelectorAll('[data-waystation]').length, ${shown('#world > .talking')}, document.querySelectorAll('[data-screen]').length]`)).toEqual([1, false, 1]);
		expect(await tab.run(`/^H[12]$/.test(document.activeElement.tagName)`)).toBe(true);
		// The last choice; behind it stands only the sign with the fold.
		await press(tab, '#world [data-screen] .choices li:nth-last-child(2) a');
		await tab.until(`location.search !== '?ask=crosslands'`);
		await tab.run('history.back()');
		await now(tab, `${WORLD}?ask=crosslands#world`);
		await tab.until(`document.title === ${JSON.stringify(asked)}`);
		await tab.run('history.back()');
		await tab.until(`location.pathname === '/en' && !document.querySelector('[data-screen]') && ${shown('#world > .talking')}`);
		// The button leads from the answer to the first questions, and from there to the plaza.
		await press(tab, link('world', 'ask=crosslands'));
		await press(tab, '#world [data-back]');
		await now(tab, `${WORLD}#world`);
		await press(tab, '#world [data-back]');
		await tab.until(`location.hash === '#island' && !document.querySelector('[data-screen]')`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('Escape leaves an answer for the plaza', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en#world');
		await press(tab, link('world', 'ask=crosslands'));
		await tab.until(shown('#world [data-screen]'));
		await tab.key('Escape');
		await tab.until(`location.hash === '#island' && !document.querySelector('[data-screen]')`);
		await tab.close();
	});

	it('a page of its own is the same screen, goes on in place, and says the same after a reload', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/guide/start');
		await tab.run('window.same = true');
		await press(tab, '.choices a[href*="show=next"]');
		await now(tab, '/en/guide/start?show=next');
		expect(await tab.run('[window.same, document.querySelectorAll("[data-screen]").length]')).toEqual([true, 1]);
		const said = `document.querySelector('[data-screen] .says').textContent`;
		const before = await tab.run<string>(said);
		await tab.open(`${site.origin}/en/guide/start?show=next`);
		expect(await tab.run<string>(said)).toBe(before);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('what is long is said piece by piece, and the keyboard goes through it too', { timeout: PATIENCE }, async () => {
		const tab = await visit(`${WORLD}?ask=spirits`);
		// Wrongly measured before: a piece that waits is one pixel large, which checkVisibility takes for visible.
		const inSight = `[...document.querySelectorAll('[data-piece]')].flatMap((e, i) => e.getBoundingClientRect().height > 2 ? [i] : []).join()`;
		expect(await tab.run<number>(`document.querySelectorAll('[data-piece]').length`)).toBeGreaterThan(1);
		expect(await tab.run(inSight)).toBe('0');
		await press(tab, '[data-turn-by="1"]');
		await tab.until(`${inSight} === '1'`);
		await press(tab, '[data-turn-by="-1"]');
		await tab.until(`${inSight} === '0'`);
		await tab.run(`document.querySelector('[data-turn-by="1"]').focus()`);
		await tab.key('Enter');
		await tab.until(`${inSight} === '1'`);
		await tab.close();
	});

	it('a question is answered with whose answer it is, and is found by its words', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en#questions');
		await press(tab, link('questions', 'show=topics'));
		await tab.until(shown('#questions [data-screen]'));
		// Wrongly measured before: the first topic has no question in the sample. This one has.
		await press(tab, '#questions [data-screen] .choices a[href*="topic=people"]');
		await press(tab, '#questions [data-screen] .choices a[href*="ask="]');
		await tab.until(`location.search.includes('ask=')`);
		await tab.until(shown('#questions [data-screen]'));
		expect(await tab.run<string>(`document.querySelector('#questions [data-screen]').textContent`)).toContain(m.talk.own);
		const words = await tab.run<string>(`document.querySelector('#questions [data-screen] h2').textContent`);
		const part = JSON.stringify(words.slice(0, 8));
		await tab.open(`${site.origin}/en/community/questions`);
		await tab.run(`document.querySelector('[data-screen] input[name=q]').focus()`);
		await tab.send('Input.insertText', { text: words.slice(0, 8) });
		await tab.key('Enter');
		await tab.until(`new URLSearchParams(location.search).get('q') === ${part} && location.hash === '#found'`);
		await tab.until(`[...document.querySelectorAll('[data-screen] .choices a')].some((a) => a.textContent.includes(${JSON.stringify(words)}))`);
		await tab.close();
	});

	it('when the next step does not come, the link is an ordinary one', { timeout: PATIENCE }, async () => {
		const tab = await visit(WORLD);
		await tab.run(`window.fetch = () => Promise.reject(new TypeError('gone')); window.same = true`);
		await press(tab, '.choices a[href*="ask=crosslands"]');
		await now(tab, `${WORLD}?ask=crosslands`);
		await tab.until(`document.readyState === 'complete' && window.same === undefined && ${shown('[data-screen]')}`);
		await tab.close();
	});

	it('without the script every piece stands there, and the links lead on', { timeout: PATIENCE }, async () => {
		const tab = await browser.tab({ apart: true, script: false });
		await tab.open(`${site.origin}${WORLD}?ask=spirits`);
		await tab.close();
		const html = await (await fetch(`${site.origin}${WORLD}?ask=spirits`)).text();
		expect(html.match(/data-piece/g)!.length).toBeGreaterThan(1);
		expect(html).not.toMatch(/data-off/);
		expect(html).toMatch(/data-turn[^>]* hidden/);
		const front = await (await fetch(`${site.origin}/en`)).text();
		for (const part of [`${WORLD}?ask=crosslands"`, '/en/guide/start?show=next"', '/en/community/questions?topic=']) expect(front).toContain(part);
	});

	it('a quest leads to its dialogue, which is read line by line with who speaks, and back ends it', { timeout: PATIENCE }, async () => {
		for (const [width, height] of [[1366, 650], [390, 760]] as const) {
			const tab = await visit('/en/guide/tasks/4', width, height);
			await press(tab, '.choices a[href="/en/dialogue/4"]');
			await now(tab, '/en/dialogue/4');
			await tab.until(shown('[data-play]'));
			const said = () => tab.run<[string, string, string[], boolean]>(`[document.querySelector('.who').textContent.trim(), document.querySelector('[data-says] .words').innerText.trim(), [...document.querySelectorAll('[data-answers] button')].map((b) => b.innerText), ${shown('.below')}]`);
			const before = await said();
			await press(tab, '[data-play]');
			const greeting = await said();
			expect(greeting[0]).toBe('Sample Neighbour');
			expect(greeting[1]).toContain('Invented greeting');
			expect(greeting.slice(2)).toEqual([[], false]);
			await press(tab, '[data-turn-by="1"]');
			expect(await said()).toEqual(['Sample Neighbour', 'Shall we count the invented pebbles?', ['Yes, one by one.', 'Only the round ones.', 'Another time.'], false]);
			await press(tab, '[data-answers] button:nth-child(1)');
			const answered = await said();
			expect(answered[1]).toBe('Then let us begin with the smallest.');
			// One line back, and on again with a press on the words themselves.
			await press(tab, '[data-turn-by="-1"]');
			expect((await said())[2]).toHaveLength(3);
			await press(tab, '[data-answers] button:nth-child(1)');
			await press(tab, '[data-says] .words');
			await press(tab, '[data-turn-by="1"]');
			expect((await said())[1]).toBe(m.dialogue.end);
			// The way back ends the reading and not the page, also with the button of the screen.
			await tab.run('history.back()');
			await tab.until(shown('.below'));
			expect(await said()).toEqual(before);
			await press(tab, '[data-play]');
			await press(tab, '[data-back]');
			await tab.until(shown('.below'));
			await now(tab, '/en/dialogue/4');
			await press(tab, '[data-back]');
			await now(tab, '/en/guide/tasks/4');
			expect(tab.complaints).toEqual([]);
			await tab.close();
		}
	});

	it.each([[1920, 960, 0], [1366, 650, 0], [1280, 620, 28], [390, 760, 0], [390, 760, 60], [320, 640, 0], [320, 640, 130]])('every kind of step fits into a window of %i by %i, with a mark of %i above the page', { timeout: PATIENCE }, async (width, height, mark) => {
		const found: string[] = [];
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
		const steps = ['?ask=crosslands', '?show=ways', '?show=more', '?show=people'].map((q) => WORLD + q);
		for (const q of ['next', 'path', 'places', 'lists']) steps.push(`/en/guide/start?show=${q}`);
		steps.push('/en/guide/quests/81', '/en/guide/tasks/4', '/en/dialogue/4', '/en/dialogue/4?q=pebbles');
		for (const path of ['/en#world', '/en#start', '/en#questions', WORLD, '/en/guide/start', '/en/community/questions', '/en/community/questions?show=topics', ...steps]) {
			await tab.open('about:blank');
			await tab.open(site.origin + path);
			await tab.until(`document.documentElement.dataset.steps !== undefined`);
			// As the mark of the test site: it stands above the page, which is told how high it is.
			await tab.run(`document.body.insertAdjacentHTML('afterbegin', '<div id=above></div>'); document.querySelector('#above').style.height = '${mark}px'; document.documentElement.style.setProperty('--above', '${mark}px')`);
			for (const open of [false, true]) {
				await tab.run(`document.querySelectorAll('[data-about]').forEach((d) => (d.open = ${open})); document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))))`);
				await tab.until(STILL);
				const bad = await tab.run<string[]>(`(() => {
					// Wrongly measured before: the screen around it has the class .talk as well, and was taken for the talk.
					const talk = [...document.querySelectorAll('.talk:has(> .bubble)')].find((e) => e.checkVisibility());
					if (!talk) return ['no talk'];
					const head = document.querySelector('.shell > header').getBoundingClientRect().bottom;
					const back = [...document.querySelectorAll('.back')].find((e) => e.checkVisibility())?.getBoundingClientRect();
					const bad = [];
					const parts = [...talk.children].filter((e) => e.checkVisibility());
					// Wrongly measured before: lines of a dialogue have the class .turn too, and those move inside their box.
					for (const e of [...parts, ...talk.querySelectorAll('.who, .says, .bubble > .turn')].filter((e) => e.checkVisibility())) {
						const r = e.getBoundingClientRect();
						if (r.top < head - 1 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.push((e.className || e.tagName) + ' ' + [head, r.top, r.bottom, r.left, r.right].map(Math.round));
						if (back && back.bottom > r.top && back.top < r.bottom && back.left < r.right && back.right > r.left) bad.push('below the button that leads back');
					}
					// Wrongly measured before: only heights were compared, so two boxes side by side counted as one on the other.
					parts.map((e) => e.getBoundingClientRect()).forEach((r, i, all) => i > 0 && all.slice(0, i).some((o) => o.bottom > r.top + 1 && o.right > r.left + 1) && bad.push('on each other'));
					if (talk.querySelector('.says').getBoundingClientRect().height < 55) bad.push('hardly any room to read');
					// Wrongly measured before: a link inside a sentence is as high as its line, as in reading.test.ts.
					for (const e of talk.querySelectorAll('.choices a, button, input, summary')) if (e.checkVisibility() && e.getBoundingClientRect().height < (getComputedStyle(e).display === 'inline' ? 24 : 43.5)) bad.push('small ' + e.outerHTML.slice(0, 80));
					// The sign and what it opens: the same press closes it.
					const sheet = talk.querySelector('details[open] > .sheet')?.getBoundingClientRect();
					const sign = talk.querySelector('[data-about] > summary').getBoundingClientRect();
					if (sheet && (sheet.top < head - 1 || sheet.bottom > sign.top || sheet.left < 0 || sheet.right > innerWidth)) bad.push('sheet ' + [head, sheet.top, sheet.bottom, sign.top].map(Math.round));
					// Who speaks is seen down to the feet, and the bubble points there.
					if (${JSON.stringify([WORLD, '/en#world', `${WORLD}?ask=crosslands`, `${WORLD}?show=ways`])}.includes(${JSON.stringify(path)}) && innerHeight > 640 - 1 && talk.getBoundingClientRect().top < innerHeight * (innerWidth > 1000 ? 0.55 : 0.5)) bad.push('covers who speaks: ' + Math.round(talk.getBoundingClientRect().top));
					// On every page the face is in sight.
					if (${mark} === 0 && talk.getBoundingClientRect().top < innerHeight * 0.45) bad.push('covers the face: ' + Math.round(talk.getBoundingClientRect().top));
					if (document.documentElement.scrollWidth > innerWidth) bad.push('sideways');
					if (innerWidth > 1000 && document.documentElement.scrollHeight > innerHeight) bad.push('the page scrolls');
					return [...new Set(bad)];
				})()`);
				found.push(...bad.map((b) => `${path}${open ? ' open' : ''}: ${b}`));
			}
		}
		expect(found).toEqual([]);
		await tab.close();
	});
});
