/**
 * Trying on in a real browser, on the site as it is built with the sample data (`npm run build`). The figure is the
 * invented one of the sample; that the two things of the sample can be worn is said only here.
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { readLook } from '../../src/lib/models/scene.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
const m = MESSAGES.en.boards;
const o = m.outfit;
const PLACE = `document.querySelector('[data-outfit]')`;
const part = (name: string) => `${PLACE}.querySelector('[data-part="${name}"]')`;
const board = (name: string) => `document.querySelector('[data-boards] [data-part="${name}"]')`;
/** 1 is for the trunk, 2 for trunk and legs, and both take the one dye of the sample. Each has the shape of another part, so that the figure without them looks different. */
const WORN = `(() => {
	const real = fetch;
	window.fetch = async (...asked) => {
		const answer = await real(...asked);
		if (!/\\/en\\/models$/.test(answer.url)) return answer;
		const wardrobe = await answer.json();
		const [torso, legs] = ['torso', 'legs'].map((name) => wardrobe.person.fills.find((f) => f.covers.includes(name)));
		const places = [{ place: 'item', material: 0, dyes: [] }];
		wardrobe.models = { 1: { ...legs, places, skin: null, covers: torso.covers }, 2: { ...torso, places, skin: null, covers: ['torso', 'legs'] } };
		return new Response(JSON.stringify(wardrobe));
	};
})()`;

