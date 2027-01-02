/**
 * The real size of a thing and its cells in the 3D view, in a real browser, with invented things on the site as it is
 * built with the sample data (`npm run build`). Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Surface } from '../../src/lib/contracts/systems.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { backOf, besideAt, type Box, type Cells, linesOf, SEEN, USUAL_MIDDLE } from '../../src/lib/models/footprint.ts';
import { model, strip } from '../../src/lib/models/make.ts';
import { type Shown, START, START_BELOW } from '../../src/lib/models/scene.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { click, eye, look, openModel, openMoves, type Picture, rgb } from '../fixtures/drawn.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
const m = MESSAGES.en.models;
const PLACE = `document.querySelector('[data-model]')`;
const CANVAS = `${PLACE}.querySelector('canvas')`;
const part = (name: string) => `${PLACE}.querySelector('[data-part="${name}"]')`;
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

	/** The page of the sample's lamp, with a red block in its place. The button for the cells is shown, as the sample does not say where they lie. */
	const visit = async ({ box, held = null, cells = null, width = 900, dyed, dye, view }: { view?: Shown['view']; box?: Box; /** Only this side takes the dye. */ dyed?: 'front' | 'back'; dye?: readonly [number, number, number]; held?: Surface | null; cells?: Cells | null; width?: number } = {}) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
		if (box) {
			const made = model([{ least: box[0], most: box[1], material: 0, colour: 0, ...(dyed && { only: dyed }) }, ...(dyed ? [{ least: box[0], most: box[1], material: 1, colour: 0, only: dyed === 'front' ? ('back' as const) : ('front' as const) }] : [])], [strip([[...RED]]), strip([[...RED]])]);
			const change: Partial<Shown> = { held, cells, ...(view && { view }), models: [{ path: '/invented/block', bytes: 1, places: [{ place: 'item', material: 0, dyes: ['1'] }], skin: null, pattern: [], box: made.box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }], dyes: { 1: { name: 'A dye with a name that is longer than a phone is wide', colors: [], accent: null, ...(dye && { path: `data:image/png;base64,${Buffer.from(strip(Array.from({ length: 16 }, () => [...dye] as [number, number, number]))).toString('base64')}`, pattern: null }) } } as never };
			await tab.send('Page.addScriptToEvaluateOnNewDocument', {
				source: `(() => {
					const real = fetch;
					window.fetch = async (asked, ...more) => {
						const path = new URL(asked.url ?? asked, location).pathname;
						if (path === '/invented/block') return new Response(Uint8Array.from(atob('${Buffer.from(made.bytes).toString('base64')}'), (c) => c.charCodeAt(0)));
						const answer = await real(asked, ...more);
						return path === '/en/models/2' ? new Response(JSON.stringify({ ...(await answer.json()), ...${JSON.stringify(change)} })) : answer;
					};
					${cells ? `document.addEventListener('DOMContentLoaded', () => { ${part('cells')}.hidden = false; ${part('cells')}.ariaPressed = 'true'; });` : ''}
				})()`
			});
		}
		await tab.open(`${site.origin}/en/items/2`);
		return tab;
	};
	const open = async (tab: Tab) => {
		await openModel(tab);
	};
	/** How high the red thing stands in the picture. */
	const heightOfRed = (picture: Picture) => {
		const rows = Array.from({ length: picture.height }, (_, y) => y).filter((y) =>
			Array.from({ length: picture.width }, (_, x) => rgb(picture, x, y)).some(([r, g, b]) => r > 2.2 * g && r > 2.2 * b && r > 90)
		);
		return rows.length === 0 ? 0 : rows.at(-1)! - rows[0]! + 1;
	};
	const panel = (tall: number): Box => [[-0.15, 0, -0.01], [0.15, tall, 0.01]];

	it('loads the figure only when sizes are compared', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		expect(await tab.run(`${part('same')}.textContent`)).toBe(MESSAGES.en.models.same);
		await open(tab);
		const files = () => tab.sent.filter((r) => /\.glb$/.test(r.url)).length;
		const before = files();
		expect(before).toBe(1);
		await click(tab, part('same'));
		// A picture still under way at the press may be taken for the new one.
		await expect.poll(files, { timeout: 60_000 }).toBeGreaterThan(before + 2);
		expect(await tab.run(`[${part('same')}.ariaPressed, ${part('same-note')}.hidden, ${part('same-note')}.checkVisibility()]`)).toEqual(['true', false, false]);
		// It is seen which one is pressed.
		expect(await tab.run(`getComputedStyle(${part('same')}).boxShadow`)).not.toBe('none');
		// Turning, zooming and going back work as always.
		const start = await tab.run(`${PLACE}.dataset.look`);
		await openMoves(tab);
		await click(tab, `${PLACE}.querySelector('[data-step=nearer]')`);
		await click(tab, `${PLACE}.querySelector('[data-step=left]')`);
		expect(await tab.run(`${PLACE}.dataset.look`)).not.toBe(start);
		await click(tab, `${PLACE}.querySelector('[data-step=reset]')`);
		expect(await tab.run(`${PLACE}.dataset.look`)).toBe(start);
		await click(tab, part('same'));
		expect(await tab.run(`[${part('same')}.ariaPressed, getComputedStyle(${part('same')}).boxShadow]`)).toEqual(['false', 'none']);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('shows two things as high as they are from the one distance, where the close view fills the picture with both', { timeout: PATIENCE }, async () => {
		const near: number[] = [];
		for (const tall of [0.4, 1.6]) {
			const tab = await visit({ box: panel(tall) });
			await open(tab);
			near.push(heightOfRed(await look(tab)));
			await click(tab, part('same'));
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

	it('opens a wall from the side that takes the dye, and a chosen one is seen without turning', { timeout: PATIENCE }, async () => {
		const GREEN = [40, 200, 40] as const;
		/** One side of the wall takes the dye, the other keeps its colour. */
		const greenOf = async (dyed: 'front' | 'back') => {
			const tab = await visit({ box: [[-1.5, 0, -0.1], [1.5, 2, 0.1]], dyed, dye: GREEN });
			await open(tab);
			await tab.run(`((select) => { delete ${CANVAS}.dataset.still; select.value = '1'; select.dispatchEvent(new Event('change', { bubbles: true })); })(${PLACE}.querySelector('[data-part=places] select'))`);
			const picture = await look(tab);
			const turn = await tab.run<string>(`${PLACE}.dataset.look`);
			let green = 0;
			for (let y = 0; y < picture.height; y++) for (let x = 0; x < picture.width; x++) {
				const [r, g, b] = rgb(picture, x, y);
				if (g > 1.5 * r && g > 1.5 * b && g > 60) green++;
			}
			expect(tab.complaints).toEqual([]);
			await tab.close();
			return { share: green / picture.width / picture.height, turn: Number(/~(\d+),/.exec(turn)![1]) };
		};
		const front = await greenOf('front');
		const behind = await greenOf('back');
		expect([front.turn, behind.turn]).toEqual([START.turn, START.turn + 180]);
		expect(front.share).toBeGreaterThan(0.15);
		// As bright too: the sun comes with it.
		expect(behind.share).toBeGreaterThan(front.share * 0.97);
	});
	it.each<[string, { turn: number; lift: number }, Surface | null]>([['from behind', { turn: 200, lift: 12 }, null], ['from below', { turn: 312, lift: -27.5 }, 'ceiling'], ['on a wall', { turn: 20, lift: 26.57 }, 'wall'], ['a ceiling from above', { turn: 20, lift: 26.57 }, 'ceiling']])('opens as in its picture and comes back to that, whatever it is and wherever its dye is: %s', { timeout: PATIENCE }, async (_, view, held) => {
		const box: Box = [[-0.5, -0.4, -0.3], [0.5, 0.4, 0.3]];
		const tab = await visit({ box, held, dyed: 'back', view });
		await open(tab);
		const picture = await look(tab);
		const wanted = `~${view.turn},${view.lift},1`;
		expect(await tab.run(`${PLACE}.dataset.look`)).toContain(wanted);
		// The thing stands so in the picture too: the corners of the one side that is seen, for it has no other ones, are where that camera has them.
		const on = eye(picture, [0, 0, 0], Math.hypot(1, 0.8, 0.6) / 2, { ...START, ...view });
		const rows = [-0.5, 0.5].flatMap((x) => [-0.4, 0.4].map((y) => on(x, y, Math.cos((view.turn * Math.PI) / 180) > 0 ? 0.3 : -0.3)[1]));
		// In the shade as well as in the sun.
		const seen = Array.from({ length: picture.height }, (_, y) => y).filter((y) => Array.from({ length: picture.width }, (_, x) => rgb(picture, x, y)).some(([r, g, b]) => r > 1.5 * g && r > 1.5 * b && r > 30));
		expect([Math.abs(seen[0]! - Math.min(...rows)), Math.abs(seen.at(-1)! - Math.max(...rows))].map((off) => off < 4), `${seen[0]} to ${seen.at(-1)}, not ${Math.min(...rows)} to ${Math.max(...rows)}`).toEqual([true, true]);
		await openMoves(tab);
		await click(tab, `${PLACE}.querySelector('[data-step=left]')`);
		await click(tab, `${PLACE}.querySelector('[data-step=up]')`);
		expect(await tab.run(`${PLACE}.dataset.look`)).not.toContain(wanted);
		await click(tab, `${PLACE}.querySelector('[data-step=reset]')`);
		expect(await tab.run(`${PLACE}.dataset.look`)).toContain(wanted);
		// Another dye leaves it where it is.
		await tab.run(`((select) => { select.value = '1'; select.dispatchEvent(new Event('change', { bubbles: true })); })(${PLACE}.querySelector('[data-part=places] select'))`);
		expect(await tab.run(`${PLACE}.dataset.look`)).toContain(wanted);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});
	it('gives a ceiling its light on the side that is seen, and a thing that hangs the usual one', { timeout: PATIENCE }, async () => {
		const redOf = async (box: Box) => {
			const tab = await visit({ box, held: 'ceiling' });
			await open(tab);
			const picture = await look(tab);
			const [least, most] = box;
			// The middle of its lower side.
			const [x, y] = eye(picture, [(least[0] + most[0]) / 2, (least[1] + most[1]) / 2, (least[2] + most[2]) / 2], Math.hypot(...most.map((n, i) => n - least[i]!)) / 2, START_BELOW)((least[0] + most[0]) / 2, least[1], (least[2] + most[2]) / 2);
			expect(tab.complaints).toEqual([]);
			await tab.close();
			return rgb(picture, Math.round(x), Math.round(y))[0];
		};
		const flat = await redOf([[-1, -0.1, -1], [1, 0, 1]]);
		const thick = await redOf([[-0.5, -1, -0.5], [0.5, 0, 0.5]]);
		expect(thick).toBeGreaterThan(20);
		expect(flat).toBeGreaterThan(thick * 1.3);
	});

	it.each<[Surface, Box]>([['ground', [[-0.1, 0, -0.1], [0.1, 0.2, 0.1]]], ['wall', [[-0.1, -0.1, 0], [0.1, 0.1, 0.2]]], ['ceiling', [[-0.1, -0.2, -0.1], [0.1, 0, 0.1]]]])('draws the cells where they were calculated: %s', { timeout: PATIENCE }, async (held, box) => {
		const cells = { width: 2, depth: 1, height: 2 };
		const tab = await visit({ box, held, cells });
		await open(tab);
		const picture = await look(tab);
		await click(tab, part('cells'));
		expect(await tab.run(`${part('cells')}.ariaPressed`)).toBe('false');
		const lines = linesOf(held, cells);
		const ends = [0, 1, 2].map((i) => lines.flat().map((p) => p[i]!));
		const [least, most] = [ends.map((all) => Math.min(...all)), ends.map((all) => Math.max(...all))];
		const on = eye(picture, most.map((n, i) => (n + least[i]!) / 2) as [number, number, number], Math.hypot(...most.map((n, i) => n - least[i]!)) / 2, held === 'ceiling' ? START_BELOW : START);
		const isBlue = (x: number, y: number) => {
			const [r, g, b] = rgb(picture, x, y);
			// Behind the thing a line is faint: the red of the thing, which has no blue of its own in this light, has some there.
			return (b > r + 25 && b > g + 8) || (r > 1.5 * g && b > 25);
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

	it.each<[Surface | null, Box]>([
		['wall', [[-0.1, -0.1, 0], [0.1, 0.1, 0.1]]],
		['ceiling', [[-0.1, -0.2, -0.1], [0.1, 0, 0.1]]],
		['ground', [[-0.1, 0, -0.1], [0.1, 0.2, 0.1]]],
		[null, [[-0.1, 0, -0.1], [0.1, 0.2, 0.1]]]
	])('shows a thing where it hangs, and only that has a wall or a ceiling behind it: %s', { timeout: PATIENCE }, async (held, box) => {
		const tab = await visit({ box, held });
		await open(tab);
		const picture = await look(tab);
		const back = backOf(held, box);
		const middle = box[0].map((n, i) => (n + box[1][i]!) / 2) as [number, number, number];
		const on = eye(picture, middle, Math.hypot(...box[0].map((n, i) => box[1][i]! - n)) / 2, held === 'ceiling' ? START_BELOW : START);
		// Close to the left of the thing, on its wall or its ceiling, or beside its front where it has none.
		const behind = back?.middle ?? [0, 0, box[1][2]];
		const [x, y] = on(box[0][0] - 0.03, held === 'ceiling' ? behind[1] : middle[1], held === 'ceiling' ? middle[2] : behind[2]).map(Math.floor) as [number, number];
		const [here, bare] = [rgb(picture, x, y), rgb(picture, 6, picture.height - 7)];
		expect(x).toBeGreaterThan(0);
		// A wall is in the sun, a ceiling seen from below is not.
		expect([held, Math.max(...here.map((n, i) => Math.abs(n - bare[i]!))) > 12], `${here} beside ${bare}`).toEqual([held, back !== null]);
		expect(await tab.run(`${PLACE}.dataset.look`)).toContain(held === 'ceiling' ? '~30,-18,1' : '~30,18,1');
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
		await tab.run(`void ${part('close')}.click()`);
		await tab.until(`${part('stage')}.hidden`);
		await open(tab);
		expect(await tab.run(`${part('cells')}.ariaPressed`)).toBe('false');
		expect(heightOfRed(await look(tab))).toBe(off);
		await tab.close();
	});

	it('says the cells in words, and draws none where it does not know them', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await open(tab);
		const words = await tab.run<string>(`${part('stage')}.innerText`);
		// Only with the cells in the picture this stands under it.
		expect(words).not.toContain(m.cells(3, 0, 2).slice(1));
		// Why, and how certain it is, stands behind the question mark.
		expect(words).not.toContain(m.noGrid);
		await openMoves(tab);
		await click(tab, `${PLACE}.querySelector('.about')`, `document.getElementById('model-about').matches(':popover-open')`);
		const about = await tab.run<string>(`${part('stage')}.innerText`);
		expect(about).toContain(m.likely(m.cells(3, 0, 2)));
		expect(about).toContain(m.noGrid);
		expect(about).toContain(MESSAGES.en.systems.state.candidate);
		expect(await tab.run(`${part('cells')}.checkVisibility()`)).toBe(false);
		await tab.close();
	});

	it('fits on 320 px with everything open', { timeout: PATIENCE }, async () => {
		const tab = await visit({ box: panel(1), held: 'ground', cells: { width: 2, depth: 1, height: 2 }, width: 320 });
		await open(tab);
		await click(tab, part('same'));
		await tab.run(`document.querySelectorAll('details').forEach((d) => (d.open = d.closest('header') === null))`);
		expect(await tab.run('document.documentElement.scrollWidth <= document.documentElement.clientWidth')).toBe(true);
		expect(await tab.run(`[...${PLACE}.querySelectorAll('button')].filter((b) => b.checkVisibility() && b.getBoundingClientRect().height < 43.5).map((b) => b.textContent)`)).toEqual([]);
		await tab.close();
	});
});
