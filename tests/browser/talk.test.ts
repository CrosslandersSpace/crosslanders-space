/**
 * The residents who answer: at their places on the front page and as pages of their own, with the invented records of the
 * sample (`npm run build`). Everything is pressed with a mouse, so that what lies over it would be noticed.
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { inHalves } from '../fixtures/halves.ts';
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

	it.each([
		[390, WORLD, 'class="side'],
		[390, WORLD, 'class="choices'],
		[1366, WORLD, 'class="piece'],
		[390, '/en/guide/start', 'class="side'],
		[390, '/en/community/questions', 'class="side'],
		[390, '/en/community/questions', 'class="piece']
	])('on a window %i wide the bubble of %s stands where it stays, also when the page stops before %s', { timeout: PATIENCE }, async (width, path, cut) => {
		const slow = await inHalves(site.origin, path, cut, { pause: 300 });
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height: width < 800 ? 760 : 650, deviceScaleFactor: 1, mobile: width < 800 });
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.moved = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.moved += e.value; }).observe({ type: 'layout-shift', buffered: true });` });
		await tab.open(slow.origin + path);
		await tab.until(`document.readyState === 'complete' && ${STILL}`);
		expect(slow.halves()).toBe(1);
		expect(await tab.run(`getComputedStyle(document.querySelector('.bubble')).visibility`)).toBe('visible');
		expect(await tab.run<number>('moved')).toBeLessThan(0.005);
		await tab.close();
		await slow.close();
	});

	it.each([true, false])('what is there of a bubble is seen soon, also when the rest of the page does not come; with scripts: %s', { timeout: PATIENCE }, async (script) => {
		const held = await inHalves(site.origin, WORLD, 'class="choices', { pause: PATIENCE });
		const tab = await browser.tab({ apart: true, script });
		await tab.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 1, mobile: true });
		await tab.send('Page.navigate', { url: held.origin + WORLD });
		const bubble = `document.querySelector('.talk .bubble')`;
		// Before the styles are there everything counts as seen, but nothing is painted yet: only after them it waits, and is seen.
		await tab.until(`${bubble} && getComputedStyle(${bubble}).position === 'relative'`);
		const from = Date.now();
		// The text comes in a piece of its own behind the frame.
		await tab.until(`getComputedStyle(${bubble}).visibility === 'visible' && ${bubble}.innerText.trim().length > 20`);
		expect(Date.now() - from).toBeLessThan(3000);
		expect(await tab.run(`[document.readyState, ${bubble}.checkVisibility(), ${bubble}.innerText.trim().length > 20]`)).toEqual(['loading', true, true]);
		expect(held.halves()).toBe(0);
		await tab.close();
		await held.close();
	});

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
		// The keyboard stands on the question, which stays in the list, and a screen reader says the answer with it.
		const on = await tab.run<[string, string, string]>(`[document.activeElement.getAttribute('href'), document.activeElement.getAttribute('aria-current'), document.getElementById(document.activeElement.getAttribute('aria-describedby')).innerText.trim()]`);
		expect(on.slice(0, 2)).toEqual([`${WORLD}?ask=crosslands`, 'page']);
		expect(on[2]).toBe(await tab.run(`document.querySelector('#world [data-screen] .says').innerText.trim()`));
		await press(tab, '#world [data-screen] .choices li:last-child a');
		await tab.until(`location.search !== '?ask=crosslands'`);
		await tab.run('history.back()');
		await now(tab, `${WORLD}?ask=crosslands#world`);
		await tab.until(`document.title === ${JSON.stringify(asked)}`);
		await tab.run('history.back()');
		await tab.until(`location.pathname === '/en' && !document.querySelector('[data-screen]') && ${shown('#world > .talking')}`);
		// All questions stand beside the answer, so the button leads to the plaza; from a step deeper to the questions first.
		await press(tab, link('world', 'show=people'));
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
		await press(tab, '.choices a[href*="ask=wilds"]');
		await now(tab, '/en/guide/start?ask=wilds');
		expect(await tab.run('[window.same, document.querySelectorAll("[data-screen]").length]')).toEqual([true, 1]);
		const said = `document.querySelector('[data-screen] .says').textContent`;
		const before = await tab.run<string>(said);
		await tab.open(`${site.origin}/en/guide/start?ask=wilds`);
		expect(await tab.run<string>(said)).toBe(before);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it.each([[1366, 650], [390, 760]])('at %i by %i an answer is in sight whole or says that more follows, and the questions stay where they are', { timeout: PATIENCE }, async (width, height) => {
		const LIST = '#world [data-screen] nav[data-key]';
		const tab = await visit('/en#world', width, height);
		await press(tab, link('world', 'ask=crosslands'));
		await tab.until(shown(LIST));
		const all = await tab.run<number>(`document.querySelectorAll('${LIST} a').length`);
		// Down to the end of the list with the wheel, and there another question.
		const [x, y] = await tab.run<[number, number]>(`((r) => [r.x + r.width / 2, r.y + r.height / 2])(document.querySelector('${LIST}').getBoundingClientRect())`);
		await tab.until(STILL);
		await tab.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: 2000 });
		await tab.until(`((e) => e.scrollHeight - e.clientHeight - e.scrollTop < 2 && !e.hasAttribute('data-more'))(document.querySelector('${LIST}'))`);
		const place = `Math.round(document.querySelector('${LIST}').scrollTop)`;
		const was = await tab.run<number>(place);
		if (width < 1000) expect(was).toBeGreaterThan(0);
		await press(tab, `${LIST} a[href*="ask=beginning"]`);
		await now(tab, `${WORLD}?ask=beginning#world`);
		// The list keeps its place, or its end where a shorter answer leaves it more room.
		const end = await tab.run<number>(`Math.round(((e) => e.scrollHeight - e.clientHeight)(document.querySelector('${LIST}')))`);
		expect(await tab.run(`[${place}, document.querySelectorAll('${LIST} a').length, document.querySelector('${LIST} a[aria-current]').getAttribute('href')]`)).toEqual([Math.min(was, end), all, `${WORLD}?ask=beginning`]);
		// The answer begins at its beginning, inside of the window; what is asked is in sight too.
		const [says, asked] = await tab.run<[number, number, number][]>(`['.says', 'nav[data-key] a[aria-current]'].map((s) => { const e = document.querySelector('#world [data-screen] ' + s); const r = e.getBoundingClientRect(); return [r.top, r.bottom, e.scrollTop]; })`);
		for (const [top, bottom, scrolled] of [says!, asked!]) expect([top > 0, bottom <= height, scrolled]).toEqual([true, true, 0]);
		// The keyboard goes on in the list from there.
		await tab.key('Tab');
		expect(await tab.run(`document.activeElement === document.querySelector('${LIST} li:has(a[aria-current]) + li a')`)).toBe(true);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it.each([[1366, 650], [390, 760]])('at %i by %i a long answer moves inside its bubble, with a sign, and the keyboard reaches it', { timeout: PATIENCE }, async (width, height) => {
		const tab = await visit(`${WORLD}?ask=spirits`, width, height);
		const says = `document.querySelector('.says')`;
		expect(await tab.run(`[${says}.hasAttribute('data-more'), ${says}.tabIndex]`)).toEqual([false, -1]);
		// Longer than any answer of the sample.
		await tab.run(`${says}.querySelector('.words').insertAdjacentHTML('beforeend', '<p>More of the same.</p>'.repeat(30))`);
		await tab.until(`${says}.hasAttribute('data-more') && ${says}.tabIndex === 0`);
		expect(await tab.run(`document.querySelector('.choices').getBoundingClientRect().height > 90`)).toBe(true);
		await tab.run(`document.querySelector('[data-back]').focus()`);
		await tab.key('Tab');
		expect(await tab.run(`document.activeElement === ${says}`)).toBe(true);
		await tab.key('End');
		await tab.until(`${says}.scrollTop > 0 && !${says}.hasAttribute('data-more')`);
		await tab.close();
	});

	it('a reward opens its small card over the quest, and closes back to where the reader was', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/guide/tasks/4');
		const reward = '[data-screen] .things a[data-mention]';
		await press(tab, '[data-tab="get"]');
		await tab.until(shown(reward));
		const place = await tab.run<string>('location.href');
		await press(tab, reward);
		await tab.until(shown('[data-small-card] h2'));
		expect(await tab.run('location.href')).toBe(place);
		await press(tab, '[data-small-card] [data-card-close]');
		await tab.until(`!document.querySelector('[data-small-card]') && document.activeElement.matches(${JSON.stringify(reward)})`);
		// Several with pictures, on a phone: their names are not seen, and make no box wider. With the focus the last one is seen whole.
		await tab.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 1, mobile: false });
		await tab.run(`((a) => { a.classList.add('pictured'); a.querySelector('.name').textContent = 'A long invented name of a thing'; for (let i = 0; i < 3; i++) a.after(a.cloneNode(true)); })(document.querySelector(${JSON.stringify(reward)}))`);
		expect(await tab.run(`((e) => e.scrollWidth <= e.clientWidth)(document.querySelector('.below'))`)).toBe(true);
		await tab.run(`document.querySelector('${reward}:last-child').focus({ focusVisible: true })`);
		expect(await tab.run(`(() => { const [n, b] = [document.querySelector('${reward}:last-child .name'), document.querySelector('.below')].map((e) => e.getBoundingClientRect()); return n.left >= b.left && n.right <= b.right; })()`)).toBe(true);
		await tab.close();
	});

	it('a question is answered with whose answer it is, and is found by its words', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en#questions');
		// Wrongly measured before: the first topic has no question in the sample. This one has.
		await press(tab, link('questions', 'topic=people'));
		await tab.until(shown('#questions [data-screen]'));
		await press(tab, '#questions [data-screen] .choices a[href*="ask="]');
		await tab.until(`location.search.includes('ask=')`);
		await tab.until(shown('#questions [data-screen]'));
		expect(await tab.run<string>(`document.querySelector('#questions [data-screen]').textContent`)).toContain(m.talk.own);
		const words = await tab.run<string>(`document.querySelector('#questions [data-screen] a[aria-current]').textContent`);
		const part = JSON.stringify(words.slice(0, 8));
		await tab.open(`${site.origin}/en/community/questions`);
		await tab.run(`document.querySelector('[data-screen] input[name=q]').focus()`);
		await tab.send('Input.insertText', { text: words.slice(0, 8) });
		await tab.key('Enter');
		await tab.until(`new URLSearchParams(location.search).get('q') === ${part} && location.hash === '#found'`);
		await tab.until(`[...document.querySelectorAll('[data-screen] .choices a')].some((a) => a.textContent.includes(${JSON.stringify(words)}))`);
		await tab.close();
	});

	it('a quest brings the questions about it only when its part is in sight, and leads there and back', { timeout: PATIENCE }, async () => {
		for (const [width, height] of [[1366, 650], [390, 760]] as const) {
			const tab = await visit('/en/guide/quests/81', width, height);
			const PART = '[data-questions-about]';
			// It stands behind a tab that nobody has pressed yet.
			expect(tab.sent.filter((r) => r.url.includes('about='))).toEqual([]);
			await press(tab, '[data-tab="about"]');
			await tab.run(`document.querySelector('${PART}').scrollIntoView({ block: 'nearest' })`);
			await tab.until(shown(`${PART} [data-titles] a`));
			// It came by itself, after the page, and once.
			expect(tab.sent.filter((r) => r.url.includes('about=quest:81'))).toHaveLength(1);
			await press(tab, `${PART} a[href*="about="]`);
			await now(tab, '/en/community/questions?about=quest:81');
			expect(await tab.run<string>(`document.querySelector('.says').textContent`)).toContain('Quest Hint');
			await press(tab, '#found a[href*="ask="]');
			await tab.until(`location.search.includes('ask=')`);
			expect(await tab.run<string>(`document.querySelector('.says').textContent`)).toContain(m.talk.questions.ours);
			await tab.run('history.back()');
			await now(tab, '/en/community/questions?about=quest:81');
			await press(tab, '[data-back]');
			await now(tab, '/en/guide/quests/81');
			expect(tab.complaints).toEqual([]);
			await tab.close();
		}
	});

	it('when the next step does not come, the link is an ordinary one', { timeout: PATIENCE }, async () => {
		const tab = await visit(WORLD);
		await tab.run(`window.fetch = () => Promise.reject(new TypeError('gone')); window.same = true`);
		await press(tab, '.choices a[href*="ask=crosslands"]');
		await now(tab, `${WORLD}?ask=crosslands`);
		await tab.until(`document.readyState === 'complete' && window.same === undefined && ${shown('[data-screen]')}`);
		await tab.close();
	});

	it('without the script the whole answer and all questions stand there, and the links lead on', { timeout: PATIENCE }, async () => {
		const tab = await browser.tab({ apart: true, script: false });
		await tab.open(`${site.origin}${WORLD}?ask=spirits`);
		await tab.close();
		const html = await (await fetch(`${site.origin}${WORLD}?ask=spirits`)).text();
		expect(html).not.toMatch(/data-turn/);
		expect(html.match(/<a [^>]*\?ask=[^>]*aria-current="page"/g)).toHaveLength(1);
		for (const ask of ['crosslands', 'spirits', 'waystation', 'wilderness', 'beginning']) expect(html).toContain(`${WORLD}?ask=${ask}"`);
		const front = await (await fetch(`${site.origin}/en`)).text();
		for (const part of [`${WORLD}?ask=crosslands"`, '/en/guide/start?ask=wilds"', '/en/community/questions?topic=']) expect(front).toContain(part);
	});

	it('a quest leads to its dialogue, which is read line by line with who speaks, and back ends it', { timeout: PATIENCE }, async () => {
		for (const [width, height] of [[1366, 650], [390, 760]] as const) {
			const tab = await visit('/en/guide/tasks/4', width, height);
			await press(tab, '.ways a[href="/en/dialogue/4"]');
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
		for (const q of ['ask=friendship', 'ask=renewal', 'ask=stuck', 'show=lists']) steps.push(`/en/guide/start?${q}`);
		steps.push('/en/guide/quests/81', '/en/guide/tasks/4', '/en/dialogue/4', '/en/dialogue/4?q=pebbles');
		for (const path of ['/en#world', '/en#start', '/en#questions', WORLD, '/en/guide/start', '/en/community/questions', '/en/community/questions?show=topics', '/en/community/questions?about=quest:81', '/en/community/questions?about=item:999', ...steps]) {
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
					// The questions stand beside who speaks now, so the talk as a whole lies around the face, and its parts are measured.
					const parts = [...talk.querySelectorAll('.bubble, .below, .asks')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height > 0);
					const asks = talk.querySelector('.side').getBoundingClientRect();
					const top = Math.min(...[...talk.children].map((e) => e.getBoundingClientRect()).filter((r) => r.left < innerWidth * 0.6).map((r) => r.top));
					// Wrongly measured before: lines of a dialogue have the class .turn too, and those move inside their box.
					for (const e of [...parts, ...talk.querySelectorAll('.who, .says, .ways, .choices, [data-about] > summary')].filter((e) => e.checkVisibility())) {
						const r = e.getBoundingClientRect();
						if (r.top < head - 1 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.push((e.className || e.tagName) + ' ' + [head, r.top, r.bottom, r.left, r.right].map(Math.round));
						if (back && back.bottom > r.top && back.top < r.bottom && back.left < r.right && back.right > r.left) bad.push('below the button that leads back');
					}
					// Wrongly measured before: only heights were compared, so two boxes side by side counted as one on the other.
					parts.map((e) => e.getBoundingClientRect()).forEach((r, i, all) => i > 0 && all.slice(0, i).some((o) => o.bottom > r.top + 1 && o.right > r.left + 1) && bad.push('on each other'));
					// Nor does anything inside of a box lie on what stands beside it there. Of the words only their padding does: the name stands on the edge of the bubble.
					const inner = (e) => { const { top, bottom, left, right } = e.getBoundingClientRect(); return { e, top: top + (e.matches('.says') ? parseFloat(getComputedStyle(e).paddingTop) : 0), bottom, left, right }; };
					for (const box of [...talk.querySelectorAll('.bubble, .side, .below, .asks, .below > *')].filter((e) => e.checkVisibility())) {
						const inside = [...box.children].filter((e) => e.checkVisibility() && !e.matches('.raw') && e.getBoundingClientRect().height > 0).map(inner);
						inside.forEach((r, i) => inside.slice(0, i).forEach((o) => o.bottom > r.top + 1 && r.bottom > o.top + 1 && o.right > r.left + 1 && r.right > o.left + 1 && bad.push('inside ' + box.className + ' on each other: ' + [o, r].map(({ e }) => e.className || e.tagName).join(' and '))));
					}
					if (talk.querySelector('.says').getBoundingClientRect().height < 55) bad.push('hardly any room to read');
					// Wrongly measured before: a link inside a sentence is as high as its line, as in reading.test.ts.
					for (const e of talk.querySelectorAll('.choices a, .ways a, button, input, summary')) if (e.checkVisibility() && e.getBoundingClientRect().height < (getComputedStyle(e).display === 'inline' ? 24 : 43.5)) bad.push('small ' + e.outerHTML.slice(0, 80));
					// The sign and what it opens: the same press closes it.
					const sheet = talk.querySelector('details[open] > .sheet')?.getBoundingClientRect();
					const sign = talk.querySelector('[data-about] > summary').getBoundingClientRect();
					if (sheet && (sheet.top < head - 1 || sheet.bottom > sign.top || sheet.left < 0 || sheet.right > innerWidth)) bad.push('sheet ' + [head, sheet.top, sheet.bottom, sign.top].map(Math.round));
					// On a wide window who speaks is free down to the feet. On a phone the face and the shoulders are: there the questions stand below the answer, so the bubble begins higher.
					if (${JSON.stringify([WORLD, '/en#world', `${WORLD}?ask=crosslands`, `${WORLD}?show=ways`])}.includes(${JSON.stringify(path)}) && innerHeight > 640 - 1 && top < innerHeight * (innerWidth > 1000 ? 0.55 : 0.45)) bad.push((innerWidth > 1000 ? 'covers who speaks: ' : 'covers face or shoulders: ') + Math.round(top));
					// On every page the face is in sight.
					if (${mark} === 0 && top < innerHeight * 0.45) bad.push('covers the face: ' + Math.round(top));
					if (innerWidth > 1000 && asks.left < innerWidth * 0.6) bad.push('the questions cover who speaks: ' + Math.round(asks.left));
					// A box that moves says that more follows.
					for (const e of talk.querySelectorAll('.says, .below, .choices')) if (e.checkVisibility() && e.scrollHeight - e.clientHeight - e.scrollTop > 4 && !e.hasAttribute('data-more')) bad.push('no sign for more: ' + e.className);
					for (const e of talk.querySelectorAll('.says, .below, .choices')) if (e.checkVisibility() && e.scrollWidth > e.clientWidth + 1) bad.push('a box moves sideways: ' + e.className);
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
