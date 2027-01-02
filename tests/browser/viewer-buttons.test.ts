/**
 * The buttons of the 3D view, in a real browser with a real mouse, on the site as it is built with the sample data
 * (`npm run build`). Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openItem, openModel, openMoves } from '../fixtures/drawn.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
const m = MESSAGES.ja.models;
const PLACE = `document.querySelector('[data-model]')`;
const CANVAS = `${PLACE}.querySelector('canvas')`;
const part = (name: string) => `${PLACE}.querySelector('[data-part="${name}"]')`;
const sign = (name: string) => `${PLACE}.querySelector('[data-step="${name}"]')`;

describe.runIf(process.env.TEST_BROWSER)('the buttons of the 3D view', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);

	const visit = async (path: string, [width, height]: readonly [number, number]) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
		await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
		await tab.open(site.origin + path);
		if (path.endsWith('#items')) await openItem(tab, '/ja/items/2');
		await openModel(tab);
		return tab;
	};
	/** A press where the thing is now. Nothing is moved into sight for it. */
	const press = async (tab: Tab, element: string) => {
		const [x, y] = await tab.run<[number, number]>(`(({ x, y, width, height }) => [x + width / 2, y + height / 2])(${element}.getBoundingClientRect())`);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
	};
	/** Which of these a finger would not meet in all four corners and in the middle. */
	const outOfSight = (tab: Tab, elements: string) =>
		tab.run<string[]>(`[...${elements}].filter((b) => b.checkVisibility({ visibilityProperty: true })).filter((b) => {
			const { left, top, right, bottom } = b.getBoundingClientRect();
			const [w, h] = [(right - left) / 4, (bottom - top) / 4];
			return [[left + w, top + h], [right - w, top + h], [left + w, bottom - h], [right - w, bottom - h], [(left + right) / 2, (top + bottom) / 2]].some(([x, y]) => !b.contains(document.elementFromPoint(x, y)));
		}).map((b) => b.outerHTML)`);
	const names = (tab: Tab) => tab.run<string[]>(`[...${part('views')}.children].filter((b) => b.checkVisibility({ visibilityProperty: true })).map((b) => b.dataset.part)`);

	for (const [where, path] of [['on the page of an item', '/ja/items/2'], ['on the card in the scene', '/ja#items']] as const)
		for (const size of [[1366, 650], [390, 760]] as const)
			it(`has the choices first and in sight ${where} at ${size.join(' x ')}`, { timeout: PATIENCE }, async () => {
				const tab = await visit(path, size);
				// The sample does not say where the cells of its lamp lie. A thing where it does has this button too.
				await tab.run(`void (${part('cells')}.hidden = false)`);
				expect(await names(tab)).toEqual(['same', 'cells', 'dark', 'lamp']);
				expect(await outOfSight(tab, `${part('views')}.children`)).toEqual([]);
				await press(tab, part('dark'));
				await tab.until(`${part('dark')}.ariaPressed === 'true'`);
				expect(await outOfSight(tab, `${part('views')}.children`)).toEqual([]);
				// The thing alone at first, so that it is large. How many cells it takes stands under it only with them.
				const line = `[${part('cells')}.ariaPressed, ${part('size')}.checkVisibility()]`;
				expect(await tab.run(line)).toEqual(['false', false]);
				await press(tab, part('cells'));
				expect(await tab.run(line)).toEqual(['true', true]);
				await press(tab, part('cells'));
				expect(await tab.run(line)).toEqual(['false', false]);
				for (const name of ['same', 'cells', 'lamp']) {
					const before = await tab.run<string>(`${part(name)}.ariaPressed`);
					await press(tab, part(name));
					expect(await tab.run(`${part(name)}.ariaPressed`), name).not.toBe(before);
				}
				expect(tab.complaints).toEqual([]);
				await tab.close();
			});

	for (const [where, path] of [['on the page of an item', '/ja/items/2'], ['on the card in the scene', '/ja#items']] as const)
		for (const size of [[1366, 650], [390, 760]] as const)
			it(`leaves each button where it is while another one works ${where} at ${size.join(' x ')}: a second press must not go past it`, { timeout: PATIENCE }, async () => {
				const tab = await visit(path, size);
				await tab.run(`void (${part('cells')}.hidden = false)`);
				const at = `[...${part('views')}.children].filter((b) => b.checkVisibility({ visibilityProperty: true })).map((b) => (({ x, y, width, height }) => [b.dataset.part, x, y, width, height].join(' '))(b.getBoundingClientRect()))`;
				const first = await tab.run<string[]>(at);
				for (const name of ['same', 'cells', 'dark', 'lamp', 'cells', 'same', 'lamp', 'dark']) {
					// In one step with the press, and so before anything has come that it asks for.
					const during = await tab.run<string[]>(`(${part(name)}.click(), ${at})`);
					expect(first.filter((b) => !during.includes(b)), `${name}, while it works`).toEqual([]);
					await tab.until(`!${part('status')}.classList.contains('waits')`);
					const after = await tab.run<string[]>(at);
					expect(first.filter((b) => !after.includes(b)), `${name}, when it is done`).toEqual([]);
				}
				await tab.close();
			});

	it('turns and comes closer by the signs behind the round button, each with a name', { timeout: PATIENCE }, async () => {
		const tab = await visit('/ja/items/2', [390, 760]);
		await tab.run(`${CANVAS}.scrollIntoView({ block: 'center', behavior: 'instant' })`);
		// Nothing lies over the picture until they are asked for.
		expect(await tab.run(`[...${PLACE}.querySelectorAll('.steps button, .zooms button')].filter((b) => b.checkVisibility()).length`)).toBe(0);
		await openMoves(tab);
		expect(await outOfSight(tab, `${PLACE}.querySelectorAll('.steps button')`)).toEqual([]);
		expect(await tab.run(`[...${PLACE}.querySelectorAll('.steps button')].map((b) => b.ariaLabel)`)).toEqual([m.left, m.right, m.up, m.down, m.aboutView]);
		// What is used most stands over the picture, and the way back once there is one.
		const always = `[...${PLACE}.querySelectorAll('.zooms button')].filter((b) => b.checkVisibility({ visibilityProperty: true })).map((b) => b.ariaLabel)`;
		expect(await tab.run(always)).toEqual([m.nearer, m.farther]);
		const view = () => tab.run<string>(`${PLACE}.dataset.look.split('~')[1]`);
		const start = await view();
		const [turn, lift, near] = start.split(',').map(Number) as [number, number, number];
		const wanted: [string, string][] = [
			['right', `${turn + 15},${lift},${near}`],
			['left', start],
			['up', `${turn},${lift + 10},${near}`],
			['down', start],
			['nearer', `${turn},${lift},${near * 1.25}`],
			['farther', start],
			['left', `${turn - 15},${lift},${near}`],
			['reset', start]
		];
		for (const [name, there] of wanted) {
			await press(tab, sign(name));
			expect(await view(), name).toBe(there);
			expect(await tab.run<string[]>(always), name).toHaveLength(there === start ? 2 : 3);
		}
		// Between the signs the picture takes the mouse.
		expect(await tab.run(`((r) => document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === ${CANVAS})(${CANVAS}.getBoundingClientRect())`)).toBe(true);
		await tab.close();
	});

	it('comes closer with a double click and goes back with another, and the right button moves the picture without turning it', { timeout: PATIENCE }, async () => {
		const tab = await visit('/ja/items/2', [1366, 768]);
		await openMoves(tab);
		await tab.run(`${CANVAS}.scrollIntoView({ block: 'center', behavior: 'instant' })`);
		const view = () => tab.run<string>(`${PLACE}.dataset.look.split('~')[1]`);
		const start = await view();
		const [x, y] = await tab.run<[number, number]>(`(({ x, y, width, height }) => [x + width / 2, y + height / 2])(${CANVAS}.getBoundingClientRect())`);
		const mouse = (type: string, more: object) => tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...more });
		const twice = async () => {
			for (const clickCount of [1, 2]) for (const type of ['mousePressed', 'mouseReleased']) await mouse(type, { clickCount });
		};
		await twice();
		expect((await view()).split(',').map(Number)[2]).toBe(Number(start.split(',')[2]) * 2);
		await twice();
		expect(await view()).toBe(start);
		const moved = `${PLACE}.hasAttribute('data-moved')`;
		expect(await tab.run(moved)).toBe(false);
		await mouse('mousePressed', { button: 'right', buttons: 2 });
		await mouse('mouseMoved', { button: 'right', buttons: 2, x: x + 30 });
		await mouse('mouseReleased', { button: 'right', x: x + 30 });
		expect([await view(), await tab.run(moved)]).toEqual([start, true]);
		await press(tab, sign('reset'));
		expect([await view(), await tab.run(moved)]).toEqual([start, false]);
		await mouse('mousePressed', { buttons: 1 });
		await mouse('mouseMoved', { buttons: 1, x: x + 30 });
		await mouse('mouseReleased', { x: x + 30 });
		expect(await view()).not.toBe(start);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('has no word in sight while it waits, and none when it is there', { timeout: PATIENCE }, async () => {
		const tab = await visit('/ja/items/2', [390, 760]);
		const line = part('status');
		const inSight = `[...${line}.childNodes].filter((n) => !n.classList?.contains('raw')).map((n) => n.textContent).join('')`;
		expect(await tab.run(`[${line}.textContent, ${inSight}, ${line}.classList.contains('waits')]`)).toEqual([m.ready, '', false]);
		await tab.run(`void ${part('close')}.click()`);
		expect(await tab.run(`(${part('open')}.click(), [${line}.textContent, ${inSight}, ${line}.classList.contains('waits'), getComputedStyle(${line}, '::before').content !== 'none'])`)).toEqual([m.loading, '', true, true]);
		await tab.until(`!${line}.classList.contains('waits')`);
		await tab.close();
	});

	it('says how to turn behind the question mark, and Escape closes only that', { timeout: PATIENCE }, async () => {
		const tab = await visit('/ja#items', [390, 760]);
		const hint = `document.getElementById('model-how')`;
		await tab.run(`${CANVAS}.scrollIntoView({ block: 'center', behavior: 'instant' })`);
		expect(await tab.run(`${hint}.checkVisibility()`)).toBe(false);
		await openMoves(tab);
		await press(tab, `${PLACE}.querySelector('.about')`);
		expect(await tab.run(`[${hint}.checkVisibility(), ${hint}.textContent]`)).toEqual([true, m.how]);
		// All that is said about the view is there, and nowhere else.
		expect(await tab.run(`[...${PLACE}.querySelectorAll('.note')].filter((p) => !p.closest('[popover]')).map((p) => p.textContent)`)).toEqual([]);
		await tab.key('Escape');
		await tab.until(`!${hint}.checkVisibility()`);
		expect(await tab.run(`[${CANVAS}.checkVisibility(), location.hash]`)).toEqual([true, '#items']);
		await tab.close();
	});
});
