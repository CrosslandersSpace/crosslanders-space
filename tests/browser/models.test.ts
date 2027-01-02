/**
 * The 3D view in a real browser, with the invented model of the sample data (`npm run build`).
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { GRADES, SEASON_NAMES, seasonAt, type SeasonName } from '../../src/lib/season.ts';
import { readdir, readFile } from 'node:fs/promises';
import { brotliCompressSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { model, pose, strip, type Block } from '../../src/lib/models/make.ts';
import { type ModelFile, type Shown, START } from '../../src/lib/models/scene.ts';
import { modelsEn as m } from '../../src/lib/messages-models.ts';
import { bellsOf, BLOOM, type Gloss, lightOn, lit, spreads, SUN } from '../../src/viewer/light.ts';
import { PerspectiveCamera, Vector3 } from 'three';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { card, click, eye, look, openModel, openMoves, rgb } from '../fixtures/drawn.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
const part = (name: string) => `document.querySelector('[data-model] [data-part="${name}"]')`;
const CANVAS = `document.querySelector('[data-model] canvas')`;
/** Files in base64 that come instead of those of the site. */
const answering = (answers: Record<string, string>) =>
	`(() => { const real = fetch, answers = ${JSON.stringify(answers)}; window.fetch = (asked, ...more) => { const found = answers[new URL(asked.url ?? asked, location).pathname]; return found ? Promise.resolve(new Response(Uint8Array.from(atob(found), (c) => c.charCodeAt(0)))) : real(asked, ...more); }; })()`;

/** For a page: light does not spread, so that every face has exactly the one colour that its light makes. */
const PLAIN = `(() => {
	const { shaderSource } = WebGL2RenderingContext.prototype;
	WebGL2RenderingContext.prototype.shaderSource = function (shader, source) { return shaderSource.call(this, shader, source.replace('if (isSpread)', 'if (false)')); };
})();`;

