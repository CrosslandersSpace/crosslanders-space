import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { heightIn, inGarden, LAID, type PlanId, PLANS } from '../../src/lib/waystation/garden.ts';
import { isHosted, PLACES } from '../../src/lib/waystation/places.ts';
import { placeInPicture } from '../../src/lib/waystation/views.ts';
import { type Browser, openBrowser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
type Box = { name: string; left: number; top: number; right: number; bottom: number };
const meet = (a: Box, b: Box) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
/** Where the face of each resident is, in percent of the picture: from the chin to the forehead. */
const facesOf = (plan: PlanId) =>
	PLACES.filter(({ id }) => isHosted(id)).map(({ id }) => {
		const { x, z } = inGarden(plan, id, LAID[id].host);
		const { size } = PLANS[plan].places[id];
		const eyes = heightIn(plan)(x, z) + LAID[id].eyes * size;
		const [up, down] = [0.25, -0.25].map((more) => placeInPicture([x, eyes + more * size, z], plan));
		return { id, left: up!.left, top: up!.top, bottom: down!.top };
	});

describe.skipIf(!process.env.TEST_BROWSER)('the garden on the front page in a browser (needs a build and TEST_BROWSER)', () => {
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
	const screen = (width: number, height: number) => tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
	const boxes = (selector: string) =>
		tab.run<Box[]>(`[...document.querySelectorAll(${JSON.stringify(selector)})].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => { const { left, top, right, bottom } = e.getBoundingClientRect(); return { name: e.textContent.trim().slice(0, 30), left, top, right, bottom }; })`);
	const mouse = (type: string, { left, right, top, bottom }: Box) => tab.send('Input.dispatchMouseEvent', { type, x: (left + right) / 2, y: (top + bottom) / 2, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });

	it.each(LOCALES)('no sign lies on another one, on the header or on a face, and each is in the window as a whole: %s', { timeout: PATIENCE }, async (locale) => {
		const bad: string[] = [];
		await tab.open(`${site.origin}/${locale}`);
		for (const [width, height] of [[320, 640], [360, 740], [390, 760], [430, 860], [768, 1024], [1024, 768], [1280, 620], [1366, 650], [1920, 960], [2560, 1300]] as const) {
			await screen(width, height);
			const signs = await boxes('.sign a');
			expect(signs).toHaveLength(PLACES.length);
			const header = await boxes('header a, header summary, header button, header input');
			const [picture] = await boxes('[data-part="picture"]');
			const [wide, high] = [picture!.right - picture!.left, picture!.bottom - picture!.top];
			const faces = facesOf(width > height ? 'wide' : 'high').map(({ id, left, top, bottom }): Box => {
				const x = picture!.left + (left / 100) * wide;
				const [a, b] = [picture!.top + (top / 100) * high, picture!.top + (bottom / 100) * high];
				return { name: `face ${id}`, left: x - (b - a) / 2, right: x + (b - a) / 2, top: a, bottom: b };
			});
			for (const [i, sign] of signs.entries()) {
				if (sign.left < 0 || sign.right > width || sign.top < 0 || sign.bottom > height) bad.push(`${width}: ${sign.name} is cut off`);
				for (const other of [...signs.slice(i + 1), ...header, ...faces]) if (meet(sign, other)) bad.push(`${width}: ${sign.name} lies on ${other.name}`);
			}
			for (const face of faces) if (face.left < 0 || face.right > width || header.some((h) => meet(h, face))) bad.push(`${width}: ${face.name} is not to be seen`);
		}
		expect(bad).toEqual([]);
	});

	it('says what a place is when the mouse is on its sign or the keyboard gets there, and opens it with a press', { timeout: PATIENCE }, async () => {
		await tab.open(`${site.origin}/ja`);
		for (const [width, height] of [[1366, 650], [320, 640]] as const) {
			await screen(width, height);
			for (const { id, line, path } of PLACES) {
				const [sign] = await boxes(`.sign.${id} a`);
				expect(await boxes('.sign small')).toEqual([]);
				await mouse('mouseMoved', sign!);
				const [words] = await boxes('.sign small');
				expect(words?.name).toBe(line.ja.slice(0, 30));
				expect(words!.left >= 0 && words!.right <= width && words!.bottom <= height, `${width}: ${id}`).toBe(true);
				await mouse('mousePressed', sign!);
				await mouse('mouseReleased', sign!);
				if (isHosted(id)) {
					await tab.until(`document.querySelector('#${id}').checkVisibility()`);
					await tab.key('Escape');
					await tab.until(`location.hash === '#island'`);
				} else {
					await tab.until(`location.pathname === '/ja/${path}' && document.readyState === 'complete'`);
					await tab.open(`${site.origin}/ja`);
				}
				await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
			}
		}
		await tab.run(`document.querySelector('.sign a').focus({ focusVisible: true })`);
		expect(await boxes('.sign small')).toHaveLength(1);
	});

	describe('the living scene, with somebody else in the place of the thread that draws', () => {
		/** It writes down what it is told, and says at once that it is ready. */
		const STAND_IN = `globalThis.told = []; globalThis.gone = 0; globalThis.Worker = class { constructor() { setTimeout(() => this.onmessage({ data: 'ready' }), 50); } postMessage(what) { told.push(what); } terminate() { gone++; } };`;
		const told = (is: string) => tab.run<Record<string, unknown>[]>(`told.filter((t) => t.is === '${is}').map(({ canvas, ...t }) => t)`);
		const alive = `'alive' in document.querySelector('[data-waystation]').dataset`;
		const visit = async (before = '') => {
			const { identifier } = await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: STAND_IN + before });
			await tab.open(`${site.origin}/ja`);
			await tab.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
		};
		const press = async (selector: string) => {
			const [at] = await boxes(selector);
			await mouse('mousePressed', at!);
			await mouse('mouseReleased', at!);
		};

		it('goes near a place and back, and brings the finer models only then', { timeout: PATIENCE }, async () => {
			await screen(1366, 650);
			await visit();
			await tab.until(alive);
			expect((await told('open'))[0]).toMatchObject({ plan: 'wide', box: { seenWide: 1366 } });
			expect(await told('complete')).toEqual([]);
			await press('.sign.songs a');
			await tab.until(`told.some((t) => t.is === 'fly' && t.to === 'songs' && t.long > 0)`);
			expect(await told('complete')).toHaveLength(1);
			await tab.run('history.back()');
			await tab.until(`told.at(-1).is === 'fly' && told.at(-1).to === 'home'`);
			await press('.sign.world a');
			await tab.until(`told.at(-1).to === 'world'`);
			expect(await told('complete')).toHaveLength(1);
			await tab.key('Escape');
			await tab.until(`told.at(-1).to === 'home'`);
		});
		it('draws nothing behind what covers the whole window', { timeout: PATIENCE }, async () => {
			await screen(1366, 650);
			await visit();
			await tab.until(alive);
			await tab.run(`{ const d = document.createElement('div'); d.id = 'over'; document.body.append(d); d.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:99'; }`);
			await tab.until(`told.findLast((t) => t.is === 'seen')?.seen === false`);
			// Half of the window is free: somebody can see it.
			await tab.run(`document.querySelector('#over').style.left = '50%'`);
			await tab.until(`told.findLast((t) => t.is === 'seen')?.seen === true`);
		});
		it.each([['', 'keeps it'], ['Object.defineProperty(globalThis, "localStorage", { get() { throw new Error("no"); } });', 'forgets it where a browser keeps nothing']])('goes away with the switch in the menu and comes back: %s%s', { timeout: PATIENCE }, async (before) => {
			await screen(1366, 650);
			await visit(before);
			await tab.until(alive);
			const pressed = () => tab.run(`document.querySelector('button[data-scene]').getAttribute('aria-pressed')`);
			await tab.run(`document.querySelector('button[data-scene]').closest('details').open = true`);
			expect(await pressed()).toBe('false');
			await press('button[data-scene]');
			expect([await pressed(), await tab.run(alive), await tab.run('gone')]).toEqual(['true', false, 1]);
			// The picture is there again, and the signs still open their places.
			expect(await tab.run(`getComputedStyle(document.querySelector('.frame canvas, .waystation canvas')).visibility`)).toBe('hidden');
			await visit(before);
			await tab.until(`document.readyState === 'complete'`);
			if (before) return void (await tab.until(alive));
			expect([await pressed(), await told('open')]).toEqual(['true', []]);
			await tab.run(`document.querySelector('button[data-scene]').closest('details').open = true`);
			await press('button[data-scene]');
			await tab.until(alive);
			expect(await pressed()).toBe('false');
		});
		it('does not come for whoever wants less movement', { timeout: PATIENCE }, async () => {
			await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
			await visit();
			await tab.until(`document.readyState === 'complete'`);
			expect(await told('open')).toEqual([]);
			await tab.send('Emulation.setEmulatedMedia', { features: [] });
			await tab.until(alive);
		});
	});
});
