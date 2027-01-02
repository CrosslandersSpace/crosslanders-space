import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { isTalking } from '../../src/lib/talk/first.ts';
import { heightIn, inGarden, LAID, type PlanId, PLANS } from '../../src/lib/waystation/garden.ts';
import { isHosted, PLACES } from '../../src/lib/waystation/places.ts';
import { placeInPicture } from '../../src/lib/waystation/views.ts';
import { type Browser, openBrowser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';
import { MANY } from '../fixtures/shelves.ts';

const PATIENCE = 120_000;
type Box = { name: string; left: number; top: number; right: number; bottom: number };
const meet = (a: Box, b: Box) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
/** Metres from the eyes to the chin and to the forehead, and to the belt. */
const [FACE, BODY] = [0.25, 0.7];
/** Where the face of each resident is, in percent of the picture: from the chin to the forehead. */
const facesOf = (plan: PlanId) =>
	PLACES.filter(({ id }) => isHosted(id)).map(({ id }) => {
		const { x, z } = inGarden(plan, id, LAID[id].host);
		const { size } = PLANS[plan].places[id];
		const eyes = heightIn(plan)(x, z) + LAID[id].eyes * size;
		const [up, down] = [FACE, -FACE].map((more) => placeInPicture([x, eyes + more * size, z], plan));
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

	it.each(['ja', 'de'])('leaves the face of whoever speaks free, also with full shelves and long answers, and the upper body beside a list: %s', { timeout: PATIENCE }, async (locale) => {
		const full = await browser.tab({ apart: true });
		await full.send('Page.addScriptToEvaluateOnNewDocument', { source: MANY });
		const bad: string[] = [];
		await full.open(`${site.origin}/${locale}`);
		for (const [width, height] of [[1366, 650], [1920, 1000], [1024, 768], [390, 760], [360, 640]] as const) {
			await full.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
			const plan = width > height ? 'wide' : 'high';
			for (const { id } of PLACES.filter(({ id }) => isHosted(id))) {
				await full.run(`location.hash = '${id}'`);
				const rows = id === 'items' ? `document.querySelector('#items [data-part="every"] .results')` : `document.querySelector('#${id} [data-songs] .results')`;
				await full.until(`document.querySelector('#${id}').checkVisibility() && (${!['items', 'songs'].includes(id)} || ${rows}?.childElementCount > 4)`);
				const [seen, picture] = await full.run<[number[], number[]]>(`['frame', 'picture'].map((p) => { const { left, top, width, height } = document.querySelector('[data-part="' + p + '"]').getBoundingClientRect(); return [left, top, width, height]; })`);
				const { x, z } = inGarden(plan, id, LAID[id].host);
				const { size } = PLANS[plan].places[id];
				const eyes = heightIn(plan)(x, z) + LAID[id].eyes * size;
				const at = (more: number) => {
					const { left, top } = placeInPicture([x, eyes + more * size, z], plan, id, seen[2]! / seen[3]!, seen[3]! / picture[3]!);
					return { x: seen[0]! + (left / 100) * seen[2]!, y: seen[1]! + (top / 100) * seen[3]! };
				};
				const [up, down] = [at(FACE), at(plan === 'wide' && ['items', 'songs'].includes(id) ? -BODY : -FACE)];
				const half = at(-FACE).y - at(0).y;
				const face: Box = { name: 'face', left: up.x - half, right: up.x + half, top: up.y, bottom: down.y };
				if (face.left < 0 || face.right > width || face.bottom > height) bad.push(`${locale} ${width} ${id}: the face is not in the window`);
				const answers = `document.querySelector('#${id} [data-screen]')`;
				for (const state of ['', ...(isTalking(id) ? ['answer'] : []), ...(['items', 'songs'].includes(id) ? ['card'] : [])]) {
					if (state === 'card') {
						await full.run(`${rows}.querySelector('a').click()`);
						await full.until(`document.querySelector('#${id} [data-pane="facts"]')?.checkVisibility()`);
					} else if (state) {
						await full.run(`document.querySelector('#${id} .choices a:not(.go)').click()`);
						await full.until(`${answers}?.checkVisibility() && document.querySelector('#${id} [data-screen] .piece')`);
						// As long as the longest there could be.
						await full.run(`document.querySelectorAll('#${id} [data-screen] .piece p').forEach((p) => (p.textContent = 'A long answer of this site. '.repeat(24)))`);
					}
					// The dots of what still loads have no end.
					await full.run(`Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {})))`);
					const lying = await full.run<Box[]>(`[...document.querySelectorAll('header a, header summary, header button, header input, #${id} .back, #${id} .says, #${id} .asks a, #${id} .bubble, #${id} .below, #${id} .choices a, #${id} .hi, #${id} [data-pane], #${id} [data-back]')].filter((e) => e.checkVisibility()).map((e) => { let { left, top, right, bottom } = e.getBoundingClientRect(); for (let p = e.parentElement; p; p = p.parentElement) if (getComputedStyle(p).overflowY !== 'visible') { const r = p.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); } return { name: (e.className + ' ' + e.textContent.trim()).slice(0, 30), left, top, right, bottom }; }).filter((b) => b.bottom > b.top)`);
					for (const other of lying) if (meet(face, other)) bad.push(`${locale} ${width} ${id}${state}: ${other.name} lies on the face, ${Math.round(face.top)} to ${Math.round(face.bottom)} from ${Math.round(other.top)}`);
					if (state) {
						await full.run('history.back()');
						await full.until(state === 'card' ? `!document.querySelector('#${id} [data-pane="facts"]')` : `!${answers}`);
					}
				}
			}
		}
		expect(bad.join('\n')).toBe('');
		await full.close();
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

	it('opens each menu of the header and the line at the foot with one press, by mouse and by keyboard, on a phone and on a PC', { timeout: PATIENCE }, async () => {
		for (const [width, height] of [[390, 760], [1366, 650]] as const) {
			await tab.open(`${site.origin}/ja`);
			await screen(width, height);
			const count = await tab.run<number>(`document.querySelectorAll('.shell > :is(header, footer) details').length`);
			expect(count).toBeGreaterThan(2);
			for (let i = 0; i < count; i++) {
				const menu = `document.querySelectorAll('.shell > :is(header, footer) details')[${i}]`;
				const inside = () => tab.run<boolean>(`(() => { const inner = ${menu}.querySelector(':scope > :not(summary)'); const { width, height } = inner.getBoundingClientRect(); return ${menu}.open && inner.checkVisibility() && width > 40 && height > 10; })()`);
				// What lies in the foot can be reached only when that is open.
				if (!(await tab.run<boolean>(`${menu}.querySelector('summary').checkVisibility()`))) continue;
				expect(await inside()).toBe(false);
				const press = async () => {
					const [x, y] = await tab.run<[number, number]>(`(() => { const s = ${menu}.querySelector('summary'); s.scrollIntoView({ block: 'nearest' }); const { left, top, width, height } = s.getBoundingClientRect(); return [left + width / 2, top + height / 2]; })()`);
					for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
				};
				await press();
				expect(await inside(), `${width}: menu ${i} by mouse`).toBe(true);
				await press();
				expect(await inside(), `${width}: menu ${i} closed`).toBe(false);
				await tab.run(`${menu}.querySelector('summary').focus()`);
				await tab.key('Enter');
				expect(await inside(), `${width}: menu ${i} by keyboard`).toBe(true);
				// The foot stays open for what lies in it.
				if (await tab.run<boolean>(`${menu}.closest('header') !== null`)) await tab.key('Enter');
			}
		}
	});

	describe('the living scene, with somebody else in the place of the thread that draws', () => {
		/** It writes down what it is told, and says at once that it is ready. */
		const STAND_IN = `globalThis.told = []; globalThis.gone = 0; globalThis.Worker = class { constructor() { setTimeout(() => this.onmessage({ data: 'ready' }), 50); } postMessage(what) { told.push(what); } terminate() { gone++; } };`;
		const told = (is: string) => tab.run<Record<string, unknown>[]>(`told.filter((t) => t.is === '${is}').map(({ canvas, ...t }) => t)`);
		const alive = `'alive' in document.querySelector('[data-waystation]').dataset`;
		/** Once in many runs it never came. What the page asks of the device stands in the error then. */
		const comes = async () => {
			try {
				await tab.until(alive);
			} catch (error) {
				throw new Error(`${String(error)} ${JSON.stringify(await tab.run(`({ calm: matchMedia('(prefers-reduced-motion: reduce)').matches, line: navigator.connection?.effectiveType, saves: navigator.connection?.saveData, kept: (() => { try { return localStorage.getItem('scene'); } catch { return 'no'; } })(), world: Object.keys(document.querySelector('[data-waystation]').dataset), told: globalThis.told?.length, gone: globalThis.gone, state: document.readyState })`))}`, { cause: error });
			}
		};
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
			await comes();
			expect((await told('open'))[0]).toMatchObject({ plan: 'wide', box: { seenWide: 1366 } });
			expect(await told('complete')).toEqual([]);
			await press('.sign.songs a');
			await tab.until(`told.some((t) => t.is === 'fly' && t.to === 'songs' && t.long > 0)`);
			expect(await told('complete')).toHaveLength(1);
			await tab.run('history.back()');
			await tab.until(`told.findLast((t) => t.is === 'fly').to === 'home'`);
			await press('.sign.world a');
			await tab.until(`told.findLast((t) => t.is === 'fly').to === 'world'`);
			expect(await told('complete')).toHaveLength(1);
			await tab.key('Escape');
			await tab.until(`told.findLast((t) => t.is === 'fly').to === 'home'`);
		});
		/** The invented release has no pictures of the garden. This one comes when `globalThis.come()` is called. */
		const PICTURE = `(() => { const near = document.createElement('picture'); near.className = 'near'; const i = document.createElement('img'); i.loading = 'lazy'; near.append(i); document.querySelector('#fashion').prepend(near); globalThis.near = i; const here = new Promise((done) => { globalThis.come = done; }); i.decode = () => here; })()`;
		it('is asked for only when somebody stays or opens a place, and never on a line that saves', { timeout: PATIENCE }, async () => {
			await screen(1366, 650);
			await visit();
			await tab.until(`document.readyState === 'complete'`);
			// Whoever does something every second is on the way.
			for (let i = 0; i < 6; i++) {
				await new Promise((done) => setTimeout(done, 1000));
				await tab.key('ArrowRight');
			}
			expect(await told('open')).toEqual([]);
			await comes();
			expect(await told('complete')).toEqual([]);

			await visit();
			await tab.until(`document.readyState === 'complete'`);
			await tab.run(PICTURE);
			await press('.sign.fashion a');
			await new Promise((done) => setTimeout(done, 5000));
			// The picture of the place first, however long it takes.
			expect([await tab.run('near.loading'), await told('open')]).toEqual(['eager', []]);
			await tab.run('come()');
			await comes();
			await tab.until(`told.some((t) => t.is === 'complete')`);
			// The picture of the garden is where it was.
			expect(await tab.run(`document.querySelector('[data-part="picture"]').getAnimations().length`)).toBe(0);

			await visit(`Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' } });`);
			await tab.until(`document.readyState === 'complete'`);
			await press('.sign.fashion a');
			await new Promise((done) => setTimeout(done, 5000));
			expect([await told('open'), await told('complete')]).toEqual([[], []]);
		});
		it('goes nearer by itself until the picture of the place is there', { timeout: PATIENCE }, async () => {
			await screen(1366, 650);
			await visit();
			await tab.until(`document.readyState === 'complete'`);
			const wide = () => tab.run<number>(`document.querySelector('[data-part="picture"]').getBoundingClientRect().width`);
			const before = await wide();
			await tab.run(PICTURE);
			await press('.sign.fashion a');
			await tab.until(`document.querySelector('[data-part="picture"]').getBoundingClientRect().width > ${before * 1.5}`);
			// Whoever goes back at once sees the whole garden.
			await tab.key('Escape');
			await tab.until(`document.querySelector('[data-part="picture"]').getAnimations().length === 0`);
			expect(await wide()).toBeCloseTo(before, 0);
		});
		it('stands at the place already when it comes after the press', { timeout: PATIENCE }, async () => {
			await screen(1366, 650);
			await visit(`globalThis.Worker = class { constructor() { globalThis.ready = () => this.onmessage({ data: 'ready' }); } postMessage(what) { told.push(what); } terminate() {} };`);
			await tab.until(`told.some((t) => t.is === 'open')`);
			await press('.sign.fashion a');
			await tab.until(`told.findLast((t) => t.is === 'fly').to === 'fashion'`);
			expect((await told('fly')).at(-1)).toMatchObject({ long: 0 });
			await tab.run('ready()');
			await comes();
			await tab.key('Escape');
			await tab.until(`told.findLast((t) => t.is === 'fly').to === 'home'`);
			expect((await told('fly')).at(-1)!.long).toBeGreaterThan(0);
		});
		it('draws nothing behind what covers the whole window', { timeout: PATIENCE }, async () => {
			await screen(1366, 650);
			await visit();
			await comes();
			await tab.run(`{ const d = document.createElement('div'); d.id = 'over'; document.body.append(d); d.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:99'; }`);
			await tab.until(`told.findLast((t) => t.is === 'seen')?.seen === false`);
			// Half of the window is free: somebody can see it.
			await tab.run(`document.querySelector('#over').style.left = '50%'`);
			await tab.until(`told.findLast((t) => t.is === 'seen')?.seen === true`);
		});
		it.each([['', 'keeps it'], ['Object.defineProperty(globalThis, "localStorage", { get() { throw new Error("no"); } });', 'forgets it where a browser keeps nothing']])('goes away with the switch in the menu and comes back: %s%s', { timeout: PATIENCE }, async (before) => {
			await screen(1366, 650);
			await visit(before);
			await comes();
			const pressed = () => tab.run(`document.querySelector('button[data-scene]').getAttribute('aria-pressed')`);
			await tab.run(`document.querySelector('button[data-scene]').closest('details').open = true`);
			expect(await pressed()).toBe('false');
			await press('button[data-scene]');
			expect([await pressed(), await tab.run(alive), await tab.run('gone')]).toEqual(['true', false, 1]);
			// The picture is there again, and the signs still open their places.
			expect(await tab.run(`getComputedStyle(document.querySelector('.frame canvas, .waystation canvas')).visibility`)).toBe('hidden');
			await visit(before);
			await tab.until(`document.readyState === 'complete'`);
			if (before) return comes();
			expect([await pressed(), await told('open')]).toEqual(['true', []]);
			await tab.run(`document.querySelector('button[data-scene]').closest('details').open = true`);
			await press('button[data-scene]');
			await comes();
			expect(await pressed()).toBe('false');
		});
		it('does not come for whoever wants less movement', { timeout: PATIENCE }, async () => {
			await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
			await visit();
			await tab.until(`document.readyState === 'complete'`);
			expect(await told('open')).toEqual([]);
			await tab.send('Emulation.setEmulatedMedia', { features: [] });
			await comes();
		});
	});
});