describe.runIf(process.env.TEST_BROWSER)('I04V-T: trying on in 3D', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	const tabs: Tab[] = [];
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);
	afterEach(async () => {
		for (const tab of tabs.splice(0)) {
			expect(tab.complaints).toEqual([]);
			// Of what is on a board or in an address only the models themselves are asked for, by their content.
			for (const { url, method } of tab.sent.filter((s) => !/^(data|blob):/.test(s.url))) {
				expect(method).toBe('GET');
				expect(url.slice(site.origin.length)).toMatch(/^\/en\/(items\/studio\?for=boards|names|pieces|models)$|^\/_app\/immutable\/[\w./-]+$|^\/assets\/[0-9a-f]{2}\/[0-9a-f]{64}\.(glb|png)$|^\/favicon\.ico$/);
			}
			await tab.close();
		}
	}, PATIENCE);

	const visit = async (hash = '') => {
		const tab = await browser.tab({ apart: true });
		tabs.push(tab);
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: WORN });
		await tab.open(`${site.origin}/en/items/studio?for=boards${hash}`);
		await tab.until(`!${board('find')}.disabled`);
		return tab;
	};
	const fillBoard = async (tab: Tab, mode: string, ...ids: string[]) => {
		await tab.run(`(() => { ${board('new')}.open = true; ${board('create-name')}.value = 'Walk'; ${board('create-mode')}.value = '${mode}'; ${board('create')}.requestSubmit(); })()`);
		await tab.until(`${board('title')}.textContent === 'Walk'`);
		await tab.run(`(() => { ${board('adding')}.open = true; ${board('search')}.requestSubmit(); })()`);
		await tab.until(`document.querySelector('#put-1')`);
		for (const [i, id] of ids.entries()) {
			await tab.run(`document.querySelector('#put-${id}').click()`);
			await tab.until(`document.querySelectorAll('.board > li').length === ${i + 1}`);
		}
	};
	const show = async (tab: Tab) => {
		await tab.run(`${part('open')}.click()`);
		await tab.until(`'shown' in ${PLACE}.querySelector('canvas').dataset`);
	};
	const worn = (tab: Tab) => tab.run<[boolean, string][]>(`[...${part('pieces')}.querySelectorAll('label')].map((l) => [l.firstElementChild.checked, l.querySelector('small:last-child')?.textContent ?? ''])`);
	const wearing = (tab: Tab, ...ids: string[]) => tab.until(`${PLACE}.dataset.look.split('~')[0].replace(/\\.0(:item\\.\\d+)?/g, '') === '${ids.join('_')}'`);
	const seen = async (tab: Tab) => {
		const clip = await tab.run<object>(`(() => { const c = ${PLACE}.querySelector('canvas'); c.scrollIntoView(); const { x, y, width, height } = c.getBoundingClientRect(); return { x: x + scrollX, y: y + scrollY, width, height }; })()`);
		// The finer drawing comes when nothing has moved for a moment.
		await tab.until(`'still' in ${PLACE}.querySelector('canvas').dataset`);
		await tab.run('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))');
		return (await tab.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } })).data as string;
	};
	const becomes = async (tab: Tab, fine: (now: string) => boolean) => {
		for (let tries = 0; tries < 50; tries++) if (fine(await seen(tab))) return true;
		return false;
	};

	it('is offered for an outfit only, and asks for nothing before the reader does', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		expect(await tab.run(`${PLACE}.hidden`)).toBe(true);
		await fillBoard(tab, 'decoration', '1');
		expect(await tab.run(`${PLACE}.hidden`)).toBe(true);
		await tab.run(`(() => { const s = ${board('mode')}; s.value = 'outfit'; s.dispatchEvent(new Event('change')); })()`);
		await tab.until(`!${PLACE}.hidden`);
		expect(await tab.run(`${part('from')}.textContent`)).toBe(o.board('Walk'));
		expect(tab.sent.filter((r) => /\/models|\/assets\/|view-/.test(r.url.slice(site.origin.length).replace('/_app/immutable/assets/', '')))).toEqual([]);
	});

	it('puts on what fits together, says why the rest is not worn, and takes the choice of the reader', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await fillBoard(tab, 'outfit', '1', '2');
		await show(tab);
		await wearing(tab, '1');
		const [one, other] = await worn(tab);
		expect([one, other![0]]).toEqual([[true, ''], false]);
		expect(other![1]).toMatch(/not worn, because of: ./);
		const first = await seen(tab);
		await tab.run(`${part('pieces')}.querySelectorAll('input')[1].click()`);
		await wearing(tab, '2');
		expect((await worn(tab)).map(([on]) => on)).toEqual([false, true]);
		await tab.run(`${part('pieces')}.querySelectorAll('input')[1].click()`);
		await wearing(tab, '1');
		await tab.run(`${part('pieces')}.querySelectorAll('input')[0].click()`);
		// Nothing of the board: the figure has its own.
		await tab.until(`${PLACE}.dataset.look.startsWith('~')`);
		expect(await becomes(tab, (now) => now !== first)).toBe(true);
	});

	it('follows the board: a dye, and a thing that is taken away', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await fillBoard(tab, 'outfit', '1');
		await show(tab);
		const plain = await seen(tab);
		await tab.run(`(() => { document.querySelector('.board details').open = true; })()`);
		await tab.until(`document.querySelector('.board details form')`);
		const dyes = await tab.run<number>(`document.querySelectorAll('.board details select option').length`);
		if (dyes > 1) {
			await tab.run(`(() => { const s = document.querySelector('.board details select'); s.selectedIndex = 1; s.dispatchEvent(new Event('change')); })()`);
			expect(await becomes(tab, (now) => now !== plain)).toBe(true);
		}
		await tab.run(`document.querySelector('.board [data-part="remove"]').click()`);
		await tab.until(`${PLACE}.dataset.look.startsWith('~')`);
	});

	it('comes back with what is worn when the browser takes the graphics away', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await fillBoard(tab, 'outfit', '1', '2');
		await show(tab);
		await wearing(tab, '1');
		await tab.run(`${PLACE}.querySelector('[data-step=right]').click()`);
		await tab.run('new Promise((done) => setTimeout(done, 800))');
		const now = () => tab.run<string>(`${PLACE}.dataset.look`);
		const [before, picture] = [await now(), await seen(tab)];
		await tab.run(`((c) => { c.wasLost = true; c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); })(${PLACE}.querySelector('canvas'))`);
		await tab.until(`((c) => !c.wasLost && 'shown' in c.dataset)(${PLACE}.querySelector('canvas'))`);
		expect(await now()).toBe(before);
		expect(await becomes(tab, (again) => again === picture)).toBe(true);
		expect(tab.complaints).toEqual([]);
	});

	it('goes into an address that shows the same, and can be kept as a board from there', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await fillBoard(tab, 'outfit', '1');
		await show(tab);
		await tab.run(`(() => { const s = ${PLACE}.querySelector('[data-place=pose]'); s.value = 'walk'; s.dispatchEvent(new Event('change')); })()`);
		await tab.run(`${PLACE}.querySelector('[data-step=right]').click()`);
		await tab.run(`${part('share')}.click()`);
		const address = new URL(await tab.run<string>(`${part('address')}.querySelector('input').value`));
		expect([address.pathname, address.search]).toEqual(['/en/items/studio', '?for=boards']);
		const look = readLook(address.hash.slice('#look='.length))!;
		expect(look).toMatchObject({ things: [{ id: '1' }], person: { pose: 'walk', skin: null }, turn: 35 });
		await becomes(tab, () => true);

		const guest = await visit(address.hash);
		await guest.until(`${part('from')}.textContent === ${JSON.stringify(o.from(1))}`);
		expect(await guest.run(`${part('named')}.children.length`)).toBe(1);
		await show(guest);
		expect(await guest.run(`${PLACE}.dataset.look`)).toBe(await tab.run(`${PLACE}.dataset.look`));
		expect(await guest.run(`${PLACE}.querySelector('[data-place=pose]').value`)).toBe('walk');
		await guest.run(`${part('keep')}.click()`);
		await guest.until(`${board('title')}.textContent === ${JSON.stringify(o.keptAs)}`);
		expect(await guest.run(`[location.hash, document.querySelectorAll('.board > li').length, ${part('from')}.textContent]`)).toEqual(['', 1, o.board(o.keptAs)]);
	});

	it('says so when an address cannot be read, or names what is not there', { timeout: PATIENCE }, async () => {
		const bad = await visit('#look=%3Cscript%3E');
		expect(await bad.run(`[${PLACE}.hidden, ${part('from')}.textContent]`)).toEqual([false, o.badAddress]);
		const other = await visit('#look=98765.0~20,4,1~dance.skin-99');
		await show(other);
		expect((await worn(other))[0]).toEqual([false, ` (${o.noModel})`]);
		expect(await other.run(`${PLACE}.querySelector('[data-place=pose]').value`)).toBe('stand');
	});

	it('fits on the smallest phone, with parts that a finger can hit', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await fillBoard(tab, 'outfit', '1', '2');
		await show(tab);
		await tab.run(`${part('share')}.click()`);
		expect(await tab.run('document.documentElement.scrollWidth <= document.documentElement.clientWidth')).toBe(true);
		expect(await tab.run(`[...document.querySelectorAll('[data-outfit] :is(button, select, label:has(input), input:not([type=checkbox]))')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 43.5).map((e) => e.outerHTML.slice(0, 80))`)).toEqual([]);
	});
});