describe.runIf(process.env.TEST_BROWSER)('the 3D view', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);

	const visit = async (path = '/en/items/2', prepare?: (tab: Tab) => Promise<unknown>) => {
		const tab = await browser.tab({ apart: true });
		await prepare?.(tab);
		await tab.open(site.origin + path);
		return tab;
	};
	const show = async (tab: Tab) => {
		await openModel(tab);
	};
	/** The picture as it stands on the screen, inside its round corners: the browser smooths those a little differently after a change around them. `whole`: with them. */
	const seen = async (tab: Tab, whole = false) => {
		const clip = await tab.run<{ x: number; y: number; width: number; height: number }>(`(${CANVAS}.scrollIntoView(), (({ x, y, width, height }, r) => ({ x: x + scrollX + r, y: y + scrollY + r, width: width - 2 * r, height: height - 2 * r }))(${CANVAS}.getBoundingClientRect(), ${whole ? 0 : `Math.ceil(parseFloat(getComputedStyle(${CANVAS}).borderTopLeftRadius)) + 1`}))`);
		// The finer drawing comes when nothing has moved for a moment.
		await tab.until(`'still' in ${CANVAS}.dataset`);
		await tab.run('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))');
		return (await tab.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } })).data as string;
	};

	it('loads nothing of itself where bytes are saved before the reader asks, and names no size', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(Navigator.prototype, 'connection', { value: { saveData: true } })` }));
		await tab.until(`${part('open')} && !${part('open')}.hidden`);
		// The pictures of the page itself, such as the face of a resident, are not of the view.
		const pictures = await tab.run<string[]>(`[...document.images].map((i) => i.src)`);
		expect(tab.sent.filter((r) => /\d\/assets\/|\/models\/|view-/.test(r.url) && !pictures.includes(r.url))).toEqual([]);
		expect(await tab.run(`${part('open')}.textContent`)).toBe(m.open);
		// The program stays about as large as it is: 140 KB as it is sent.
		const [viewer] = (await readdir('.cloudflare/output/v1/workers/default/assets/_app/immutable/workers')).filter((f) => f.startsWith('view-'));
		expect(brotliCompressSync(await readFile(`.cloudflare/output/v1/workers/default/assets/_app/immutable/workers/${viewer}`)).length).toBeLessThan(161_000);
		await tab.close();
	});

	it('draws, turns, comes closer and goes back, with buttons and keys', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await show(tab);
		expect(await tab.run(`${CANVAS}.getAttribute('aria-label')`)).toMatch(/^3D model: ./);
		const first = await seen(tab);
		await tab.run(`document.querySelector('[data-step=right]').click()`);
		const turned = await seen(tab);
		expect(turned).not.toBe(first);
		await tab.run(`document.querySelector('[data-step=reset]').click()`);
		await tab.run(`document.activeElement.blur()`);
		expect(await seen(tab)).toBe(first);
		await tab.run(`${CANVAS}.focus()`);
		const focused = await seen(tab);
		await tab.key('ArrowRight');
		expect(await seen(tab)).not.toBe(focused);
		await tab.run(`document.querySelector('[data-step=reset]').click()`);
		expect(await seen(tab)).toBe(focused);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('takes a dye and its own colours again', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await show(tab);
		const choose = (place: string, value: string) =>
			tab.run(`((s) => { s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event('change')); })(document.querySelector('[data-place="${place}"]'))`);
		const becomes = async (fine: (now: string) => boolean) => {
			for (let tries = 0; tries < 50; tries++) if (fine(await seen(tab))) return true;
			return false;
		};
		const own = await seen(tab);
		await choose('item', '1');
		expect(await becomes((now) => now !== own)).toBe(true);
		await choose('item', '');
		expect(await becomes((now) => now === own)).toBe(true);
		// The face of a resident comes when it is near the window: that is no strip of colours.
		const pictures = await tab.run<string[]>('[...document.images].map((i) => i.src)');
		expect(tab.sent.map((r) => r.url).filter((url) => /\/assets\/.*png$/.test(url) && !pictures.includes(url))).toHaveLength(1);
		await tab.close();
	});

	it('fits on the smallest phone, with parts that a finger can hit', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await show(tab);
		expect(await tab.run('document.documentElement.scrollWidth <= document.documentElement.clientWidth')).toBe(true);
		const small = `[...document.querySelectorAll('[data-model] :is(button, select)')].filter((e) => e.checkVisibility() && (e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5)).length`;
		expect(await tab.run(small)).toBe(0);
		await tab.close();
	});

	it('is not wider than a phone because of a long name in a choice', { timeout: PATIENCE }, async () => {
		const { bytes, box } = model([{ least: [-0.5, 0, 0], most: [0.5, 1, 0.5], material: 0, colour: 0 }], [strip([[90, 150, 80]])]);
		const name = 'A dye with a name that is a good deal longer than a phone is wide';
		const shown: Shown = { id: '2', name: 'Block', models: [{ path: '/invented/block', bytes: 1, places: [{ place: 'item', material: 0, dyes: ['7'] }], skin: null, pattern: [], box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }], dyes: { 7: { name, path: '/invented/blue', pattern: null, accent: false } }, person: null };
		const answers = { '/en/models/2': btoa(JSON.stringify(shown)), '/invented/block': Buffer.from(bytes).toString('base64') };
		const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: answering(answers) }));
		await show(tab);
		expect(await tab.run(`document.querySelector('[data-part=places] select').textContent`)).toContain(name);
		expect(await tab.run('document.documentElement.scrollWidth <= document.documentElement.clientWidth')).toBe(true);
		await tab.close();
	});

	it('can be closed and opened again', { timeout: PATIENCE }, async () => {
		const tab = await visit('/ja/items/2');
		await show(tab);
		const first = await seen(tab);
		await tab.run(`${part('close')}.click()`);
		expect(await tab.run(`[${part('stage')}.hidden, document.activeElement === ${part('open')}]`)).toEqual([true, true]);
		await show(tab);
		expect(await seen(tab)).toBe(first);
		await tab.close();
	});

	it('shows what is worn on a figure that takes poses and colours of skin', { timeout: PATIENCE }, async () => {
		// An invented figure: a trunk on joint 0, an arm to the side on joint 1.
		const block = (least: Block['least'], most: Block['most'], joint: number): Block => ({ least, most, material: 0, colour: 0, joint });
		const files: Record<string, Uint8Array> = {
			'/invented/coat': model([block([-0.2, 0.8, -0.1], [0.2, 1.5, 0.1], 0), block([0.2, 1.3, -0.05], [0.7, 1.4, 0.05], 1)], [strip([[70, 130, 220]])], 1).bytes,
			'/invented/head': model([block([-0.12, 1.5, -0.12], [0.12, 1.8, 0.12], 1)], [strip([[240, 230, 220]])], 1).bytes,
			'/invented/rest': pose([{ up: 0 }, { up: 1.3 }]),
			'/invented/stand': pose([{ up: 0 }, { up: 1.3 }]),
			'/invented/walk': pose([{ up: 0 }, { up: 1.3, turn: 60 }])
		};
		const file = (path: string, skin: number | null): ModelFile => ({ path, bytes: 1, places: [], skin, pattern: [] });
		const rest = { box: [[0, 0, 0], [1, 1, 1]] as Shown['models'][number]['box'], differs: [], withHat: null, form: { stage: null, rarity: null } };
		const shown: Shown = {
			id: '2',
			name: 'Coat',
			models: [{ ...file('/invented/coat', null), ...rest, covers: ['torso'] }],
			dyes: {},
			person: {
				rest: '/invented/rest',
				poses: ['stand', 'walk'].map((id) => ({ id, path: `/invented/${id}` })),
				skins: [{ id: 'skin-1', rgb: [0.1, 0.03, 0.02] }],
				fills: [{ ...file('/invented/head', 0), ...rest, covers: ['head'] }]
			}
		};
		const answers = { '/en/models/2': btoa(JSON.stringify(shown)), ...Object.fromEntries(Object.entries(files).map(([path, bytes]) => [path, Buffer.from(bytes).toString('base64')])) };
		const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: answering(answers) }));
		await show(tab);
		expect(await tab.run(`${part('person')}.hidden`)).toBe(false);
		const choose = async (what: string, value: string, fine: (now: string) => boolean) => {
			await tab.run(`((s) => { s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event('change')); })(document.querySelector('[data-place="${what}"]'))`);
			for (let tries = 0; tries < 50; tries++) {
				const now = await seen(tab);
				if (fine(now)) return now;
			}
			throw new Error(`${what} ${value} did not change the picture`);
		};
		const standing = await seen(tab);
		const walking = await choose('pose', 'walk', (now) => now !== standing);
		await choose('skin', 'skin-1', (now) => now !== walking);
		// It stays so with what is opened next, which is the same thing here.
		const chosen = await seen(tab);
		await tab.run('location.reload()');
		await tab.until(`!('shown' in (${CANVAS}?.dataset ?? {}))`);
		await show(tab);
		expect(await tab.run(`['pose', 'skin'].map((what) => document.querySelector('[data-place="' + what + '"]').value)`)).toEqual(['walk', 'skin-1']);
		expect(await seen(tab)).toBe(chosen);
		await choose('skin', '', (now) => now === walking);
		await choose('pose', 'stand', (now) => now === standing);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('shows what is worn in another pose as if it had been opened in it, also where the piece is then all that there is', { timeout: PATIENCE }, async () => {
		// A coat with an arm straight up, and a tall hat of the figure that sinks into it in one pose: then the coat needs all the room.
		const block = (least: Block['least'], most: Block['most'], joint: number): Block => ({ least, most, material: 0, colour: 0, joint });
		const files: Record<string, Uint8Array> = {
			'/invented/coat': model([block([-0.2, 0.8, -0.1], [0.2, 1.5, 0.1], 0), block([0.2, 1.3, -0.05], [0.4, 2.9, 0.05], 0)], [strip([[70, 130, 220]])], 1).bytes,
			'/invented/legs': model([block([-0.2, 0, -0.1], [0.2, 0.8, 0.1], 0), block([-0.08, 1.5, -0.08], [0.08, 4.2, 0.08], 1)], [strip([[240, 230, 220]])], 1).bytes,
			'/invented/rest': pose([{ up: 0 }, { up: 1.3 }]),
			'/invented/tall': pose([{ up: 0 }, { up: 1.3 }]),
			'/invented/sunk': pose([{ up: 0 }, { up: -0.1 }])
		};
		const file = (path: string) => ({ path, bytes: 1, places: [], skin: null, pattern: [], box: [[0, 0, 0], [1, 1, 1]] as Shown['models'][number]['box'], differs: [], withHat: null, form: { stage: null, rarity: null } });
		const shown: Shown = { id: '2', name: 'Coat', models: [{ ...file('/invented/coat'), covers: ['torso'] }], dyes: {}, person: { rest: '/invented/rest', poses: ['tall', 'sunk'].map((id) => ({ id, path: `/invented/${id}` })), skins: [], fills: [{ ...file('/invented/legs'), covers: ['legs'] }] } };
		const answers = { '/en/models/2': btoa(JSON.stringify(shown)), ...Object.fromEntries(Object.entries(files).map(([path, bytes]) => [path, Buffer.from(bytes).toString('base64')])) };
		const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: answering(answers) }));
		await show(tab);
		const near = () => tab.run<string>(`document.querySelector('[data-model]').dataset.look`).then((text) => Number(text.split('~')[1]!.split(',')[2]));
		const choose = async (value: string, from: string) => {
			await tab.run(`((s) => { s.value = '${value}'; s.dispatchEvent(new Event('change')); })(document.querySelector('[data-place="pose"]'))`);
			for (let tries = 0; tries < 50; tries++) {
				const now = await seen(tab);
				// The first that is another one may be the quick drawing before the finer one.
				if (now !== from) return seen(tab);
			}
			throw new Error(`${value} did not change the picture`);
		};
		const standing = await seen(tab);
		const first = await near();
		const sunk = await choose('sunk', standing);
		expect(first).toBeGreaterThan(1);
		await tab.run('location.reload()');
		await tab.until(`!('shown' in (${CANVAS}?.dataset ?? {}))`);
		await show(tab);
		expect(await near()).toBeLessThan(1);
		expect(await seen(tab)).toBe(sunk);
		expect(await choose('tall', sunk)).toBe(standing);
		expect(await near()).toBeCloseTo(first, 2);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it.each([['what a dye is shown on', 1366, 768], ['what a dye is shown on', 390, 760], ['what is worn', 1366, 768], ['what is worn', 390, 760]])('begins near to %s, and shows all of it from farther away, at %i x %i', { timeout: PATIENCE }, async (what, width, height) => {
		const shirt = model([{ least: [-0.3, 1, -0.15], most: [0.3, 1.5, 0.15], material: 0, colour: 0, joint: 0 }], [strip([[200, 40, 40]])], 1);
		const body = model([{ least: [-0.2, 0, -0.1], most: [0.2, 1.8, 0.1], material: 0, colour: 0, joint: 0 }], [strip([[240, 230, 220]])], 1);
		const file = (path: string) => ({ path, bytes: 1, places: [], skin: null, pattern: [], box: shirt.box, differs: [], withHat: null, form: { stage: null, rarity: null } });
		const shown: Shown = { id: '2', name: 'Shirt', models: [{ ...file('/invented/shirt'), covers: ['shirt'] }], dyes: {}, ...(what === 'what a dye is shown on' && { dyed: {} }), person: { rest: '/invented/rest', poses: [{ id: 'stand', path: '/invented/rest' }], skins: [], fills: [{ ...file('/invented/body'), covers: ['torso'] }] } };
		const files = { '/invented/shirt': shirt.bytes, '/invented/body': body.bytes, '/invented/rest': pose([{ up: 0 }, { up: 1.5 }]) };
		const answers = { '/en/models/2': btoa(JSON.stringify(shown)), ...Object.fromEntries(Object.entries(files).map(([path, bytes]) => [path, Buffer.from(bytes).toString('base64')])) };
		const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: answering(answers) }));
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
		await show(tab);
		/** How much of the picture the shirt takes, up or across, and how far its middle is from the middle of the picture. */
		const shirtIn = async () => {
			const picture = await look(tab);
			const red = Array.from({ length: picture.width * picture.height }, (_, i) => i).filter((i) => ((r, g, b) => r > 90 && r > 2.2 * g && r > 2.2 * b)(...rgb(picture, i % picture.width, Math.floor(i / picture.width))));
			expect(red.length).toBeGreaterThan(100);
			const [down, across] = [red.map((i) => Math.floor(i / picture.width) / picture.height), red.map((i) => (i % picture.width) / picture.width)].map((all) => [all.reduce((a, b) => Math.min(a, b)), all.reduce((a, b) => Math.max(a, b))] as const);
			return { filled: Math.max(down![1] - down![0], across![1] - across![0]), off: Math.max(Math.abs(down![0] + down![1] - 1), Math.abs(across![0] + across![1] - 1)) / 2 };
		};
		const press = async (step: string, times = 1) => {
			await tab.run(`(delete ${CANVAS}.dataset.still, Array.from({ length: ${times} }, () => document.querySelector('.model [data-step="${step}"]').click()))`);
			return shirtIn();
		};
		const near = await shirtIn();
		expect(near.filled).toBeGreaterThan(0.7);
		expect(near.filled).toBeLessThan(0.95);
		expect(near.off).toBeLessThan(0.08);
		const far = await press('farther', 12);
		expect(far.filled).toBeLessThan(near.filled / 2);
		const again = await press('reset');
		expect(again.filled).toBeCloseTo(near.filled, 1);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('has room above a high hat, standing and bent', { timeout: PATIENCE }, async () => {
		const hat = model([{ least: [-0.12, 1.8, -0.12], most: [0.12, 2.9, 0.12], material: 0, colour: 0, joint: 1 }], [strip([[200, 40, 40]])], 1);
		const body = model([{ least: [-0.2, 0, -0.1], most: [0.2, 1.8, 0.1], material: 0, colour: 0, joint: 0 }], [strip([[240, 230, 220]])], 1);
		const joints = (turn: number) => pose([{ up: 0 }, { up: 1.5, turn }]);
		const file = (path: string) => ({ path, bytes: 1, places: [], skin: null, pattern: [], box: hat.box, differs: [], withHat: null, form: { stage: null, rarity: null } });
		const shown: Shown = { id: '2', name: 'Hat', models: [{ ...file('/invented/hat'), covers: ['hat'] }], dyes: {}, person: { rest: '/invented/rest', poses: [{ id: 'stand', path: '/invented/rest' }, { id: 'bent', path: '/invented/bent' }], skins: [], fills: [{ ...file('/invented/body'), covers: ['torso'] }] } };
		const files = { '/invented/hat': hat.bytes, '/invented/body': body.bytes, '/invented/rest': joints(0), '/invented/bent': joints(70) };
		const answers = { '/en/models/2': btoa(JSON.stringify(shown)), ...Object.fromEntries(Object.entries(files).map(([path, bytes]) => [path, Buffer.from(bytes).toString('base64')])) };
		const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: answering(answers) }));
		await tab.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
		await show(tab);
		for (const how of ['stand', 'bent']) {
			await tab.run(`(delete ${CANVAS}.dataset.still, ((s) => { s.value = '${how}'; s.dispatchEvent(new Event('change')); })(document.querySelector('[data-place="pose"]')))`);
			const picture = await look(tab);
			const red = Array.from({ length: picture.width * picture.height }, (_, i) => i).filter((i) => ((r, g, b) => r > 90 && r > 2.2 * g && r > 2.2 * b)(...rgb(picture, i % picture.width, Math.floor(i / picture.width))));
			expect(red.length).toBeGreaterThan(500);
			const [rows, columns] = [red.map((i) => Math.floor(i / picture.width)), red.map((i) => i % picture.width)].map((all) => [all.reduce((a, b) => Math.min(a, b)), all.reduce((a, b) => Math.max(a, b))]);
			const room = Math.min(rows![0]!, picture.height - 1 - rows![1]!, columns![0]!, picture.width - 1 - columns![1]!);
			expect(room, how).toBeGreaterThan(picture.height * 0.03);
		}
		await tab.close();
	});

	it.each([[77, 97, 145], [102, 242, 109]] as const)('has two tones, in the sun and away from it, and no shadow of a thing on itself, with the colour %i %i %i', { timeout: PATIENCE }, async (...colour) => {
		const block = (least: Block['least'], most: Block['most']): Block => ({ least, most, material: 0, colour: 0 });
		/** The colours that are drawn in more than some points of the picture. */
		const drawn = async (blocks: Block[]) => {
			const { bytes, box } = model(blocks, [strip([[...colour], [40, 40, 40]])], 2);
			const shown: Shown = { id: '2', name: 'Block', models: [{ path: '/invented/block', bytes: 1, places: [], skin: null, pattern: [], box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }], dyes: {}, person: null };
			const answers = { '/en/models/2': btoa(JSON.stringify(shown)), '/invented/block': Buffer.from(bytes).toString('base64') };
			const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: PLAIN + answering(answers) }));
			await show(tab);
			const { size, ...many } = await tab.run<{ [colour: string]: number } & { size: [number, number] }>(`(async () => {
				const picture = await createImageBitmap(new Blob([Uint8Array.from(atob('${await seen(tab, true)}'), (c) => c.charCodeAt(0))]));
				const place = new OffscreenCanvas(picture.width, picture.height).getContext('2d');
				place.drawImage(picture, 0, 0);
				const { data } = place.getImageData(0, 0, picture.width, picture.height);
				const many = {};
				for (let i = 0; i < data.length; i += 4) { const c = data.slice(i, i + 3).join(); many[c] = (many[c] ?? 0) + 1; }
				return { ...many, size: [picture.width, picture.height] };
			})()`);
			expect(tab.complaints).toEqual([]);
			await tab.close();
			const like = (wanted: number[]) => Object.entries(many).reduce((sum, [c, points]) => sum + (c.split(',').every((v, i) => Math.abs(Number(v) - wanted[i]!) <= 2) ? points : 0), 0);
			const [r, g, b] = colour.map((c) => c / 255) as [number, number, number];
			const tone = (light?: ReturnType<typeof lightOn>) => like(lit([r, g, b], light).map((c) => c * 255));
			return { size, sunny: tone(), shady: tone(lightOn({ sunny: false })) };
		};
		// From the start its front and its top are in the sun, and its right side is not.
		const cube = await drawn([block([-0.5, 0, -0.5], [0.5, 1, 0.5])]);
		// Each face has its whole area in its one tone, but for the lines, which take at most 1.6 points along each edge.
		const camera = new PerspectiveCamera(10, cube.size[0] / cube.size[1]);
		const [turn, lift, half] = [START.turn, START.lift, 5].map((a) => (a * Math.PI) / 180) as [number, number, number];
		const away = Math.sqrt(0.75) / Math.sin(Math.atan(0.97 * Math.tan(half) * Math.min(1, camera.aspect)));
		camera.position.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift)).multiplyScalar(away);
		camera.lookAt(0, 0, 0);
		camera.updateMatrixWorld();
		const face = (...corners: [number, number, number][]) => {
			const on = corners.map((c) => new Vector3(...c).multiplyScalar(0.5).project(camera)).map(({ x, y }) => [(x * cube.size[0]) / 2, (y * cube.size[1]) / 2] as const);
			const next = (i: number) => on[(i + 1) % on.length]!;
			return { area: Math.abs(on.reduce((sum, [x, y], i) => sum + x * next(i)[1] - next(i)[0] * y, 0)) / 2, edge: on.reduce((sum, [x, y], i) => sum + Math.hypot(next(i)[0] - x, next(i)[1] - y), 0) };
		};
		const front = face([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]);
		const top = face([-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]);
		const right = face([1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]);
		for (const [points, area, edge] of [[cube.sunny, front.area + top.area, front.edge + top.edge], [cube.shady, right.area, right.edge]] as const) {
			expect(points).toBeLessThan(area);
			expect(points).toBeGreaterThan(area - 1.6 * edge);
		}
		// The same block with another one between its front and the sun, beside it in the picture: nothing gets darker, as in the game's preview.
		const between = SUN.clone().applyAxisAngle(new Vector3(0, 1, 0), turn).multiplyScalar(2.2).add(new Vector3(0, 0.5, 0.5)).toArray() as [number, number, number];
		const behind = await drawn([block([-0.5, 0, -0.5], [0.5, 1, 0.5]), { ...block(between.map((c) => c - 0.4) as Block['least'], between.map((c) => c + 0.4) as Block['most']), colour: 1 }]);
		expect(behind.sunny / behind.shady).toBeGreaterThan((cube.sunny / cube.shady) * 0.9);
	});

	it('takes the light of a material as its model tells it, only for the colours that it names', { timeout: PATIENCE }, async () => {
		const [first, second] = [[150, 110, 90], [77, 97, 145]] as const;
		/** The tones of the first and of the second colour of two walls side by side, by the light that they would need. */
		const drawn = async (gloss: Gloss) => {
			const walls = [0, 1].map((colour): Block => ({ least: [colour - 1, 0, -0.1], most: [colour, 1, 0.1], material: 0, colour }));
			const { bytes, box } = model(walls, [strip([[...first], [...second]])], 2, { gloss });
			const shown: Shown = { id: '2', name: 'Walls', models: [{ path: '/invented/walls', bytes: 1, places: [], skin: null, pattern: [], box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }], dyes: {}, person: null };
			const answers = { '/en/models/2': btoa(JSON.stringify(shown)), '/invented/walls': Buffer.from(bytes).toString('base64') };
			const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: PLAIN + answering(answers) }));
			await show(tab);
			const picture = await look(tab);
			expect(tab.complaints).toEqual([]);
			await tab.close();
			const all = Array.from({ length: picture.width * picture.height }, (_, i) => rgb(picture, i % picture.width, Math.floor(i / picture.width)));
			return (which: 0 | 1, light?: ReturnType<typeof lightOn>) => {
				const wanted = lit([first, second][which]!.map((c) => c / 255) as [number, number, number], light).map((c) => c * 255);
				return all.filter((c) => c.every((v, i) => Math.abs(v - wanted[i]!) <= 2)).length / all.length;
			};
		};
		const most = 0.05, none = 0.002;
		// A metal without a picture of its surroundings has nothing of the sun but its gloss, and here it has none.
		const metal = await drawn({ parts: [[0, 2, 0, 1, 0]] });
		expect(metal(0, lightOn({ sunny: false }))).toBeGreaterThan(most);
		expect(metal(0)).toBeLessThan(none);
		expect(metal(1)).toBeGreaterThan(most);
		// More of the light around it, and the sun as before.
		const more = await drawn({ parts: [[1, 0, 0, 1, 0, 3]] });
		expect(more(1, lightOn({ more: 3 }))).toBeGreaterThan(most);
		expect(more(1)).toBeLessThan(none);
		expect(more(0)).toBeGreaterThan(most);
		// What a material gives of its colour without any light is for all of its colours.
		const gives = await drawn({ gives: [1, 0.6] });
		for (const which of [0, 1] as const) {
			expect(gives(which, lightOn({ own: 0.6 }))).toBeGreaterThan(most);
			expect(gives(which)).toBeLessThan(none);
		}
	});

	it('lays the pattern of a glider over its sail: the second colour, on it the first, on both the third, with a black line around each', { timeout: PATIENCE }, async () => {
		const [first, second, third, sail] = [[60, 90, 150], [150, 70, 60], [70, 130, 80], [150, 130, 90]] as const;
		const sheet = [[0, 0, 0], [255, 0, 0], [0, 0, 255], [255, 0, 255], [255, 255, 255], [90, 0, 0]] as [number, number, number][];
		const area = async (marks: typeof sheet, colours: number[]) => {
			const walls = marks.map((_, mark): Block => ({ least: [(mark - 3) / 3, 0, -0.1], most: [(mark - 2) / 3, 1, 0.1], material: 0, colour: colours[mark]!, mark }));
			const { bytes, box } = model(walls, [strip([first, second, third, sail, [0, 0, 0]].map((c) => [...c] as [number, number, number]))], 5, undefined, { sheet: strip(marks), width: marks.length });
			const shown: Shown = { id: '2', name: 'Sail', models: [{ path: '/invented/sail', bytes: 1, places: [], skin: null, pattern: [], box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }], dyes: {}, person: null };
			const answers = { '/en/models/2': btoa(JSON.stringify(shown)), '/invented/sail': Buffer.from(bytes).toString('base64') };
			const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: PLAIN + answering(answers) }));
			await show(tab);
			const picture = await look(tab);
			expect(tab.complaints).toEqual([]);
			await tab.close();
			const all = Array.from({ length: picture.width * picture.height }, (_, i) => rgb(picture, i % picture.width, Math.floor(i / picture.width)));
			return (colour: readonly number[]) => {
				const wanted = lit(colour.map((c) => c / 255) as [number, number, number]).map((c) => c * 255);
				return all.filter((c) => c.every((v, i) => Math.abs(v - wanted[i]!) <= 2)).length / all.length;
			};
		};
		// The same six walls, once painted in these colours from the start, once all in the colour of the sail under the marks.
		const painted = await area(sheet.map(() => [0, 0, 0]), [3, 1, 0, 0, 2, 4]);
		const marked = await area(sheet, sheet.map(() => 3));
		for (const colour of [sail, first, second, third, [0, 0, 0]]) {
			expect(painted(colour)).toBeGreaterThan(0.005);
			expect(Math.abs(marked(colour) / painted(colour) - 1)).toBeLessThan(0.03);
		}
	});

	it('lays the pictures and the marks that a model tells of over its colours, where it tells', { timeout: PATIENCE }, async () => {
		const [first, second, line] = [[150, 110, 90], [77, 97, 145], [40, 90, 60]] as const;
		const light = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
		const times = (colour: readonly number[], by: number) => colour.map((c) => 255 * (1.055 * (light(c / 255) * by) ** (1 / 2.4) - 0.055));
		/** Six walls side by side, by the column of the strip and that of the sheet. Answers how much of the picture has a colour. */
		const area = async (sheet: [number, number, number][], walls: [colour: number, mark: number][], extras: object) => {
			const blocks = walls.map(([colour, mark], i): Block => ({ least: [(i - 2) / 2, 0, -0.1], most: [(i - 1) / 2, 1, 0.1], material: 0, colour, mark }));
			const { bytes, box } = model(blocks, [strip([[...first], [...second]])], 2, extras, { sheet: strip(sheet), width: sheet.length, told: true });
			const shown: Shown = { id: '2', name: 'Walls', models: [{ path: '/invented/walls', bytes: 1, places: [], skin: null, pattern: [], box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }], dyes: {}, person: null };
			const answers = { '/en/models/2': btoa(JSON.stringify(shown)), '/invented/walls': Buffer.from(bytes).toString('base64') };
			const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: PLAIN + answering(answers) }));
			await show(tab);
			const picture = await look(tab);
			expect(tab.complaints).toEqual([]);
			await tab.close();
			const all = Array.from({ length: picture.width * picture.height }, (_, i) => rgb(picture, i % picture.width, Math.floor(i / picture.width)));
			return (colour: readonly number[], falling?: ReturnType<typeof lightOn>) => {
				const wanted = lit(colour.map((c) => c / 255) as [number, number, number], falling).map((c) => c * 255);
				return all.filter((c) => c.every((v, i) => Math.abs(v - wanted[i]!) <= 3)).length / all.length;
			};
		};
		const most = 0.02, none = 0.002;
		// Marks: nothing, painted with the second colour, the edge of that, a line. The numbers of the sheet are light.
		const told = { texture: 1, uv: [1, 1], paint: [[0, 1]], steps: [0.6, 0.1, 0.2], edge: 0.25, line: line.map((c) => light(c / 255)) };
		const marked = await area([[0, 0, 0], [255, 0, 0], [150, 0, 0], [0, 255, 0]], [[0, 0], [0, 1], [0, 2], [0, 3]], { ink: told });
		for (const colour of [first, second, times(second, 0.25), line]) expect(marked(colour), String(colour)).toBeGreaterThan(most);
		expect(marked(times(first, 0.25))).toBeLessThan(none);
		// A picture over the second colour only, and twice as bright.
		const grey = 137;
		const over = await area([[grey, grey, grey], [255, 255, 255]], [[0, 0], [1, 0]], { layers: [{ texture: 1, uv: 1, slots: [1], times: 1.5 }] });
		expect(over(first)).toBeGreaterThan(most);
		expect(over(times(second, light(grey / 255) * 1.5))).toBeGreaterThan(most);
		expect(over(second)).toBeLessThan(none);
		// Leaves on which the sun shines as on level ground have no side away from it.
		const shade = lightOn({ sunny: false });
		expect((await area([[0, 0, 0]], [[0, 0]], {}))(first, shade)).toBeGreaterThan(none);
		expect((await area([[0, 0, 0]], [[0, 0]], { up: true }))(first, shade)).toBeLessThan(none / 10);
	});

	describe('the colours that change with the year', () => {
		const wall = [150, 110, 90] as const;
		const light = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
		const coded = (c: number) => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
		const [one, two, other] = [[0.2, 0.3, 0.05], [0.05, 0.1, 0.4], [0.5, 0.05, 0.05]] as const;
		/** What is of the season of the page, and everything else. */
		const year = (now: readonly number[]) => Object.fromEntries(SEASON_NAMES.map((name) => [name, name === seasonAt(Date.now()) ? now : other]));
		const table = { seasons: GRADES, colours: { c1: year(one), c2: year(two) } };
		const area = async (extras: object, seasons?: string, page?: SeasonName, night = false) => {
			const { bytes, box } = model([{ least: [-1, 0, -0.1], most: [1, 2, 0.1], material: 0, colour: 0, mark: 0 }], [strip([[...wall]])], 1, extras, { sheet: strip([[51, 102, 0]]), width: 1, told: true });
			const shown: Shown = { id: '2', name: 'Wall', models: [{ path: '/invented/wall', bytes: 1, places: [], skin: null, pattern: [], box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }], dyes: {}, person: null, ...(seasons && { seasons }) };
			const answers = { '/en/models/2': btoa(JSON.stringify(shown)), '/invented/wall': Buffer.from(bytes).toString('base64'), '/invented/year': btoa(JSON.stringify(table)) };
			// As if the server had said it: before any script of the page runs.
			const saying = page ? `;new MutationObserver((_, all) => { if (document.body) { document.documentElement.dataset.season = '${page}'; all.disconnect(); } }).observe(document, { childList: true, subtree: true });` : '';
			const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: PLAIN + answering(answers) + saying }));
			await show(tab);
			if (night) await click(tab, `document.querySelector('[data-model] [data-part="dark"]')`);
			const picture = await look(tab);
			expect(tab.complaints).toEqual([]);
			await tab.close();
			const all = Array.from({ length: picture.width * picture.height }, (_, i) => rgb(picture, i % picture.width, Math.floor(i / picture.width)));
			/** Of a linear colour. */
			return (colour: readonly number[]) => {
				const wanted = lit(colour.map((c) => coded(c) / 255) as [number, number, number], lightOn({ night, season: page ?? seasonAt(Date.now()) }), GRADES[page ?? seasonAt(Date.now())], night).map((c) => c * 255);
				return all.filter((c) => c.every((v, i) => Math.abs(v - wanted[i]!) <= 3)).length / all.length;
			};
		};
		const own = wall.map((c) => light(c / 255));
		it.each(
			Object.entries({
				'one for all of it': { extras: { season: { colour: 'c1' } }, colour: one.map((c, i) => c * own[i]!) },
				'three, as much of each as a picture says': { extras: { season: { colours: ['c1', 'c2', 'c1'], weights: 1 } }, colour: one.map((c, i) => (c * 51 + two[i]! * 102) / 153) },
				'none that is not in the table': { extras: { season: { colour: 'c9' } }, colour: own },
				'none for a thing that asks for none': { extras: {}, colour: own }
			})
		)('%s', { timeout: PATIENCE }, async (_, { extras, colour }) => {
			expect((await area(extras, '/invented/year'))(colour)).toBeGreaterThan(0.05);
		});
		it('are those of the season that the page says, whatever day it is', { timeout: PATIENCE }, async () => {
			const another = SEASON_NAMES.find((name) => GRADES[name] !== GRADES[seasonAt(Date.now())])!;
			expect((await area({ season: { colour: 'c1' } }, '/invented/year', another))(other.map((c, i) => c * own[i]!))).toBeGreaterThan(0.05);
		});
		it.each(['spring', 'autumn', 'winter'] as const)('by night too, in the light of the nights of that season: %s', { timeout: PATIENCE }, async (season) => {
			const seen = await area({}, undefined, season, true);
			expect(seen(own)).toBeGreaterThan(0.05);
		});
		it('stay those of the file without a table', { timeout: PATIENCE }, async () => {
			expect((await area({ season: { colour: 'c1' } }))(own)).toBeGreaterThan(0.05);
		});
	});

	describe('a material of its own kind, whose colour comes from the pictures and numbers that come with it', () => {
		const [wall, glass] = [[150, 110, 90], [77, 97, 145]] as const;
		const light = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
		const times = (colour: readonly number[], by: number) => colour.map((c) => 255 * (1.055 * (light(c / 255) * by) ** (1 / 2.4) - 0.055));
		const area = async (own: object) => {
			const { bytes, box } = model([{ least: [-1, 0, -0.1], most: [1, 2, 0.1], material: 0, colour: 0, mark: 0 }], [strip([[...wall]])], 1, { own }, { sheet: strip([[51, 51, 51]]), width: 1, told: true });
			const shown: Shown = { id: '2', name: 'Wall', models: [{ path: '/invented/wall', bytes: 1, places: [], skin: null, pattern: [], box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }], dyes: {}, person: null };
			const answers = { '/en/models/2': btoa(JSON.stringify(shown)), '/invented/wall': Buffer.from(bytes).toString('base64') };
			const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: PLAIN + answering(answers) }));
			await show(tab);
			const picture = await look(tab);
			expect(tab.complaints).toEqual([]);
			await tab.close();
			const all = Array.from({ length: picture.width * picture.height }, (_, i) => rgb(picture, i % picture.width, Math.floor(i / picture.width)));
			return (colour: readonly number[]) => {
				const wanted = lit(colour.map((c) => c / 255) as [number, number, number]).map((c) => c * 255);
				return all.filter((c) => c.every((v, i) => Math.abs(v - wanted[i]!) <= 3)).length / all.length;
			};
		};
		const own = glass.map((c) => light(c / 255));
		const none = [0, 0, 0];
		it.each(
			Object.entries({
				// Strokes: the sheet has 0.2 everywhere, so (0.2 + 0.5) * (0.2 + 0.3) of the colour is left.
				paper: { colour: times(wall, 0.35), with: { uv: [1], plain: ['fine', 'marks'], pictures: { fine: 1, marks: 1 }, values: { often: 1, markColour: [0.3, 0.3, 0.3] } } },
				// The others have colours of their own, whatever the strip says.
				glass: { colour: glass, with: { pictures: { mirror: 1 }, values: { first: own, second: own, sun: none, moon: none } } },
				bark: { colour: glass, with: { plain: ['near', 'far'], pictures: { mask0: 1, mask1: 1, mask2: 1, mask3: 1, near: 1, far: 1 }, values: { colours: [own, own, own, own], sizes: [100, 100, 100, 100], bumps: [100, 100], blend: [-500, 1000], place: [0, 0, 0, 1] } } },
				pipes: { colour: glass, with: { uv: [1], pictures: { bubbles: 1 }, values: { rise: [0, 1], body: own, bubble: own, speck: own, rimTint: none, low: none, top: none, rims: [0.084, 0.392, 0.75], moves: [0.05, 0.05, 0.1, 0.2], place: [0, 0, 0, 1] } } }
			})
		)('%s', { timeout: PATIENCE }, async (kind, { colour, with: given }) => {
			const seen = await area({ kind, ...given });
			// The sheet tilts a trunk too, so its light is another one: here it only counts that it is drawn.
			if (kind !== 'bark') expect(seen(colour)).toBeGreaterThan(0.05);
			expect(seen(wall)).toBeLessThan(0.002);
		});
	});

	it('has the light on the side that is seen, also of a wall that is shown from behind', { timeout: PATIENCE }, async () => {
		// Only its back takes the dye, so that is what one sees first.
		const wall = (only: 'front' | 'back', material: number): Block => ({ least: [-1, 0, -0.1], most: [1, 2, 0.1], material, colour: 0, only });
		const { bytes, box } = model([wall('front', 0), wall('back', 1)], [strip([[200, 40, 40]]), strip([[77, 97, 145]])]);
		const shown: Shown = { id: '2', name: 'Wall', models: [{ path: '/invented/wall', bytes: 1, places: [{ place: 'item', material: 1, dyes: ['7'] }], skin: null, pattern: [], box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }], dyes: { '7': { path: '/invented/dye', pattern: null, name: 'Dye', accent: false } }, person: null };
		const answers = { '/en/models/2': btoa(JSON.stringify(shown)), '/invented/wall': Buffer.from(bytes).toString('base64') };
		const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: PLAIN + answering(answers) }));
		await show(tab);
		const picture = await look(tab);
		const like = (light?: ReturnType<typeof lightOn>) => {
			const wanted = lit([77 / 255, 97 / 255, 145 / 255], light).map((c) => c * 255);
			return Array.from({ length: picture.width * picture.height }, (_, i) => rgb(picture, i % picture.width, Math.floor(i / picture.width))).filter((c) => c.every((v, i) => Math.abs(v - wanted[i]!) <= 2)).length;
		};
		expect(like()).toBeGreaterThan(picture.width * picture.height * 0.1);
		expect(like(lightOn({ sunny: false }))).toBeLessThan(like() / 50);
		await tab.close();
	});

	it('spreads light over a thing by day, as much as the numbers say, and nothing beside it', { timeout: PATIENCE }, async () => {
		const colour = [200 / 255, 170 / 255, 120 / 255] as [number, number, number];
		const { bytes, box } = model([{ least: [-1, 0, -0.01], most: [1, 2, 0.01], material: 0, colour: 0 }], [strip([[200, 170, 120]])]);
		const shown: Shown = { id: '2', name: 'Wall', models: [{ path: '/invented/wall', bytes: 1, places: [], skin: null, pattern: [], box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }], dyes: {}, person: null };
		const answers = { '/en/models/2': btoa(JSON.stringify(shown)), '/invented/wall': Buffer.from(bytes).toString('base64') };
		const drawn = async (before: string) => {
			const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: before + answering(answers) }));
			await show(tab);
			const picture = await look(tab);
			expect(tab.complaints).toEqual([]);
			await tab.close();
			return picture;
		};
		const [without, spread] = [await drawn(PLAIN), await drawn('')];
		const { width, height } = spread;
		const on = eye(spread, [0, 1, 0], Math.hypot(2, 2, 0.02) / 2);
		// The wall in the picture, in rows and columns of four points.
		const corners = ([[-1, 0], [1, 0], [1, 2], [-1, 2]] as const).map(([x, y]) => on(x, y, 0.01));
		const inside = (x: number, y: number) => corners.every(([ax, ay], i) => { const [bx, by] = corners[(i + 1) % 4]!; return (bx - ax) * (y - ay) - (by - ay) * (x - ax) < 0; });
		const cells: [number, number][] = [];
		for (let y = 2; y < height; y += 4) for (let x = 2; x < width; x += 4) if (inside(x, y)) cells.push([x, y]);
		const linear = colour.map((c) => ((c + 0.055) / 1.055) ** 2.4) as [number, number, number];
		const light = lightOn();
		const from = spreads(linear.map((c, i) => c * light[i]!) as [number, number, number]);
		const wide = bellsOf(BLOOM.drawn.day).map((w) => w * width);
		/** Which part of a bell around this point lies on the wall. */
		const covered = (x: number, y: number, end: number) => (cells.reduce((sum, [a, b]) => sum + Math.exp((-16.7 * ((a - x) ** 2 + (b - y) ** 2)) / end ** 2), 0) * 16 * 16.7) / (Math.PI * end ** 2);
		for (const [x, y] of [[0, 1], [-0.8, 1], [0.8, 1.8], [0, 0.15]] as const) {
			const [px, py] = on(x, y, 0.01);
			const more = [0, 1, 2].map((c) => from[c]! * BLOOM.bells.reduce((sum, { strong }, i) => sum + strong[c]! * covered(px, py, wide[i]!), 0));
			const wanted = lit(colour, light.map((l, c) => l + more[c]! / linear[c]!) as [number, number, number]).map((c) => c * 255);
			const here = rgb(spread, Math.floor(px), Math.floor(py));
			for (const [i, c] of here.entries()) expect(Math.abs(c - wanted[i]!), `at ${x}, ${y}: ${here} instead of ${wanted}`).toBeLessThan(4);
			expect(here[1]).toBeGreaterThan(rgb(without, Math.floor(px), Math.floor(py))[1] + 3);
		}
		// Left and right of it, and over it, is the same paper as without.
		const left = Math.min(...corners.map(([x]) => x));
		for (const [x, y] of [[left - 5, height / 2], [left / 2, height / 2], [width / 2, 3]] as const) expect(rgb(spread, Math.floor(x), Math.floor(y))).toEqual(rgb(without, Math.floor(x), Math.floor(y)));
	});

	it('comes back by itself as it was when the browser takes the graphics away, and once more when the reader asks', { timeout: PATIENCE }, async () => {
		const forms = [{ stage: 'grown', rarity: null }, { stage: 'sprout', rarity: null }] as const;
		const made = forms.map((_, i) => model([{ least: [-0.2, 0, -0.3], most: [0.2, 1 - i * 0.5, 0.3], material: 0, colour: 0 }], [strip([[200, 40, 40]])]));
		const shown: Shown = { id: '2', name: 'Plant', dyes: {}, person: null, models: forms.map((form, i) => ({ path: `/invented/plant-${i}`, bytes: 1, places: [], skin: null, pattern: [], box: made[i]!.box, differs: [], withHat: null, covers: [], form })) };
		const answers = { '/en/models/2': btoa(JSON.stringify(shown)), ...Object.fromEntries(made.map(({ bytes }, i) => [`/invented/plant-${i}`, Buffer.from(bytes).toString('base64')])) };
		const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: answering(answers) }));
		await show(tab);
		await tab.run(`((s) => { s.value = '1'; s.dispatchEvent(new Event('change')); })(document.querySelector('[data-place="form"]'))`);
		await openMoves(tab);
		for (const step of ['left', 'nearer']) await click(tab, `document.querySelector('[data-model] [data-step=${step}]')`);
		// The way to the new view has ended.
		await tab.run('new Promise((done) => setTimeout(done, 800))');
		const now = () => tab.run<string>(`document.querySelector('[data-model]').dataset.look`);
		const [before, picture] = [await now(), await seen(tab)];
		const lose = () => tab.run(`(${CANVAS}.wasLost = true, ${CANVAS}.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())`);
		await lose();
		await tab.until(`!${CANVAS}.wasLost && 'shown' in ${CANVAS}.dataset && 'still' in ${CANVAS}.dataset`);
		expect(await now()).toBe(before);
		expect(await tab.run(`document.querySelector('[data-place="form"]').value`)).toBe('1');
		expect(await seen(tab)).toBe(picture);
		// Taken away again at once: a device that is too weak is left in peace.
		await lose();
		await tab.until(`${part('open')}.checkVisibility() && !${part('open')}.disabled`);
		expect(await tab.run(`${part('status')}.textContent`)).toBe(m.failed);
		await show(tab);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('offers the forms of a plant by name', { timeout: PATIENCE }, async () => {
		const forms = [{ stage: 'grown', rarity: 'rare' }, { stage: 'sprout', rarity: null }, { stage: null, rarity: null }] as const;
		const made = forms.map((_, i) => model([{ least: [-0.2, 0, -0.2], most: [0.2, 1 - i * 0.3, 0.2], material: 0, colour: 0 }], [strip([[90, 150, 80]])]));
		const shown: Shown = {
			id: '2', name: 'Plant', dyes: {}, person: null,
			models: forms.map((form, i) => ({ path: `/invented/plant-${i}`, bytes: 1, places: [], skin: null, pattern: [], box: made[i]!.box, differs: [], withHat: null, covers: [], form }))
		};
		const answers = { '/en/models/2': btoa(JSON.stringify(shown)), ...Object.fromEntries(made.map(({ bytes }, i) => [`/invented/plant-${i}`, Buffer.from(bytes).toString('base64')])) };
		const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: answering(answers) }));
		await show(tab);
		expect(await tab.run(`[...document.querySelectorAll('[data-place=form] option')].map((o) => o.textContent)`)).toEqual(['Grown · Rare', 'Sprout', 'Form 3']);
		const first = await seen(tab);
		await tab.run(`((s) => { s.value = '1'; s.dispatchEvent(new Event('change')); })(document.querySelector('[data-place=form]'))`);
		for (let tries = 0; tries < 50 && (await seen(tab)) === first; tries++);
		expect(await seen(tab)).not.toBe(first);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('stands as in its picture in every form, by day and in the dark', { timeout: PATIENCE }, async () => {
		const view = { turn: 312, lift: -21 };
		const forms = [{ stage: 'grown', rarity: null }, { stage: 'sprout', rarity: null }] as const;
		const made = forms.map((_, i) => model([{ least: [-0.2, 0, -0.3], most: [0.2, 1 - i * 0.5, 0.3], material: 0, colour: 0 }], [strip([[200, 40, 40]])]));
		const shown: Shown = { id: '2', name: 'Plant', dyes: {}, person: null, view, models: forms.map((form, i) => ({ path: `/invented/plant-${i}`, bytes: 1, places: [], skin: null, pattern: [], box: made[i]!.box, differs: [], withHat: null, covers: [], form })) };
		const answers = { '/en/models/2': btoa(JSON.stringify(shown)), ...Object.fromEntries(made.map(({ bytes }, i) => [`/invented/plant-${i}`, Buffer.from(bytes).toString('base64')])) };
		const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: answering(answers) }));
		await show(tab);
		const now = () => tab.run<string>(`document.querySelector('[data-model]').dataset.look`);
		const wanted = `~${view.turn},${view.lift},1`;
		const press = async (run: string) => {
			const before = await seen(tab);
			await tab.run(run);
			for (let tries = 0; tries < 50 && (await seen(tab)) === before; tries++);
			expect(await seen(tab)).not.toBe(before);
			expect(await now()).toContain(wanted);
		};
		expect(await now()).toContain(wanted);
		const choose = (value: number) => `((s) => { s.value = '${value}'; s.dispatchEvent(new Event('change')); })(document.querySelector('[data-place=form]'))`;
		const dark = `document.querySelector('[data-model] [data-part=dark]').click()`;
		await press(choose(1));
		await press(dark);
		await press(choose(0));
		await press(dark);
		// What the reader turned is not taken back by another form, nor by the dark.
		await tab.run(`document.querySelector('[data-step=left]').click()`);
		await tab.until(`!document.querySelector('[data-model]').dataset.look.includes('${wanted}')`);
		const turned = (await now()).split('~')[1];
		await tab.run(dark);
		await tab.run(choose(1));
		expect((await now()).split('~')[1]).toBe(turned);
		await tab.run(`document.querySelector('[data-step=reset]').click()`);
		await tab.until(`document.querySelector('[data-model]').dataset.look.includes('${wanted}')`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('follows the small pictures of the forms, also when one was chosen before it was there', { timeout: PATIENCE }, async () => {
		const forms = [{ stage: 'grown', rarity: 'rare' }, { stage: 'sprout', rarity: null }, { stage: null, rarity: null }] as const;
		const made = forms.map((_, i) => model([{ least: [-0.2, 0, -0.2], most: [0.2, 1 - i * 0.3, 0.2], material: 0, colour: 0 }], [strip([[90, 150, 80]])]));
		const shown: Shown = { id: '2', name: 'Plant', dyes: {}, person: null, models: forms.map((form, i) => ({ path: `/invented/plant-${i}`, bytes: 1, places: [], skin: null, pattern: [], box: made[i]!.box, differs: [], withHat: null, covers: [], form })) };
		const answers = { '/en/models/2': btoa(JSON.stringify(shown)), ...Object.fromEntries(made.map(({ bytes }, i) => [`/invented/plant-${i}`, Buffer.from(bytes).toString('base64')])) };
		const row = forms.map((_, i) => `<label><input type="radio" name="look" value="${i}"${i === 1 ? ' checked' : ''}>${i}</label>`).join('');
		// It stands there before the script that connects it, and where the component puts its own.
		const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: `${answering(answers)};new MutationObserver((_, watch) => { const e = document.querySelector('[data-look-of]'); if (e) { watch.disconnect(); e.insertAdjacentHTML('afterbegin', ${JSON.stringify(`<fieldset data-looks>${row}</fieldset>`)}); e.firstChild.className = [...e.classList].find((c) => /^svelte-/.test(c)); e.classList.add('many'); } }).observe(document, { childList: true, subtree: true })` }));
		await show(tab);
		const form = `document.querySelector('[data-place=form]')`;
		await tab.until(`${form}?.value === '1'`);
		expect(await tab.run(`${form}.checkVisibility()`)).toBe(false);
		const first = await seen(tab);
		await tab.run(`document.querySelector('[data-looks] input[value="0"]').click()`);
		expect(await tab.run(`${form}.value`)).toBe('0');
		for (let tries = 0; tries < 50 && (await seen(tab)) === first; tries++);
		expect(await seen(tab)).not.toBe(first);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('has one choice for all materials that take the same dye', { timeout: PATIENCE }, async () => {
		const { bytes, box } = model([{ least: [-0.5, 0, 0], most: [0, 1, 0.5], material: 0, colour: 0 }, { least: [0, 0, 0], most: [0.5, 1, 0.5], material: 1, colour: 0 }], [strip([[90, 150, 80]]), strip([[90, 150, 80]])]);
		const places = [0, 1].map((material) => ({ place: 'item' as const, material, dyes: ['7'] }));
		const shown: Shown = { id: '2', name: 'Blocks', models: [{ path: '/invented/blocks', bytes: 1, places, skin: null, pattern: [], box, differs: [], withHat: null, covers: [], form: { stage: null, rarity: null } }], dyes: { 7: { name: 'Blue', path: '/invented/blue', pattern: null, accent: false } }, person: null };
		const answers = { '/en/models/2': btoa(JSON.stringify(shown)), '/invented/blocks': Buffer.from(bytes).toString('base64'), '/invented/blue': Buffer.from(strip([[60, 90, 170]])).toString('base64') };
		const tab = await visit('/en/items/2', (t) => t.send('Page.addScriptToEvaluateOnNewDocument', { source: answering(answers) }));
		await show(tab);
		expect(await tab.run(`[...document.querySelectorAll('[data-part=places] select')].map((s) => s.dataset.place)`)).toEqual(['item']);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('says so without WebGL, without scripts, and when the model does not come', { timeout: PATIENCE }, async () => {
		const none = await visit('/en/items/2', (tab) => tab.send('Page.addScriptToEvaluateOnNewDocument', { source: 'HTMLCanvasElement.prototype.getContext = () => null;' }));
		// It comes by itself, so nobody has to ask to be told.
		await none.until(`${part('status')}.textContent === ${JSON.stringify(m.noWebgl)}`);
		await none.close();

		const lost = await visit('/en/items/2', async (tab) => {
			await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: card(true) });
			await tab.send('Network.setBlockedURLs', { urls: ['*/assets/*'] });
		});
		await lost.until(`${part('status')}.textContent === ${JSON.stringify(m.failed)}`);
		expect(await lost.run(`[${part('open')}.hidden, ${part('open')}.disabled]`)).toEqual([false, false]);
		await lost.close();

		const page = await (await fetch(`${site.origin}/en/items/2`)).text();
		expect(page).toContain(m.off);
	});

	it('is not on the page of a thing without a model', { timeout: PATIENCE }, async () => {
		expect(await (await fetch(`${site.origin}/en/items/1`)).text()).not.toContain('data-model');
	});
});
