/**
 * The real size of a thing and its cells in the 3D view, in a real browser, with invented things on the site as it is
 * built with the sample data (`npm run build`). Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { PerspectiveCamera, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Surface } from '../../src/lib/contracts/systems.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { besideAt, type Box, type Cells, linesOf, SEEN, USUAL_MIDDLE } from '../../src/lib/models/footprint.ts';
import { model, strip } from '../../src/lib/models/make.ts';
import { type Shown, START } from '../../src/lib/models/scene.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
const m = MESSAGES.en.models;
const PLACE = `document.querySelector('[data-model]')`;
const CANVAS = `${PLACE}.querySelector('canvas')`;
const part = (name: string) => `${PLACE}.querySelector('[data-part="${name}"]')`;
const size = (name: string) => `${PLACE}.querySelector('[data-size="${name}"]')`;
const RED = [200, 40, 40] as const;

describe.runIf(process.env.TEST_BROWSER)('the size of a thing in the 3D view', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);

	/** The page of the sample's lamp, with a red block in its place. The button for the cells is put in, as the sample does not say where they lie. */
	const visit = async ({ box, held = null, cells = null, width = 900 }: { box?: Box; held?: Surface | null; cells?: Cells | null; width?: number } = {}) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
		if (box) {
			const made = model([{ least: box[0], most: box[1], material: 0, colour: 0 }], [strip([[...RED]])]);
			const change: Partial<Shown> = { held, cells, models: [{ path: '/invented/block', bytes: 1, places: [{ place: 'item', material: 0, dyes: ['1'] }], skin: null, pattern: [], box: made.box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }], dyes: { 1: { name: 'A dye with a name that is longer than a phone is wide', colors: [], accent: null } } as never };
			await tab.send('Page.addScriptToEvaluateOnNewDocument', {
				source: `(() => {
					const real = fetch;
					window.fetch = async (asked, ...more) => {
						const path = new URL(asked.url ?? asked, location).pathname;
						if (path === '/invented/block') return new Response(Uint8Array.from(atob('${Buffer.from(made.bytes).toString('base64')}'), (c) => c.charCodeAt(0)));
						const answer = await real(asked, ...more);
						return path === '/en/models/2' ? new Response(JSON.stringify({ ...(await answer.json()), ...${JSON.stringify(change)} })) : answer;
					};
					${cells ? `document.addEventListener('DOMContentLoaded', () => { const b = document.createElement('button'); b.type = 'button'; b.dataset.part = 'cells'; b.ariaPressed = 'true'; b.textContent = ${JSON.stringify(m.showCells)}; ${size('near')}.parentElement.append(b); });` : ''}
				})()`
			});
		}
		await tab.open(`${site.origin}/en/items/2`);
		await tab.until(`${part('open')} && !${part('open')}.hidden`);
		return tab;
	};
	const open = async (tab: Tab) => {
		await tab.run(`${part('open')}.click()`);
		await tab.until(`'shown' in ${CANVAS}.dataset`);
	};
	/** After a change the drawing starts again, and then stands still. */
	const press = async (tab: Tab, what: string) => {
		await tab.run(`(delete ${CANVAS}.dataset.still, ${what}.click())`);
		await tab.until(`'still' in ${CANVAS}.dataset`);
	};
	type Picture = { width: number; height: number; points: Uint8Array };
	const look = async (tab: Tab): Promise<Picture> => {
		await tab.until(`'still' in ${CANVAS}.dataset`);
		const clip = await tab.run<object>(`(${CANVAS}.scrollIntoView(), (({ x, y, width, height }) => ({ x: x + scrollX, y: y + scrollY, width, height, scale: 1 }))(${CANVAS}.getBoundingClientRect()))`);
		await tab.run('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))');
		const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip });
		const { width, height, points } = await tab.run<{ width: number; height: number; points: string }>(`(async () => {
			const picture = await createImageBitmap(new Blob([Uint8Array.from(atob('${data as string}'), (c) => c.charCodeAt(0))]));
			const place = new OffscreenCanvas(picture.width, picture.height).getContext('2d');
			place.drawImage(picture, 0, 0);
			const { data } = place.getImageData(0, 0, picture.width, picture.height);
			let points = '';
			for (let i = 0; i < data.length; i += 8192) points += String.fromCharCode(...data.subarray(i, i + 8192));
			return { width: picture.width, height: picture.height, points: btoa(points) };
		})()`);
		return { width, height, points: new Uint8Array(Buffer.from(points, 'base64')) };
	};
	const rgb = ({ width, points }: Picture, x: number, y: number) => [...points.subarray((y * width + x) * 4, (y * width + x) * 4 + 3)] as [number, number, number];
	/** How high the red thing stands in the picture. */
	const heightOfRed = (picture: Picture) => {
		const rows = Array.from({ length: picture.height }, (_, y) => y).filter((y) =>
			Array.from({ length: picture.width }, (_, x) => rgb(picture, x, y)).some(([r, g, b]) => r > 2.2 * g && r > 2.2 * b && r > 90)
		);
		return rows.length === 0 ? 0 : rows.at(-1)! - rows[0]! + 1;
	};
	const panel = (tall: number): Box => [[-0.15, 0, -0.01], [0.15, tall, 0.01]];

	/** The camera of the viewer at the start, calculated here again. */
	const eye = ({ width, height }: Picture, at: readonly [number, number, number], radius: number) => {
		const camera = new PerspectiveCamera(30, width / height);
		const [turn, lift, half] = [START.turn, START.lift, 15].map((a) => (a * Math.PI) / 180) as [number, number, number];
		const away = radius / Math.sin(Math.atan(Math.tan(half) * Math.min(1, camera.aspect)));
		const middle = new Vector3(...at);
		camera.position.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift)).multiplyScalar(away).add(middle);
		camera.lookAt(middle);
		camera.updateMatrixWorld();
		return (...point: [number, number, number]) => {
			const { x, y } = new Vector3(...point).project(camera);
			return [((x + 1) / 2) * width, ((1 - y) / 2) * height] as const;
		};
	};

	it('loads the figure only when sizes are compared, and says so before', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		expect(await tab.run(`${size('same')}.textContent`)).toMatch(/figure \(about .+B\)/);
		await open(tab);
		const files = () => tab.sent.filter((r) => /\.glb$/.test(r.url)).length;
		const before = files();
		expect(before).toBe(1);
		await press(tab, size('same'));
		expect(files()).toBeGreaterThan(before + 2);
		expect(await tab.run(`[${size('same')}.ariaPressed, ${size('near')}.ariaPressed, ${part('same-note')}.hidden]`)).toEqual(['true', 'false', false]);
		// It is seen which one is pressed.
		expect(await tab.run(`[${size('same')}, ${size('near')}].map((b) => getComputedStyle(b).boxShadow === 'none')`)).toEqual([false, true]);
		// Turning, zooming and going back work as always.
		const start = await tab.run(`${PLACE}.dataset.look`);
		await tab.run(`${PLACE}.querySelector('[data-step=nearer]').click()`);
		await tab.run(`${PLACE}.querySelector('[data-step=left]').click()`);
		expect(await tab.run(`${PLACE}.dataset.look`)).not.toBe(start);
		await tab.run(`${PLACE}.querySelector('[data-step=reset]').click()`);
		expect(await tab.run(`${PLACE}.dataset.look`)).toBe(start);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('shows two things as high as they are from the one distance, where the close view fills the picture with both', { timeout: PATIENCE }, async () => {
		const near: number[] = [];
		for (const tall of [0.4, 1.6]) {
			const tab = await visit({ box: panel(tall) });
			await open(tab);
			near.push(heightOfRed(await look(tab)));
			await press(tab, size('same'));
			const picture = await look(tab);
			// The middle lies halfway to the figure. That moves both alike.
			const [x, z] = besideAt(panel(tall), START.turn);
			const on = eye(picture, [x / 2, USUAL_MIDDLE, z / 2], SEEN);
			const rows = panel(tall).flatMap((a) => panel(tall).flatMap((b) => panel(tall).map((c) => on(a[0], b[1], c[2])[1])));
			const wanted = Math.max(...rows) - Math.min(...rows);
			expect(Math.abs(heightOfRed(picture) - wanted), `${heightOfRed(picture)} instead of ${wanted}`).toBeLessThan(4);
			await tab.close();
		}
		expect(near[0]! / near[1]!).toBeGreaterThan(0.7);
	});

	it.each<[Surface, Box]>([['ground', [[-0.1, 0, -0.1], [0.1, 0.2, 0.1]]], ['wall', [[-0.1, -0.1, 0], [0.1, 0.1, 0.2]]], ['ceiling', [[-0.1, -0.2, -0.1], [0.1, 0, 0.1]]]])('draws the cells where they were calculated: %s', { timeout: PATIENCE }, async (held, box) => {
		const cells = { width: 2, depth: 1, height: 2 };
		const tab = await visit({ box, held, cells });
		await open(tab);
		const picture = await look(tab);
		await press(tab, part('cells'));
		expect(await tab.run(`${part('cells')}.ariaPressed`)).toBe('false');
		const lines = linesOf(held, cells);
		const ends = [0, 1, 2].map((i) => lines.flat().map((p) => p[i]!));
		const [least, most] = [ends.map((all) => Math.min(...all)), ends.map((all) => Math.max(...all))];
		const on = eye(picture, most.map((n, i) => (n + least[i]!) / 2) as [number, number, number], Math.hypot(...most.map((n, i) => n - least[i]!)) / 2);
		const isBlue = (x: number, y: number) => {
			const [r, g, b] = rgb(picture, x, y);
			// Behind the thing a line is faint: the red of the thing has more blue there than its own fifth.
			return (b > r + 25 && b > g + 8) || (r > 1.5 * g && b > 0.35 * r);
		};
		// At three places of each line there is blue within a point and a half.
		for (const [from, to] of lines)
			for (const share of [0.3, 0.5, 0.7]) {
				const [px, py] = on(...(from.map((n, i) => n + (to[i]! - n) * share) as [number, number, number]));
				const near = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => [Math.floor(px) + dx, Math.floor(py) + dy] as const));
				expect([held, from, to, share, near.some(([a, b]) => isBlue(a, b))]).toEqual([held, from, to, share, true]);
			}
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('hides and shows the cells by keyboard, and keeps the choice while the page is open', { timeout: PATIENCE }, async () => {
		const tab = await visit({ box: [[-0.1, 0, -0.1], [0.1, 0.2, 0.1]], held: 'ground', cells: { width: 2, depth: 2, height: 1 } });
		await open(tab);
		const on = heightOfRed(await look(tab));
		await tab.run(`(delete ${CANVAS}.dataset.still, ${part('cells')}.focus())`);
		for (const type of ['rawKeyDown', 'char', 'keyUp']) await tab.send('Input.dispatchKeyEvent', { type, key: ' ', code: 'Space', text: type === 'char' ? ' ' : undefined, windowsVirtualKeyCode: 32 });
		await tab.until(`${part('cells')}.ariaPressed === 'false' && 'still' in ${CANVAS}.dataset`);
		// Without the box the thing alone fills the picture.
		const off = heightOfRed(await look(tab));
		expect(off).toBeGreaterThan(2 * on);
		await tab.run(`${part('close')}.click()`);
		await open(tab);
		expect(await tab.run(`${part('cells')}.ariaPressed`)).toBe('false');
		expect(heightOfRed(await look(tab))).toBe(off);
		await tab.close();
	});

	it('says the cells in words, and draws none where it does not know them', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await open(tab);
		const words = await tab.run<string>(`${part('stage')}.innerText`);
		expect(words).toContain(m.cells(3, 0, 2));
		expect(words).toContain(m.noGrid);
		expect(words).toContain(MESSAGES.en.systems.state.candidate);
		expect(await tab.run(`${part('cells')}`)).toBeNull();
		await tab.close();
	});

	it('fits on 320 px with everything open', { timeout: PATIENCE }, async () => {
		const tab = await visit({ box: panel(1), held: 'ground', cells: { width: 2, depth: 1, height: 2 }, width: 320 });
		await open(tab);
		await press(tab, size('same'));
		await tab.run(`document.querySelectorAll('details').forEach((d) => (d.open = d.closest('header') === null))`);
		expect(await tab.run('document.documentElement.scrollWidth <= document.documentElement.clientWidth')).toBe(true);
		expect(await tab.run(`[...${PLACE}.querySelectorAll('button')].filter((b) => b.checkVisibility() && b.getBoundingClientRect().height < 43.5).map((b) => b.textContent)`)).toEqual([]);
		await tab.close();
	});
});
