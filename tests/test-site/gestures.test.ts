/**
 * The gestures of the book in a browser: an invented figure of blocks that rises, and a real mouse.
 * Runs only with TEST_BROWSER, because it builds the site and needs Chrome or Edge.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bookWords } from '../../src/lib/book/words.ts';
import type { BookSource } from '../../src/lib/contracts/book.ts';
import { model, pose, strip, type Block } from '../../src/lib/models/make.ts';
import { buildSite } from '../../tools/test-site/build.ts';
import { serve } from '../../tools/test-site/serve.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { withDetails } from '../fixtures/details.ts';
import { look, rgb } from '../fixtures/drawn.ts';
import { becomes, press } from '../fixtures/hand.ts';
import { movement } from '../fixtures/movement.ts';
import { fixture, withPackage } from '../fixtures/package.ts';

const PATIENCE = 60_000;
const [ALONE, TOGETHER, TITLE] = ['9041', '9042', '9043'] as const;
const NAMES = { [ALONE]: 'Rise', [TOGETHER]: 'Rise together', [TITLE]: 'Riser' };
const BOOK: BookSource = { items: [{ id: ALONE, kind: 'emotes', in: [['alone']] }, { id: TOGETHER, kind: 'emotes', in: [['together']] }, { id: TITLE, kind: 'emotes', in: [['titles']] }], faces: {}, tiles: {} };
const block = (joint: number, least: Block['least'], most: Block['most'], material = 0): Block => ({ least, most, material, colour: 0, joint });
const WHITE = strip([[255, 255, 255]]);

describe.runIf(process.env.TEST_BROWSER)('the gestures', () => {
	let root: string;
	let site: { origin: string; server: Server };
	let browser: Browser;
	beforeAll(async () => {
		root = await mkdtemp(join(tmpdir(), 'space-gestures-'));
		await mkdir(join(root, 'book'));
		await writeFile(join(root, 'book/book.json'), JSON.stringify(BOOK));
		const lines: object[] = [];
		const store = async (bytes: Uint8Array, ending: string) => {
			const file = createHash('sha256').update(bytes).digest('hex');
			await mkdir(join(root, 'made/files', file.slice(0, 2)), { recursive: true });
			await writeFile(join(root, 'made/files', file.slice(0, 2), `${file}.${ending}`), bytes);
			return { file, bytes: bytes.length };
		};
		const media = 'model/gltf-binary';
		const avatar = (id: string) => ({ type: 'avatar', id });
		const joints = (turn: number) => pose([0.9, 0.35, 0.35].map((up) => ({ up, turn })));
		const rest = await store(joints(0), 'glb');
		lines.push({ about: avatar('rest'), use: 'pose', media, ...rest }, { about: avatar('stand'), use: 'pose', media, ...(await store(joints(3), 'glb')) });
		const wear = async (id: string, blocks: Block[], covers: string[], strips = [WHITE]) => {
			const { bytes, ...measures } = model(blocks, strips, 1);
			const kept = await store(bytes, 'glb');
			lines.push({ about: avatar(id), use: 'model', media, ...kept, ...measures, dye: [], skeleton: rest.file, covers, differs: [] });
			return kept.file;
		};
		await wear('body', [block(0, [-0.2, 0, -0.1], [0.2, 1.5, 0.1])], ['torso', 'legs', 'feet']);
		// The eyes are a plate before the head, and the mouth is hidden in it.
		const head = await wear('head', [block(2, [-0.2, 1.5, -0.2], [0.2, 1.9, 0.2]), block(2, [-0.01, 1.6, -0.01], [0.01, 1.62, 0.01], 1), block(2, [-0.2, 1.5, 0.21], [0.2, 1.9, 0.22], 2)], ['head'], [WHITE, WHITE, WHITE]);
		// Four small pictures beside each other: blue, red and twice green.
		const sheet = { ...(await store(strip([[20, 40, 230], [230, 30, 20], [20, 200, 40], [20, 200, 40]]), 'png')), width: 4, height: 1 };
		const { bytes: brows } = model([block(2, [-0.01, 1.7, -0.01], [0.01, 1.71, 0.01]), block(2, [-0.01, 1.7, -0.01], [0.01, 1.71, 0.01], 1)], [WHITE, WHITE], 1);
		lines.push({ about: avatar('face'), use: 'face', model: head, eyes: { ...sheet, material: 2 }, mouth: { ...sheet, material: 1 }, brows: { ...(await store(brows, 'glb')), left: sheet, right: sheet } });
		// So long that nothing begins again while somebody looks.
		const rise = (role: number) => ({ name: `${role}.loop`, seconds: 400, from: 0.9, to: 60.9, face: { eyes: [[0, 1, 0]] as [number, number, number][] } });
		const gesture = async (id: string, roles: object[], more: object) => lines.push({ about: { type: 'item', id }, use: 'motion', media, ...(await store(movement(3, roles.map((_, i) => rise(i))), 'glb')), skeleton: rest.file, roles, box: [[-1, 0, -1], [1, 4, 1]], ...more });
		await gesture(ALONE, [{ at: [0, 0, 0], turn: 0 }], { lacks: [] });
		await gesture(TOGETHER, [{ at: [-0.5, 0, 0], turn: 0 }, { at: [0.5, 0, 0], turn: 180 }], { view: 0, lacks: ['effects', 'sound'] });
		await writeFile(join(root, 'made/assets.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n'));
		const f = fixture();
		withDetails(f);
		const [pebble] = f.datasets.items as Record<string, unknown>[];
		for (const [id, text] of Object.entries(NAMES)) {
			(f.datasets.items as unknown[]).push({ ...pebble, id: Number(id), config_names: [`int_${id}`] });
			for (const locale of ['en', 'ja']) (f.datasets[`localization/${locale}`] as unknown[]).push({ dataset: 'items', id: Number(id), field: 'name', key: `IntKey_9${id}`, text });
		}
		await withPackage(f, (directory) => buildSite({ directory, assets: [join(root, 'made')], book: join(root, 'book'), out: join(root, 'site') }));
		site = await serve(() => join(root, 'site/files'), 0, () => false);
		browser = await openBrowser();
	}, 300_000);
	afterAll(async () => {
		await browser?.close();
		site?.server.closeAllConnections();
		site?.server.close();
		if (root) await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
	}, PATIENCE);

	const part = (name: string) => `[data-model] [data-part="${name}"]`;
	const open = async (id: string, calm = false) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width: 1536, height: 730, deviceScaleFactor: 1, mobile: false });
		if (calm) await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
		await tab.open(`${site.origin}/en/book/emotes`);
		await tab.until(`document.querySelector('[data-part=list] [data-id="${id}"]')`);
		await press(tab, `[data-part=list] [data-id="${id}"] button`);
		return tab;
	};
	/** Where the processor draws, a model waits for a press. */
	const model3d = async (tab: Tab) => {
		await tab.until(`document.querySelector('${part('open')}') && (document.querySelector('${part('play')}').checkVisibility() || (document.querySelector('${part('open')}').checkVisibility() && !document.querySelector('${part('open')}').disabled))`);
		if (!(await tab.run(`document.querySelector('${part('play')}').checkVisibility()`))) await press(tab, part('open'));
		await tab.until(`'shown' in (document.querySelector('[data-model] canvas')?.dataset ?? {})`);
	};
	const pressed = `document.querySelector('${part('play')}').ariaPressed`;
	/** How far up the red eyes are, as a share of the height; they are red only while the sheet lies on them. */
	const eyes = async (tab: Tab): Promise<{ up: number; across: number }> => {
		const seen = await look(tab);
		const red: [number, number][] = [];
		for (let y = 0; y < seen.height; y += 2)
			for (let x = 0; x < seen.width; x += 2) {
				const [r, g, b] = rgb(seen, x, y);
				if (r > 90 && r > g * 2 && r > b * 2) red.push([x, y]);
			}
		expect(red.length).toBeGreaterThan(5);
		const mean = (at: 0 | 1) => red.reduce((sum, p) => sum + p[at], 0) / red.length;
		return { up: 1 - mean(1) / seen.height, across: mean(0) / seen.width };
	};

	it('moves by itself when it is opened, holds at a press and goes on at the next', { timeout: PATIENCE }, async () => {
		const tab = await open(ALONE);
		await model3d(tab);
		expect(await tab.run(pressed)).toBe('true');
		const first = await eyes(tab);
		await tab.run('new Promise((done) => setTimeout(done, 1500))');
		const second = await eyes(tab);
		expect(second.up).toBeGreaterThan(first.up + 0.01);
		await press(tab, part('play'));
		await becomes(tab, pressed, 'false');
		const held = await eyes(tab);
		await tab.run('new Promise((done) => setTimeout(done, 700))');
		expect((await eyes(tab)).up).toBeCloseTo(held.up, 2);
		await press(tab, part('play'));
		await tab.run('new Promise((done) => setTimeout(done, 1500))');
		expect((await eyes(tab)).up).toBeGreaterThan(held.up + 0.01);
		// Alone there is nobody to change with, and no pose to choose.
		expect(await tab.run(`document.querySelector('${part('swap')}').checkVisibility()`)).toBe(false);
		expect(await tab.run(`document.querySelector('[data-model] [data-place=pose]')`)).toBeNull();
	});
	it('stands still for who has asked for calm, until they press', { timeout: PATIENCE }, async () => {
		const tab = await open(ALONE, true);
		await model3d(tab);
		expect(await tab.run(pressed)).toBe('false');
		const first = await eyes(tab);
		await tab.run('new Promise((done) => setTimeout(done, 1000))');
		expect((await eyes(tab)).up).toBeCloseTo(first.up, 2);
		await press(tab, part('play'));
		await tab.run('new Promise((done) => setTimeout(done, 1500))');
		expect((await eyes(tab)).up).toBeGreaterThan(first.up + 0.01);
	});
	it('shows two together, and the reader can take the part of the other', { timeout: PATIENCE }, async () => {
		const tab = await open(TOGETHER, true);
		await model3d(tab);
		// Only the one on the left looks here, and after the change the other one does, in the same place.
		expect((await eyes(tab)).across).toBeLessThan(0.5);
		const before = await tab.run<string>(`document.querySelector('[data-model]').dataset.look`);
		await press(tab, part('swap'));
		await tab.until(`document.querySelector('[data-model]').dataset.look !== ${JSON.stringify(before)}`);
		expect((await eyes(tab)).across).toBeLessThan(0.5);
		expect(await tab.run(`document.querySelector('#model-about').textContent`)).toContain('Still missing from this movement: effects, sound.');
	});
	it.each([['a wide screen', 1536, 730], ['a phone', 390, 760]] as const)('has the whole quick view in sight on %s, with all its buttons', { timeout: PATIENCE }, async (_, width, height) => {
		const tab = await open(ALONE, true);
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
		await model3d(tab);
		expect(await tab.run(`[document.querySelector('[data-part=look]'), ...document.querySelectorAll('[data-part=look] button')].filter((e) => e.checkVisibility()).filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).map((e) => e.outerHTML.slice(0, 200))`)).toEqual([]);
		// In the book one comes nearer without opening anything first.
		expect(await tab.run(`document.querySelector('[data-part=look] [data-step=nearer]').checkVisibility()`)).toBe(true);
		await tab.close();
	});
	it.each([['a wide screen', 1536, 730], ['a phone', 390, 760]] as const)('says in the details on %s that the way to it is open, and not how many one can carry', { timeout: PATIENCE }, async (_, width, height) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
		for (const id of [ALONE, TITLE]) {
			await tab.open(`${site.origin}/en/book/emotes/${id}`);
			await tab.until(`document.querySelector('[data-whole-of="${id}"]')?.checkVisibility()`);
			const shown = (group: string) => tab.run<string[]>(`[...document.querySelectorAll('[data-group=${group}]')].filter((e) => e.checkVisibility()).map((e) => e.textContent.replace(/\\s+/g, ' ').trim())`);
			expect(await shown('basic')).toEqual([]);
			expect(await shown('get')).toEqual([expect.stringContaining(bookWords('en').words.unknownWay)]);
			// What is fetched when the quick view is widened is the same.
			expect(await tab.run(`fetch('/en/book/whole/${id}').then((r) => r.text()).then((t) => new DOMParser().parseFromString(t, 'text/html').querySelectorAll('[data-group=basic]').length)`)).toBe(0);
			// The long forms at the end still say it.
			expect(await tab.run(`document.querySelector('#part-all').textContent`)).toContain('99');
		}
		// The figure has the greater part of the height beside the text, and no part reaches over the edge.
		await tab.open(`${site.origin}/en/book/emotes/${TOGETHER}`);
		await tab.until(`document.querySelector('[data-whole-of="${TOGETHER}"]')?.checkVisibility()`);
		expect(await tab.run<number>(`document.querySelector('[data-part=stage]').getBoundingClientRect().height / innerHeight`)).toBeGreaterThan(0.45);
		expect(await tab.run(`document.documentElement.scrollWidth <= innerWidth`)).toBe(true);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});
	it('has nothing to play for a title', { timeout: PATIENCE }, async () => {
		const tab = await open(TITLE);
		await tab.until(`document.querySelector('[data-look-of="${TITLE}"]')`);
		expect(await tab.run(`document.querySelector('[data-model]')`)).toBeNull();
	});
});
