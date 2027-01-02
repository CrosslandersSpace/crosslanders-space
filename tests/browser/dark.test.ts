/**
 * The dark room of the 3D view, in a real browser, with invented lamps on the site as it is built with the sample data
 * (`npm run build`). Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Lamp, Point } from '../../src/lib/contracts/assets.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { glb, model, strip } from '../../src/lib/models/make.ts';
import type { Shown } from '../../src/lib/models/scene.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { click, eye, look, openItem, openModel, type Picture, rgb } from '../fixtures/drawn.ts';
import { openPreview } from '../fixtures/preview.ts';
import { BLOOM, lightOn, lit, reaches } from '../../src/viewer/light.ts';
import { GRADES, seasonAt } from '../../src/lib/season.ts';
import { risenAt, type Sheet } from '../../src/viewer/sheets.ts';

const PATIENCE = 120_000;
const PLACE = `document.querySelector('[data-model]')`;
const CANVAS = `${PLACE}.querySelector('canvas')`;
const part = (name: string) => `${PLACE}.querySelector('[data-part="${name}"]')`;
type Colour = [number, number, number];
/** The room without any light. */
const ROOM = [0x00, 0x11, 0x2d];

describe.runIf(process.env.TEST_BROWSER)('the dark room', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);

	/** Two black and white halves, one above the other. */
	const halves = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16"/><rect width="16" height="8" fill="#fff"/></svg>')}`;
	const white = `data:image/png;base64,${Buffer.from(strip([[255, 255, 255]])).toString('base64')}`;
	const FLAME = { shape: white, noise: halves, bands: [{ to: 0.4, rgba: [233, 206, 103, 255] as [number, number, number, number] }, { to: 1, rgba: [239, 75, 44, 0] as [number, number, number, number] }], top: [1, 1, 1] as [number, number, number], bottom: [1, 1, 1] as [number, number, number], noise_scale: 0.5, erode: 1, speed: 0.5, size: [0.3, 0.3] as [number, number] };

	/** The sample's lamp, or a small block with another one. `step`: milliseconds that the clock of the page goes on each time it is read, so that a machine without a graphics card is as fast or as slow as any. */
	const visit = async (what?: Lamp | { change: Partial<Shown>; bytes: Uint8Array }, calm = true, step?: number) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 900, deviceScaleFactor: 1, mobile: false });
		await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' }] });
		if (step) await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ let time = 0; performance.now = () => (time += ${step}); window.letPass = (ms) => void (time += ms); }` });
		if (what) {
			const made = model([{ least: [-0.5, 0, -0.5], most: [0.5, 0.05, 0.5], material: 0, colour: 0 }], [strip([[120, 120, 120]])]);
			const { change, bytes }: { change: Partial<Shown>; bytes: Uint8Array } = 'change' in what ? what : { bytes: made.bytes, change: { flames: { candle: FLAME }, models: [{ path: '/invented/block', bytes: 1, places: [], skin: null, pattern: [], box: made.box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null }, lamp: what }] } };
			await tab.send('Page.addScriptToEvaluateOnNewDocument', {
				source: `(() => {
					const real = fetch;
					window.fetch = async (asked, ...more) => {
						const path = new URL(asked.url ?? asked, location).pathname;
						if (path === '/invented/block') return new Response(Uint8Array.from(atob('${Buffer.from(bytes).toString('base64')}'), (c) => c.charCodeAt(0)));
						const answer = await real(asked, ...more);
						return path === '/en/models/2' ? new Response(JSON.stringify({ ...(await answer.json()), ...${JSON.stringify(change)} })) : answer;
					};
				})()`
			});
		}
		await tab.open(`${site.origin}/en/items/2`);
		await openModel(tab);
		return tab;
	};
	/** After a change the drawing starts again. Its fade has ended, too. */
	const press = async (tab: Tab, name: string) => {
		await click(tab, part(name), 'true');
		await tab.run('new Promise((done) => setTimeout(done, 400))');
		await tab.until(`'still' in ${CANVAS}.dataset`);
	};
	const brightness = (picture: Picture) => picture.points.reduce((sum, n, i) => (i % 4 === 3 ? sum : sum + n), 0) / (picture.width * picture.height * 3);

	it('is dark, with a lamp to turn off and on again, by keyboard too', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		const day = await look(tab);
		expect(await tab.run(`[${part('lamp')}.checkVisibility(), ${part('lamp')}.ariaPressed, ${part('dark-note')}.checkVisibility(), ${part('dark-note')}.closest('[popover]') !== null]`)).toEqual([true, 'true', false, true]);
		// By day it is turned off and on with a real press, too, and what it was stays in the dark.
		await press(tab, 'lamp');
		const unlit = await look(tab);
		expect(await tab.run(`${part('lamp')}.ariaPressed`)).toBe('false');
		expect(brightness(unlit)).toBeLessThan(brightness(day));
		await press(tab, 'lamp');
		expect(brightness(await look(tab))).toBeCloseTo(brightness(day), 1);
		await press(tab, 'dark');
		expect(await tab.run(`[${part('dark')}.ariaPressed, ${part('lamp')}.checkVisibility({ visibilityProperty: true }), ${part('lamp')}.ariaPressed]`)).toEqual(['true', true, 'true']);
		const on = await look(tab);
		expect(rgb(on, on.width >> 1, 3)).toEqual(ROOM);
		expect(brightness(on)).toBeLessThan(brightness(day) / 2);
		await tab.run(`${part('lamp')}.focus()`);
		await tab.key(' ');
		await tab.run('new Promise((done) => setTimeout(done, 400))');
		const off = await look(tab);
		expect(await tab.run(`${part('lamp')}.ariaPressed`)).toBe('false');
		expect(brightness(off)).toBeLessThan(brightness(on) - 3);
		await tab.key(' ');
		await tab.run('new Promise((done) => setTimeout(done, 400))');
		expect(brightness(await look(tab))).toBeCloseTo(brightness(on), 1);
		await press(tab, 'dark');
		// By day everything is as it was.
		expect(brightness(await look(tab))).toBeCloseTo(brightness(day), 3);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('has by day only a soft shadow where a thing stands, which ends before the edge of the picture from near too', { timeout: PATIENCE }, async () => {
		const made = model([{ least: [-0.5, 0, -0.5], most: [0.5, 1, 0.5], material: 0, colour: 0 }], [strip([[200, 40, 40]])]);
		const change: Partial<Shown> = { models: [{ path: '/invented/block', bytes: 1, places: [], skin: null, pattern: [], box: made.box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }], dyes: {} };
		const tab = await visit({ change, bytes: made.bytes });
		/** How much darker than the paper, in all three colours alike: that is no point of the block, nor of its lines. */
		const shade = (picture: Picture, x: number, y: number) => {
			const paper = rgb(picture, picture.width >> 1, 2);
			const darker = rgb(picture, x, y).map((c, i) => paper[i]! - c);
			return Math.max(...darker) - Math.min(...darker) < 40 && Math.max(...darker) < 130 ? Math.max(...darker) : 0;
		};
		const first = await look(tab);
		const on = eye(first, [0, 0.5, 0], Math.sqrt(3) / 2);
		const at = (x: number, z: number) => shade(first, ...(on(x, 0, z).map(Math.floor) as [number, number]));
		// Right before its front it is dark, a little further less so, and further on there is nothing.
		expect(at(0, 0.53)).toBeGreaterThan(25);
		expect(at(0, 0.6)).toBeGreaterThan(8);
		expect(at(0, 0.6)).toBeLessThan(at(0, 0.53));
		expect(at(0, 0.8)).toBeLessThan(3);
		for (let near = 0; near < 4; near++) {
			const { width, height, ...rest } = await look(tab);
			const picture = { width, height, ...rest };
			const edge = [...Array.from({ length: width - 80 }, (_, i) => [i + 40, height - 2] as const), ...Array.from({ length: height - 80 }, (_, i) => [[1, i + 40], [width - 2, i + 40]] as const).flat()];
			// Where a line of the block meets the edge there may be a point between its colour and the paper.
			expect(edge.filter(([x, y]) => shade(picture, x, y) > 6).length, `${near} steps nearer`).toBeLessThan(8);
			await tab.run(`(delete ${CANVAS}.dataset.still, ${PLACE}.querySelector('[data-step=nearer]').click())`);
		}
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('gets darker away from the lamp as the numbers say, and has no light of it on the ground', { timeout: PATIENCE }, async () => {
		const light = { at: [0, 0.3, 0] as Point, colour: [1, 1, 1] as Colour, strength: 0.9, radius: 0.6, exponent: 2 };
		const tab = await visit({ switch: true, fade: null, glow: [], lights: [light], flames: [] });
		await press(tab, 'dark');
		const picture = await look(tab);
		const on = eye(picture, [0, 0.025, 0], Math.hypot(1, 0.05, 1) / 2);
		const at = (x: number, y: number, z: number) => rgb(picture, ...(on(x, y, z).map(Math.floor) as [number, number]));
		// On the upper side of the plate. What spreads over the picture is a little more light, nearly the same in all these points.
		const spots = ([[0, 0], [0.15, 0], [0.25, 0.1], [0.35, 0], [0.4, 0.2], [-0.4, 0.3]] as const).map(([x, z]) => ({ here: at(x, 0.05, z), falls: light.strength * reaches(Math.hypot(x, 0.25, z), light) }));
		const night = lightOn({ night: true });
		// It has the colour of what it comes from: the moonlight and about half of the lamp, each channel as much of it as the bells take.
		const spread = night.map((n, c) => (n + light.strength / 2) * BLOOM.bells.reduce((sum, { strong }) => sum + strong[c as 0 | 1 | 2], 0));
		const off = (more: number) => Math.max(...spots.flatMap(({ here, falls }) => lit([120 / 255, 120 / 255, 120 / 255], night.map((n, c) => n + falls + more * spread[c]!) as Colour, GRADES[seasonAt(Date.now())], true).map((c, i) => Math.abs(c * 255 - here[i]!))));
		const least = Math.min(...Array.from({ length: 41 }, (_, i) => off(i / 40)));
		expect(least, JSON.stringify(spots)).toBeLessThan(6);
		expect(spots[0]!.here[1]).toBeGreaterThan(spots.at(-1)!.here[1] + 20);
		// Beside the plate there is at most what spreads, so nothing that is as bright as the plate near by.
		expect(at(0.7, 0, 0)[1]).toBeLessThan(ROOM[1]! + 30);
		await tab.close();
	});

	it('has light beside what glows, by night and with the lamp only, which ends before the edge of the picture', { timeout: PATIENCE }, async () => {
		const made = model([{ least: [-0.5, 0, -0.5], most: [0.5, 1, 0.5], material: 0, colour: 0 }], [strip([[250, 220, 120]])]);
		const lamp: Lamp = { switch: true, fade: null, glow: [{ material: 0, slot: 0, on: 15, off: 0.3 }], lights: [], flames: [] };
		const change: Partial<Shown> = { models: [{ path: '/invented/block', bytes: 1, places: [], skin: null, pattern: [], box: made.box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null }, lamp }], dyes: {} };
		const tab = await visit({ change, bytes: made.bytes });
		/** In the middle of the height: from right beside the block to the left edge. */
		const beside = async () => {
			const picture = await look(tab);
			const left = Math.min(...([[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]] as const).flatMap(([x, z]) => [0, 1].map((y) => eye(picture, [0, 0.5, 0], Math.sqrt(3) / 2)(x, y, z)[0])));
			return [left - 6, left - 24, left / 2, 2].map((x) => rgb(picture, Math.floor(x), picture.height >> 1));
		};
		const sum = (c: number[]) => c.reduce((a, b) => a + b, 0);
		const sunny = await beside();
		await press(tab, 'lamp');
		// By day there is nothing but the paper, with the lamp and without it.
		const paper = await beside();
		for (const c of [...sunny, ...paper]) expect(c).toEqual(paper[3]!);
		await press(tab, 'dark');
		const off = await beside();
		await press(tab, 'lamp');
		const on = await beside();
		expect(sum(on[0]!)).toBeGreaterThan(sum(on[1]!));
		expect(sum(on[1]!)).toBeGreaterThan(sum(on[2]!));
		expect(sum(on[2]!)).toBeGreaterThan(sum(on[3]!));
		expect(sum(on[0]!)).toBeGreaterThan(sum(off[0]!) + 60);
		for (const c of [off[3]!, on[3]!]) for (const [i, n] of c.entries()) expect(Math.abs(n - ROOM[i]!)).toBeLessThan(3);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('has flames that burn only with the lamp, and stand still where motion is not wanted', { timeout: PATIENCE }, async () => {
		const lamp: Lamp = { switch: true, fade: null, glow: [], lights: [], flames: [{ kind: 'candle', at: [0, 0.05, 0] }] };
		const flames = ({ points }: Picture) => points.reduce((sum, _, i) => (i % 4 === 0 && points[i]! > 200 && points[i + 1]! > 170 && points[i + 2]! < 140 ? sum + 1 : sum), 0);
		/** Points that are another colour. The browser lays the picture over the page anew each time, and rounds by one step out of 256. */
		const moved = (one: Picture, other: Picture) => one.points.reduce((sum, value, i) => (Math.abs(value - other.points[i]!) > 1 ? sum + 1 : sum), 0);
		const calm = await visit(lamp);
		expect(flames(await look(calm))).toBeGreaterThan(500);
		await press(calm, 'dark');
		const [first, second] = [await look(calm), await look(calm)];
		expect(flames(first)).toBeGreaterThan(500);
		expect(moved(first, second)).toBe(0);
		await press(calm, 'lamp');
		expect(flames(await look(calm))).toBe(0);
		await press(calm, 'dark');
		expect(flames(await look(calm)), 'by day').toBe(0);
		expect(calm.complaints).toEqual([]);
		await calm.close();

		// Between the beginning of a picture and its end the clock is read twice: 38 ms, which is fast enough.
		const moving = await visit(lamp, false, 19);
		await press(moving, 'dark');
		const seen = new Set<number>();
		for (let i = 0; i < 6; i++) seen.add(flames(await look(moving)));
		expect(seen.size).toBeGreaterThan(1);
		await moving.close();

		// Drawing takes long: they burn on, but stand still, so that the page stays usable.
		const slow = await visit(lamp, false, 50);
		await press(slow, 'dark');
		await slow.run('new Promise((done) => setTimeout(done, 5000))');
		const [then, after] = [await look(slow), await look(slow)];
		expect(flames(then)).toBeGreaterThan(500);
		expect(moved(then, after)).toBe(0);
		await slow.close();
	});

	/** A yellow flame that stays, and a green one for a moment when the lamp goes out. */
	const burns = (change: Partial<Lamp> = {}): { change: Partial<Shown>; bytes: Uint8Array } => {
		const made = model([{ least: [-0.5, 0, -0.5], most: [0.5, 0.05, 0.5], material: 0, colour: 0 }], [strip([[120, 120, 120]])]);
		const part = { life: null, start: [0, 0.2, 0] as Point, wide: [0.4, 0.4] as [number, number], alpha: 1, spawn: [{ at: 0, count: 1 }] };
		const lamp: Lamp = { switch: true, fade: null, glow: [], lights: [], flames: [{ kind: 'candle', at: [0, 0.05, 0] }], ...change };
		const at: Point[] = [[0, 0.05, 0]];
		return {
			bytes: made.bytes,
			change: {
				effects: {
					hearth: { pictures: { flame: white, noise: halves, gradient: `data:image/png;base64,${Buffer.from(strip([[255, 160, 20]])).toString('base64')}` }, parts: [{ ...part, look: 'flame', colour: [1, 1, 1] }] },
					embers: { pictures: { ring: white }, parts: [{ ...part, look: 'ring', colour: [0, 4, 0], life: [1, 1] }] }
				},
				models: [{ path: '/invented/block', bytes: 1, places: [], skin: null, pattern: [], box: made.box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null }, lamp, effects: [{ effect: 'hearth', when: 'on', at }, { effect: 'embers', when: 'off', at }] }]
			}
		};
	};
	const points = ({ points: of }: Picture, right: (r: number, g: number, b: number) => boolean) => of.reduce((sum, _, i) => (i % 4 === 0 && right(of[i]!, of[i + 1]!, of[i + 2]!) ? sum + 1 : sum), 0);
	const yellow = (r: number, g: number, b: number) => r > 200 && r - b > 80 && g > 80;
	const green = (r: number, g: number, b: number) => g > 150 && g - r > 80 && g - b > 80;

	it('has one still moment of its fire of particles where motion is not wanted, and none without the lamp', { timeout: PATIENCE }, async () => {
		const calm = await visit(burns());
		expect(points(await look(calm), yellow), 'by day').toBeGreaterThan(200);
		await press(calm, 'dark');
		const [first, second] = [await look(calm), await look(calm)];
		expect(points(first, yellow)).toBeGreaterThan(200);
		expect(second.points.every((n, i) => Math.abs(n - first.points[i]!) <= 1)).toBe(true);
		expect(rgb(first, first.width >> 1, 3)).toEqual(ROOM);
		await press(calm, 'lamp');
		const out = await look(calm);
		expect([points(out, yellow), points(out, green)]).toEqual([0, 0]);
		expect(calm.complaints).toEqual([]);
		await calm.close();
	});

	it('has fire of particles that moves while the lamp is on, and another for a moment when it goes out', { timeout: PATIENCE }, async () => {
		const moving = await visit(burns(), false, 2);
		await press(moving, 'dark');
		const seen = new Set<number>();
		for (let i = 0; i < 6; i++) seen.add(points(await look(moving), yellow));
		expect(seen.size).toBeGreaterThan(1);
		// The other effect is there for a moment only, here a second, and then the drawing rests.
		await click(moving, part('lamp'), 'true');
		const after = await look(moving);
		expect(points(after, green)).toBeGreaterThan(200);
		expect(points(after, yellow)).toBe(0);
		await moving.run('letPass(1000)');
		for (let i = 0; i < 40 && points(await look(moving), green) > 0; i++) await moving.run('new Promise((done) => setTimeout(done, 300))');
		expect(points(await look(moving), green)).toBe(0);
		expect(moving.complaints).toEqual([]);
		await moving.close();
	});

	const svg = (inner: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="128">${inner}</svg>`)}`;
	const all = (colour: string) => svg(`<rect width="256" height="128" fill="${colour}"/>`);
	// A ball: red goes from left to right, green from the bottom to the top.
	const ball = svg('<linearGradient id="x"><stop stop-color="#000"/><stop offset="1" stop-color="#f00"/></linearGradient><linearGradient id="y" x2="0" y2="1"><stop stop-color="#0f0"/><stop offset="1" stop-color="#000"/></linearGradient><rect width="256" height="128" fill="url(#x)"/><rect width="256" height="128" fill="url(#y)" style="mix-blend-mode:screen"/>');
	it('has smoke that is lighter on the side of the light, and bands behind what flies', { timeout: PATIENCE }, async () => {
		const one = { life: null, wide: [0.5, 0.5] as [number, number], colour: [1, 1, 1] as Point };
		const what = burns({ flames: [] });
		const at: Point[] = [[0, 0, 0]];
		what.change.effects = {
			cloud: { pictures: { noise: white, noise_slopes: all('#808080'), puff: ball, glow: white }, parts: [{ ...one, look: 'thin_smoke', spawn: [{ at: 0, count: 1 }], start: [0, 0.5, 0] }] },
			flight: { pictures: { drop: white, circle: white, sway: all('#ff8080') }, parts: [{ ...one, look: 'streak', spawn: [{ rate: 5 }], life: [1, 1], start: [-0.4, 0.1, 0], up: [1, 1], wide: [0.01, 0.01], sway: { much: 0.1, size: 1 }, colour: [0, 4, 0] }, { ...one, look: 'trail', spawn: [], start: [0, 0, 0], life: [0.9, 0.9], wide: [0.05, 0.05], colour: [0, 4, 0], alpha: 1, follows: 0, every: 0.05, first: 0.05, skip: 0.01, joined: 'curve', along: 'length' }] }
		};
		what.change.models![0]!.effects = [{ effect: 'cloud', when: 'always', at }, { effect: 'flight', when: 'always', at }];
		const tab = await visit(what);
		const picture = await look(tab);
		const on = eye(picture, [0, 0.025, 0], Math.hypot(1, 1, 0.05) / 2);
		const light = (y: number) => rgb(picture, ...(on(0, y, 0).map(Math.floor) as [number, number])).reduce((a, b) => a + b);
		expect(light(0.5)).toBeGreaterThan(light(0.3) + 200);
		await press(tab, 'dark');
		expect(points(await look(tab), green)).toBeGreaterThan(200);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('has dust that is lighter where it faces the light', { timeout: PATIENCE }, async () => {
		const what = burns({ flames: [] });
		const part = { look: 'dust' as const, spawn: [{ at: 0, count: 1 }], start: [0, 0, 0] as Point, life: null, wide: [0.3, 0.3] as [number, number], colour: [0.3, 0.3, 0.3] as Point };
		// The second number of a slope goes down the picture.
		what.change.effects = { up: { pictures: { dust: white, dust_slopes: all('#800080') }, parts: [part] }, down: { pictures: { dust: white, dust_slopes: all('#80ff80') }, parts: [part] }, gone: { pictures: { dust: all('#101010'), dust_slopes: all('#808080') }, parts: [part] } };
		const at = (x: number): Point[] => [[x, 0.3, 0]];
		what.change.models![0]!.effects = [{ effect: 'up', when: 'always', at: at(-0.35) }, { effect: 'down', when: 'always', at: at(0) }, { effect: 'gone', when: 'always', at: at(0.35) }];
		const tab = await visit(what);
		const picture = await look(tab);
		const on = eye(picture, [0, 0.025, 0], Math.hypot(1, 1, 0.05) / 2);
		const light = (x: number, y = 0.3) => rgb(picture, ...(on(x, y, 0).map(Math.floor) as [number, number])).reduce((a, b) => a + b);
		expect(light(-0.35)).toBeGreaterThan(light(0) + 60);
		// As bright as the page beside it.
		expect(light(0.35)).toBe(light(0.35, 0.5));
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('keeps its first view on the thing, lets smoke fade that goes on beyond it, and shows all of it from farther away', { timeout: PATIENCE }, async () => {
		const shown = async (high: number[]) => {
			const what = burns({ flames: [] });
			what.change.effects = { cloud: { pictures: { noise: white, noise_slopes: all('#808080'), puff: ball, glow: white }, parts: high.map((y) => ({ look: 'smoke' as const, spawn: [{ at: 0, count: 1 }], start: [0, y, 0] as Point, life: null, wide: [0.4, 0.4] as [number, number], colour: [1, 1, 1] as Point })) } };
			what.change.models![0]!.effects = high.length > 0 ? [{ effect: 'cloud', when: 'always', at: [[0, 0, 0]] }] : undefined;
			return visit(what);
		};
		const [plain, tab] = [await shown([]), await shown([0.3, 0.6, 0.9, 1.2, 1.5, 1.8])];
		const [without, near] = [await look(plain), await look(tab)];
		const on = eye(near, [0, 0.025, 0], Math.hypot(1, 1, 0.05) / 2);
		const corner = on(0.45, 0.05, 0.45).map(Math.floor) as [number, number];
		expect(Math.abs(rgb(without, ...corner)[0] - rgb(without, 3, corner[1])[0])).toBeGreaterThan(20);
		// The thing stands at the same place, with its lines and its shadow: below the smoke no point changes by more than what its glow reaches, two of 255.
		for (let y = corner[1]; y < near.height; y++) for (let x = 0; x < near.width; x++) if (rgb(near, x, y).some((c, i) => Math.abs(c - rgb(without, x, y)[i]!) > 2)) expect.fail(`${x}, ${y}: ${rgb(near, x, y)}, not ${rgb(without, x, y)}`);
		/** How far the middle of a row is from the colour of the page. */
		const there = (picture: Picture, share: number) => Math.abs(rgb(picture, picture.width >> 1, Math.floor(picture.height * share)).reduce((a, b, i) => a + b - rgb(picture, 3, picture.height >> 1)[i]!, 0));
		expect(there(near, 0.004)).toBeLessThan(20);
		expect(there(near, 0.1)).toBeGreaterThan(there(near, 0.03));
		expect(there(near, 0.25)).toBeGreaterThan(there(near, 0.1) + 60);
		for (let i = 0; i < 6; i++) await tab.run(`${PLACE}.querySelector('[data-step=farther]').click()`);
		await tab.run('new Promise((done) => setTimeout(done, 600))');
		const far = await look(tab);
		const rows = Array.from({ length: 200 }, (_, i) => there(far, i / 200));
		const first = rows.findIndex((n) => n > 20);
		expect(first).toBeGreaterThan(10);
		// Its own edge, not one that fades.
		expect(rows[first + 2]).toBeGreaterThan(150);
		expect([...plain.complaints, ...tab.complaints]).toEqual([]);
		await plain.close();
		await tab.close();
	});

	it('has lights of the thing itself, which get weaker with the distance and shine only where they are turned', { timeout: PATIENCE }, async () => {
		const light = { at: [0, 0.6, 0] as Point, colour: [1, 1, 1] as Point, strength: 1, radius: 3 };
		const shown = async (placed?: Lamp['placed']) => {
			const what = burns({ flames: [], ...(placed && { placed }) });
			const tab = await visit({ ...what, change: { models: what.change.models!.map((m) => ({ ...m, effects: undefined })) } });
			await press(tab, 'dark');
			const picture = await look(tab);
			const on = eye(picture, [0, 0.025, 0], Math.hypot(1, 1, 0.05) / 2);
			const at = (x: number) => rgb(picture, ...(on(x, 0.05, 0).map(Math.floor) as [number, number])).reduce((a, b) => a + b);
			expect(tab.complaints).toEqual([]);
			await tab.close();
			return [at(0.05), at(0.42)] as const;
		};
		const [none, point, spot, away] = [await shown(), await shown([light]), await shown([{ ...light, spot: { direction: [0, -1, 0], inner: 10, outer: 15 } }]), await shown([{ ...light, spot: { direction: [0, 1, 0], inner: 10, outer: 15 } }])];
		expect(point[0]).toBeGreaterThan(point[1]);
		expect(point[1]).toBeGreaterThan(none[1] + 20);
		// What spreads from the lit places reaches the others, a little.
		const share = (one: readonly [number, number], i: 0 | 1) => (one[i] - none[i]) / (point[i] - none[i]);
		expect([share(spot, 0) > 0.9, share(spot, 1) < 0.2, Math.abs(share(away, 0)) < 0.05], `${[none, point, spot, away].join(' / ')}`).toEqual([true, true, true]);
	});

	it('shows all of a thing at first, however far apart its parts are, and comes closer step by step', { timeout: PATIENCE }, async () => {
		const made = model([{ least: [-0.2, 0, -0.2], most: [0.2, 0.4, 0.2], material: 0, colour: 0 }, { least: [-0.2, 2.6, -0.2], most: [0.2, 3, 0.2], material: 1, colour: 0 }], [strip([[220, 30, 30]]), strip([[30, 30, 220]])]);
		const tab = await visit({ bytes: made.bytes, change: { models: [{ path: '/invented/block', bytes: 1, places: [], skin: null, pattern: [], box: made.box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }] } });
		const red = (r: number, g: number, b: number) => r > 90 && r - b > 60 && r - g > 60;
		const other = (r: number, g: number, b: number) => b > 90 && b - r > 60 && b - g > 60;
		const first = await look(tab);
		expect([points(first, red) > 50, points(first, other) > 50]).toEqual([true, true]);
		// Nothing of it is cut off: the points at the edge are all those of the page.
		const { width, height } = first;
		const edge = [...Array.from({ length: width - 80 }, (_, i) => [[i + 40, 0], [i + 40, height - 1]] as const).flat(), ...Array.from({ length: height - 80 }, (_, i) => [[0, i + 40], [width - 1, i + 40]] as const).flat()];
		const paper = rgb(first, 2, height >> 1);
		expect(edge.filter(([x, y]) => rgb(first, x, y).some((c, i) => Math.abs(c - paper[i]!) > 12))).toEqual([]);
		await tab.run(`(delete ${CANVAS}.dataset.still, ${PLACE}.querySelector('[data-step=nearer]').click())`);
		const near = await look(tab);
		// How wide the lower block is: what is at the ends leaves the picture, and the rest gets larger.
		const wide = (picture: Picture) => Array.from({ length: picture.width }, (_, x) => x).filter((x) => Array.from({ length: picture.height }, (_, y) => red(...rgb(picture, x, y))).some(Boolean)).length;
		expect(wide(near)).toBeGreaterThan(wide(first) * 1.1);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('keeps bright what glows by itself, by day too, and a plain dye takes that away', { timeout: PATIENCE }, async () => {
		// Two halves side by side: the columns 0 and 1 of the strip, and a third one with the pattern.
		const third = (i: number) => ({ least: [-0.6 + i * 0.4, 0, -0.5] as Point, most: [-0.2 + i * 0.4, 0.05, 0.5] as Point, material: i === 2 ? 1 : 0, colour: i === 2 ? 0 : i });
		// As wide as the model expects: 16 columns of one colour.
		const wide = (colour: Parameters<typeof strip>[0][number]) => strip(Array.from({ length: 16 }, () => colour));
		const png = (colour: Parameters<typeof wide>[0]) => `data:image/png;base64,${Buffer.from(wide(colour)).toString('base64')}`;
		const made = model([0, 1, 2].map(third), [wide([90, 120, 60]), wide([90, 120, 60])]);
		const glow = { slots: [1], times: 4 };
		const plain: [number, number, number] = [90, 120, 60];
		const change: Partial<Shown> = {
			models: [{ path: '/invented/block', bytes: 1, places: [{ place: 'item', material: 0, dyes: ['7', '8'] }], skin: null, pattern: [1], box: made.box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }],
			dyes: {
				7: { name: 'Bright', path: png(plain), pattern: png([...plain, 128]), accent: false, glow },
				8: { name: 'Plain', path: `${png(plain)}#`, pattern: png(plain), accent: false }
			}
		};
		const tab = await visit({ change, bytes: made.bytes });
		expect(await tab.run(`${part('dark')}.checkVisibility()`)).toBe(true);
		const dyed = async (id: string) => {
			await tab.run(`(() => { delete ${CANVAS}.dataset.still; const s = ${PLACE}.querySelector('select[data-place=item]'); s.value = '${id}'; s.dispatchEvent(new Event('change')); })()`);
			await tab.run('new Promise((done) => setTimeout(done, 400))');
			const picture = await look(tab);
			const on = eye(picture, [0, 0.025, 0], Math.hypot(1.2, 0.05, 1) / 2);
			return [0, 1, 2].map((i) => {
				const [x, y] = on(-0.4 + i * 0.4, 0.05, 0);
				return rgb(picture, Math.floor(x), Math.floor(y));
			}) as [Colour, Colour, Colour];
		};
		const day = { plain: await dyed('8'), bright: await dyed('7') };
		await press(tab, 'dark');
		const dark = { bright: await dyed('7'), plain: await dyed('8') };
		for (const { plain, bright } of [day, dark]) {
			// The same dye, but not quite as much light that spreads.
			for (const [i, c] of plain[1].entries()) expect(Math.abs(c - plain[0][i]!), `${plain}`).toBeLessThanOrEqual(1);
			// Beside it there is at most a little of what spreads.
			for (const [i, c] of bright[0].entries()) expect(c - plain[0][i]!, `${bright} instead of ${plain}`).toSatisfy((more: number) => more >= 0 && more <= 2);
			// By day it is little: the sun is almost as strong.
			// At night the light around is blue, so that its red hardly changes.
			for (const at of [1, 2] as const) {
				for (const [i, c] of bright[at].entries()) expect(c, `${at}: ${bright} instead of ${plain}`).toBeGreaterThanOrEqual(plain[at][i]!);
				expect(bright[at][1] + bright[at][2], `${at}: ${bright} instead of ${plain}`).toBeGreaterThan(plain[at][1] + plain[at][2] + 20);
			}
		}
		// It gets darker around it, and it stays.
		const warm = ([r, g, b]: Colour) => r / (r + g + b);
		expect(dark.plain[1][1]).toBeLessThan(day.plain[1][1] * 0.9);
		expect(warm(dark.plain[1])).toBeLessThan(warm(day.plain[1]) * 0.8);
		expect(dark.bright[1][1]).toBeGreaterThan(day.plain[1][1] * 0.7);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('lets a part go round when the reader wants it, and stand again', { timeout: PATIENCE }, async () => {
		const sample = await visit();
		expect(await sample.run(`${part('moves')}.hidden`)).toBe(true);
		await sample.close();
		// A plate that stays, and an arm over it.
		const made = model([{ least: [-0.5, 0, -0.5], most: [0.5, 0.05, 0.5], material: 0, colour: 0 }, { least: [0, 0.1, -0.05], most: [0.45, 0.2, 0.05], material: 1, colour: 0 }], [strip([[120, 120, 120]]), strip([[200, 40, 40]])]);
		const change: Partial<Shown> = { models: [{ path: '/invented/block', bytes: 1, places: [], skin: null, pattern: [], box: made.box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null }, turning: { axis: [0, 1, 0], at: [0, 0, 0], speed: 0.3, parts: [{ primitive: 1, triangles: [[0, 12]] }] } }] };
		const tab = await visit({ change, bytes: made.bytes });
		/** How much of the picture is another one a moment later. */
		const moved = async () => {
			const one = await look(tab);
			await tab.run('new Promise((done) => setTimeout(done, 700))');
			const other = await look(tab);
			return one.points.reduce((sum, value, i) => (Math.abs(value - other.points[i]!) > 40 ? sum + 1 : sum), 0);
		};
		expect(await tab.run(`[${part('moves')}.checkVisibility(), ${part('moves')}.ariaPressed]`)).toEqual([true, 'false']);
		expect(await moved()).toBe(0);
		await click(tab, part('moves'), `${part('moves')}.ariaPressed === 'true'`);
		expect(await moved()).toBeGreaterThan(1000);
		await click(tab, part('moves'), `${part('moves')}.ariaPressed === 'false'`);
		await tab.run('new Promise((done) => setTimeout(done, 700))');
		expect(await moved()).toBe(0);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	describe('what moves by itself', () => {
		const made = model([{ least: [-0.5, 0, -0.5], most: [0.5, 0.05, 0.5], material: 0, colour: 0 }, { least: [-0.1, 0.1, -0.1], most: [0.1, 0.5, 0.1], material: 1, colour: 0 }], [strip([[120, 120, 120]]), strip([[200, 40, 40], ...Array.from({ length: 15 }, (_, i): [number, number, number] => (i % 2 ? [250, 200, 200] : [90, 20, 20]))])]);
		const change: Partial<Shown> = { models: [{ path: '/invented/block', bytes: 1, places: [], skin: null, pattern: [], box: made.box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }] };
		/** The same file, whose second material says something more, with one number for each of its corners. */
		const telling = (extras: object) => {
			const view = new DataView(made.bytes.buffer, made.bytes.byteOffset);
			const long = view.getUint32(12, true);
			const document = JSON.parse(new TextDecoder().decode(made.bytes.subarray(20, 20 + long)));
			const data = made.bytes.subarray(28 + long);
			const own = document.meshes[0].primitives[1];
			const { count } = document.accessors[own.attributes.POSITION];
			const all = new Uint8Array(data.length + count * 4);
			all.set(data);
			all.set(new Uint8Array(new Float32Array(count).fill(1).buffer), data.length);
			own.attributes._MOVE = document.accessors.push({ bufferView: document.bufferViews.push({ buffer: 0, byteOffset: data.length, byteLength: count * 4 }) - 1, componentType: 5126, count, type: 'SCALAR' }) - 1;
			// Its strip once more, which here goes on and on: for what flows.
			const again = document.textures[document.materials[own.material].pbrMetallicRoughness.baseColorTexture.index];
			document.textures[9] = { ...again, sampler: (document.samplers ??= []).push({ magFilter: 9728, minFilter: 9728, wrapS: 10497, wrapT: 10497 }) - 1 };
			for (let i = 0; i < 9; i++) document.textures[i] ??= again;
			document.materials[own.material].extras = { ...document.materials[own.material].extras, ...extras };
			document.buffers[0].byteLength = all.length;
			return glb(document, all);
		};
		const sway = { moves: { sway: { along: [0, 0, -1], much: 0.3, often: 0.2, speed: 1 } } };
		const ripple = { moves: { ripple: { about: [0, 0, 1], often: 0.5, speed: 1 } } };
		const shines = { shines: { rgb: [0.05, 0.1, 0.2], more: 3, often: 5 } };
		const four = (...first: number[]) => [0, 1, 2, 3].map((i) => first[i] ?? 0);
		const water = { flows: { water: { pictures: [9, 9, 9, 9], numbers: [four(1, 0.1, 0.1, 0.5), four(1, 1, 1, 1), four(1, 1, 50, 2), four(1, 1, 0.1, 2), four(5, 0.9, 0.1, 0.3), four(4, 0.5, 0.5), four(3, 3, 1, 1), four(0.1)], colours: [[0, 0.1, 0.1], [0.3, 0.5, 0.5], [0, 0.1, 0.3], [0.2, 0.5, 0.7]] } } };
		const foam = { flows: { foam: { pictures: [9, 9, 9], speeds: [-3, -4] } } };
		const fire = { flows: { fire: { pictures: [9, 9, 9], top: [1, 0.2, 0.1], bottom: [2, 2, 2], scale: 3, speed: 4 } } };
		/** How many numbers of the picture are others at the moment when it has changed the most, in four looks: or in up to `looks`, until it has changed. */
		const changes = async (extras: object, calm: boolean, looks = 4) => {
			const tab = await visit({ change, bytes: telling(extras) }, calm, 5);
			const first = await look(tab);
			let most = 0;
			for (let i = 0; i < looks && (looks === 4 || most <= 300); i++) {
				await tab.run('new Promise((done) => (letPass(73), setTimeout(done, 100)))');
				const other = await look(tab);
				most = Math.max(most, first.points.reduce((sum, value, k) => (Math.abs(value - other.points[k]!) > 15 ? sum + 1 : sum), 0));
			}
			expect(tab.complaints).toEqual([]);
			await tab.close();
			return most;
		};
		const aside = { part_moves: { ripple: { ...ripple.moves.ripple, from: [0.5, 0, 0], way: [1, 0, 0] } } };

		it('stands still when nothing in the file moves', { timeout: PATIENCE }, async () => expect(await changes({}, false)).toBe(0));
		it.each(Object.entries({ sway, ripple, aside, shines, water, fire }))('goes on by itself: %s', { timeout: PATIENCE }, async (_, extras) => expect(await changes(extras, false, 30)).toBeGreaterThan(300));
		// The blocks have only one row of places for their pictures, so foam is only seen to be drawn.
		it('draws foam', { timeout: PATIENCE }, async () => void (await changes(foam, false)));
		it('stands still for who wants it calm', { timeout: PATIENCE }, async () => expect(await changes({ ...sway, ...shines, ...water }, true)).toBe(0));
	});

	describe('faces that are more than a colour', () => {
		type Told = { sheet?: Sheet; own?: object };
		/** Upright faces side by side, each with a strip and what its material tells; their pictures go from 0 to 1. `looks`: where they face, whatever they are. */
		const faces = (each: { strip: Uint8Array; told?: Told; looks?: Point }[]) => {
			const made = model(each.map((_, i) => ({ least: [i * 0.5 - 0.5, 0, 0.1], most: [i * 0.5 - 0.1, 0.4, 0.2], material: i, colour: 0, only: 'front' })), each.map(({ strip }) => strip));
			const long = new DataView(made.bytes.buffer, made.bytes.byteOffset).getUint32(12, true);
			const document = JSON.parse(new TextDecoder().decode(made.bytes.subarray(20, 20 + long)));
			const data = made.bytes.slice(28 + long);
			const write = (accessor: number, rows: number[][]) => data.set(new Uint8Array(Float32Array.from(rows.flat()).buffer), document.bufferViews[document.accessors[accessor].bufferView].byteOffset);
			document.samplers[0] = { ...document.samplers[0], wrapS: 10497, wrapT: 10497 };
			for (const [i, { told, looks }] of each.entries()) {
				const { attributes } = document.meshes[0].primitives[i];
				write(attributes.TEXCOORD_0, [[0, 1], [1, 1], [1, 0], [0, 0]]);
				if (looks) write(attributes.NORMAL, [looks, looks, looks, looks]);
				if (told) document.materials[i].extras = told;
			}
			// Each strip once more, after them all, for what is no colour: the same one cannot be both.
			document.samplers.push({ ...document.samplers[0], magFilter: 9728 });
			for (let i = 0; i < each.length; i++) document.textures.push({ source: document.images.push({ ...document.images[i] }) - 1, sampler: document.samplers.length - 1 });
			const change: Partial<Shown> = { models: [{ path: '/invented/block', bytes: 1, places: [], skin: null, pattern: [], box: made.box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }] };
			return { change, bytes: glb(document, data) };
		};
		const grey = strip([[120, 120, 120]]);
		const white = Array.from({ length: 16 }, (): Colour => [255, 255, 255]);
		/** What is seen in the middle of the picture, and the parts of the program that came for it. */
		const middle = (picture: Picture) => rgb(picture, Math.floor(picture.width / 2), Math.floor(picture.height / 2)) as Colour;
		const extra = (tab: Tab) => tab.sent.filter(({ url }) => /\/workers\/chunks\//.test(url)).length;
		/** How many numbers of the picture become others in up to so many looks, with the clock going on in between. */
		const changes = async (thing: ReturnType<typeof faces>, calm: boolean, looks: number) => {
			const tab = await visit(thing, calm, 5);
			const first = await look(tab);
			let most = 0;
			for (let i = 0; i < looks && most <= 300; i++) {
				await tab.run('new Promise((done) => (letPass(730), setTimeout(done, 100)))');
				const other = await look(tab);
				most = Math.max(most, first.points.reduce((sum, value, k) => (Math.abs(value - other.points[k]!) > 15 ? sum + 1 : sum), 0));
			}
			expect(tab.complaints).toEqual([]);
			await tab.close();
			return most;
		};

		it('loads the program of such faces only with a thing that has them', { timeout: PATIENCE }, async () => {
			const plain = await visit(faces([{ strip: grey }]));
			expect(extra(plain)).toBe(0);
			await plain.close();
		});
		it('has cards of light, by day and by night, that get weaker the nearer one is', { timeout: PATIENCE }, async () => {
			// The middle of three faces is red light only, before nothing.
			const tab = await visit(faces([{ strip: grey }, { strip: grey, told: { sheet: { card: { tint: [0.3, 0, 0], far: 12 } } } }, { strip: grey }]));
			expect(extra(tab)).toBe(1);
			const day = await look(tab);
			const warm = ([r, , b]: Colour) => r - b;
			expect(warm(middle(day))).toBeGreaterThan(warm(rgb(day, 30, 30) as Colour) + 5);
			await press(tab, 'dark');
			const start = middle(await look(tab));
			expect(start[0]).toBeGreaterThan(ROOM[0]! + 20);
			await tab.run(`(delete ${CANVAS}.dataset.still, ${PLACE}.querySelector('[data-step=nearer]').click())`);
			const near = middle(await look(tab));
			expect(near[0], `${near} instead of ${start}`).toBeLessThan(start[0] - 5);
			expect(near[0]).toBeGreaterThan(ROOM[0]! + 5);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		});
		it('has the light of a room only for who looks from outside, and less of it the nearer one is', { timeout: PATIENCE }, async () => {
			const red = async (room: { from: number; far: number; half: number }) => {
				const tab = await visit(faces([{ strip: grey }, { strip: grey, told: { sheet: { card: { tint: [0.3, 0, 0], ...room } } } }, { strip: grey }]));
				const warm = async () => (([r, , b]: Colour) => r - b)(middle(await look(tab)));
				const far = await warm();
				await tab.run(`(delete ${CANVAS}.dataset.still, ${PLACE}.querySelector('[data-step=nearer]').click())`);
				const near = await warm();
				expect(tab.complaints).toEqual([]);
				await tab.close();
				return [far, near] as const;
			};
			const [far, near] = await red({ from: 0, far: 12, half: 0.1 });
			const none = await red({ from: 0, far: 12, half: 100 });
			expect(far).toBeGreaterThan(none[0] + 5);
			expect(near).toBeLessThan(far);
			// From as near as this it is not there either.
			expect(await red({ from: 100, far: 12, half: 0.1 })).toEqual(none);
		});
		// Its picture is there on one half; each wave comes as far as the numbers say.
		const foam = { sheet: { foam: { picture: 0, often: 0.2, rise: [0.5, 0.4, 0.2, 0], strong: 15 } } };
		const shore = faces([{ strip: strip([...white.slice(8), ...white.slice(8).map((): Colour => [0, 0, 0])]), told: foam }, { strip: grey }]);
		it('pushes it back as far as the numbers say, evenly between them', () => {
			// From the last number at the beginning of a wave to the first at its end, and again.
			expect([0, 1.25, 2.5, 3.75, 5].map((at) => risenAt(at, foam.sheet.foam))).toEqual([0, expect.closeTo(0.1), expect.closeTo(0.3), expect.closeTo(0.45), 0]);
		});
		it('has foam that comes and goes', { timeout: PATIENCE }, async () => expect(await changes(shore, false, 30)).toBeGreaterThan(300));
		it('has foam that stands still for who wants it calm', { timeout: PATIENCE }, async () => expect(await changes(shore, true, 3)).toBe(0));
		const eddies = faces([{ strip: strip(white.map((_, i): Colour => (i % 4 < 2 ? [255, 255, 255] : [0, 0, 0]))), told: { own: { kind: 'eddies', uv: [0], pictures: { eddies: 0 }, values: { first: [0.02, 0.02, 0.3], second: [0.8, 0.5, 0.02] } } } }, { strip: grey }]);
		it('has eddies that turn', { timeout: PATIENCE }, async () => expect(await changes(eddies, false, 30)).toBeGreaterThan(300));
		// Stone that is mixed from two colours by a sheet, grass that is mixed from three, a belt and a light: each beside a plain face of the colour that its numbers give.
		const level = strip([[128, 128, 255]]);
		const linear = (n: number) => (n <= 0.04045 * 255 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4);
		const asLinear = (colour: Colour) => colour.map(linear) as Colour;
		const [stone, green] = [[150, 110, 70], [70, 150, 60]] as [Colour, Colour];
		const place = [0, 0, 0, 1];
		const wall = { bumps: 1, level: 1, stone: 0 };
		const ruin = { size: -100, sharp: 1000, start: -500, plainer: 0, deep: -200, place };
		const ruins = { kind: 'ruins', plain: ['bumps', 'level'], pictures: wall, values: { ...ruin, stones: [[0.5, 0, 0], asLinear(stone)] } };
		/** All sheets of a file are at hand for each of its faces: first a white one, then one of level bumps. */
		const sheet = strip(white);
		const pair = (own: object, plain: Colour) => faces([{ strip: sheet, told: { own } }, { strip: level }, { strip: strip([plain]) }]);
		/** What the first and the third of three such faces show in their middle. `other`: where another one than the third is. */
		const sides = (picture: Picture, other = 0.7) => {
			const on = eye(picture, [0.2, 0.2, 0.2], Math.hypot(1.4, 0.4) / 2);
			return [-0.3, other].map((x) => rgb(picture, ...(on(x, 0.2, 0.2).map(Math.floor) as [number, number]))) as [Colour, Colour];
		};
		it.each([
			['stone', ruins, stone],
			['grass', { kind: 'ruins', uv: [0], plain: ['level'], pictures: { level: 1, grass0: 0, grass1: 0 }, values: { ...ruin, grass: [asLinear(green), [0.5, 0, 0], [0, 0, 0.5]], grassSizes: [-100, -50] } }, green],
			['a belt', { kind: 'belt', uv: [0], plain: ['bumps'], pictures: { sheet: 0, bumps: 1 }, values: { first: asLinear(stone), second: [0, 0, 0.5], moves: [0.2, 0] } }, stone]
		] as [string, object, Colour][])('mixes the colours of %s as the numbers say', { timeout: PATIENCE }, async (_, own, plain) => {
			const tab = await visit(pair(own, plain));
			const [mixed, same] = sides(await look(tab));
			// Not the page beside them.
			expect(Math.max(...same) - Math.min(...same)).toBeGreaterThan(40);
			for (const [i, n] of same.entries()) expect(Math.abs(mixed[i]! - n), `${mixed} instead of ${same}`).toBeLessThanOrEqual(3);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		});
		it('has lines in stone that are dark by day and shine by night', { timeout: PATIENCE }, async () => {
			const tab = await visit(pair({ ...ruins, pictures: { ...wall, lines: 0, waves: 0 }, values: { ...ruins.values, shine: [0, 0.05, 0.1], strong: 500 } }, stone));
			const blue = ([r, , b]: Colour) => b - r;
			const [dark, light] = sides(await look(tab));
			expect(dark[0]).toBeLessThan(light[0] - 60);
			await press(tab, 'dark');
			const [lined, plain] = sides(await look(tab));
			expect(blue(lined)).toBeGreaterThan(blue(plain) + 60);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		});
		const half = strip(white.map((_, i): Colour => (i % 4 < 2 ? [255, 255, 255] : [0, 0, 0])));
		const floor = { kind: 'floor', uv: [0], pictures: { pattern: 0, mirror: 1 }, values: { first: [0, 0, 0], tint: [0.3, 0.1, 0.2], second: [0.02, 0.02, 0.1], often: 1, moves: [0.3, 0], strong: 2 } };
		const belt = { kind: 'belt', uv: [0], plain: ['bumps'], pictures: { sheet: 0, bumps: 1 }, values: { first: [0.8, 0.8, 0.8], second: [0, 0, 0], moves: [0.3, 0] } };
		const blinks = { kind: 'blinks', values: { first: [0.9, 0.03, 0.09], strong: 2, pulse: 1 } };
		const moving = (own: object) => faces([{ strip: half, told: { own } }, { strip: level }, { strip: grey }]);
		it.each(Object.entries({ floor, belt, blinks }))('goes on by itself: %s', { timeout: PATIENCE }, async (_, own) => expect(await changes(moving(own), false, 30)).toBeGreaterThan(300));
		it.each(Object.entries({ floor, belt, blinks }))('stands still for who wants it calm: %s', { timeout: PATIENCE }, async (_, own) => expect(await changes(moving(own), true, 3)).toBe(0));
		it('lays a sheet on an oblique face from two sides, as the numbers say', { timeout: PATIENCE }, async () => {
			const screen = (n: number) => Math.round(255 * (n <= 0.0031308 ? n * 12.92 : 1.055 * n ** (1 / 2.4) - 0.055));
			const [pattern, other] = [[200, 100, 50], [40, 90, 170]] as [Colour, Colour];
			// Half as level as it can be, so half of each side: from above lies the one colour there, from before the other.
			const looks: Point = [0, 0.5, Math.sqrt(0.75)];
			const columns = strip(white.map((none, i) => (i > 4 && i < 8 ? pattern : i > 1 && i < 5 ? other : none)));
			const own = { kind: 'laid', pictures: { sheet: 0 }, values: { place: [0.3 - 3.5 / 16, 0, 6.5 / 16 - 0.2, 1], wide: 1 } };
			const same = strip([pattern.map((n, i) => screen((linear(n) + linear(other[i]!)) / 2)) as Colour]);
			const tab = await visit(faces([{ strip: columns, told: { own }, looks }, { strip: same, looks }, { strip: grey, looks }]));
			const [laid, plain] = sides(await look(tab), 0.2);
			expect(Math.max(...plain) - Math.min(...plain)).toBeGreaterThan(20);
			for (const [i, n] of plain.entries()) expect(Math.abs(laid[i]! - n), `${laid} instead of ${plain}`).toBeLessThanOrEqual(2);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		});
		it.each([
			['before', [255, 128, 128], [0, 0, 1]],
			['behind', [0, 128, 128], [0, 0, -1]],
			['left', [128, 255, 128], [-1, 0, 0]],
			['right', [128, 0, 128], [1, 0, 0]]
		] as [string, Colour, Point][])('turns a level face by the bumps of such a sheet: to %s', { timeout: PATIENCE }, async (_, bumps, looks) => {
			// The whole face then has the light of one that looks there.
			const own = { kind: 'laid', plain: ['bumps'], pictures: { sheet: 0, bumps: 4 }, values: { place, wide: 1 } };
			const plain = strip([stone]);
			const tab = await visit(faces([{ strip: plain, told: { own }, looks: [0, 1, 0] }, { strip: strip([bumps]) }, { strip: plain, looks }]));
			const [turned, same] = sides(await look(tab));
			for (const [i, n] of same.entries()) expect(Math.abs(turned[i]! - n), `${turned} instead of ${same}`).toBeLessThanOrEqual(3);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		});
		it('mixes a pattern and a plain colour on an oblique face, as the numbers say', { timeout: PATIENCE }, async () => {
			const linear = (n: number) => (n <= 0.04045 * 255 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4);
			const screen = (n: number) => Math.round(255 * (n <= 0.0031308 ? n * 12.92 : 1.055 * n ** (1 / 2.4) - 0.055));
			const pattern: Colour = [200, 100, 50];
			const level: Colour = [0.05, 0.3, 0.6];
			const looks: Point = [0, Math.SQRT1_2, Math.SQRT1_2];
			// Seen from above, the face lies at the sixth column of the sheet, which is the only one with this colour.
			const sheet = strip(white.map((none, i) => (i === 5 ? pattern : none)));
			const own = { kind: 'mixed', pictures: { sheet: 0 }, values: { place: [0, 0, 5.5 / 16 - 0.2, 1], wide: 1, level } };
			const same = strip([pattern.map((n, i) => screen(linear(n) + (level[i]! - linear(n)) * Math.SQRT1_2)) as Colour]);
			const made = faces([{ strip: sheet, told: { own }, looks }, { strip: same, looks }]);
			const tab = await visit(made);
			const picture = await look(tab);
			const [least, most] = made.change.models![0]!.box!;
			const on = eye(picture, least.map((n, i) => (n + most[i]!) / 2) as Point, Math.hypot(...least.map((n, i) => most[i]! - n)) / 2);
			const [mixed, plain] = [-0.3, 0.2].map((x) => {
				const [across, down] = on(x, 0.2, 0.2);
				return rgb(picture, Math.floor(across), Math.floor(down));
			}) as [Colour, Colour];
			for (const [i, n] of plain.entries()) expect(Math.abs(mixed[i]! - n), `${mixed} instead of ${plain}`).toBeLessThanOrEqual(2);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		});
	});

	it('is there on the card in the scene too, and goes with the card', { timeout: PATIENCE }, async () => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
		await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
		await tab.open(`${site.origin}/en#items`);
		await openItem(tab, '/en/items/2');
		await tab.until(`${PLACE}?.checkVisibility()`);
		await openModel(tab);
		const seen = () => tab.run(`[...${PLACE}.querySelectorAll('[data-part=views] button')].filter((b) => b.checkVisibility({ visibilityProperty: true })).map((b) => b.dataset.part)`);
		expect(await seen()).toEqual(['same', 'dark', 'lamp']);
		expect(await tab.run(`${part('size')}.textContent`)).toBe(MESSAGES.en.models.likely(MESSAGES.en.models.cells(3, 0, 2)));
		await click(tab, part('same'));
		await press(tab, 'dark');
		expect(await seen()).toEqual(['same', 'dark', 'lamp']);
		const on = await look(tab);
		await press(tab, 'lamp');
		expect(brightness(await look(tab))).toBeLessThan(brightness(on));
		// The next card is of a thing without a model.
		await openItem(tab, '/en/items/1');
		expect(await tab.run(`${PLACE}?.checkVisibility() ?? false`)).toBe(false);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});
});
