/**
 * The fitting room of the book in a browser, with invented clothes on an invented figure and a real mouse.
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
import { noFirst, withDetails } from '../fixtures/details.ts';
import { look, rgb } from '../fixtures/drawn.ts';
import { becomes, press } from '../fixtures/hand.ts';
import { fixture, withPackage } from '../fixtures/package.ts';
import { claim } from '../fixtures/systems.ts';

const PATIENCE = 60_000;
const { words: w } = bookWords('en');
const WIDE = { width: 1536, height: 730 };
const PHONE = { width: 390, height: 760 };
const NO_WEBGL = `(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return kind.startsWith('webgl') ? null : real.call(this, kind, ...more); }; })()`;
/** The overall covers what the shirt covers, and the legs. The scarf has no model. The shoes take only the red dye. */
const [SHIRT, OVERALL, SHOES, SCARF, RED, BLUE] = ['9031', '9032', '9033', '9034', '9035', '9036'] as const;
const BOOK: BookSource = {
	items: [
		{ id: SHIRT, kind: 'fashion', in: [['tops', 'shirts']] },
		{ id: OVERALL, kind: 'fashion', in: [['dresses', 'dresses']] },
		{ id: SHOES, kind: 'fashion', in: [['shoes', 'sneakers']] },
		{ id: SCARF, kind: 'fashion', in: [['gliders']] },
		{ id: RED, kind: 'dyes', in: [['clothes']] },
		{ id: BLUE, kind: 'dyes', in: [['clothes']] }
	],
	faces: { tops: SHIRT },
	tiles: {}
};
const NAMES = { [SHIRT]: 'Shirt', [OVERALL]: 'Overall', [SHOES]: 'Shoes', [SCARF]: 'Scarf', [RED]: 'Red dye', [BLUE]: 'Blue dye' };
const block = (joint: number, least: Block['least'], most: Block['most']): Block => ({ least, most, material: 0, colour: 0, joint });
const BODY: Record<string, Block[]> = {
	legs: [block(0, [-0.2, 0.12, -0.08], [0.2, 0.95, 0.08])],
	feet: [block(0, [-0.2, 0, -0.08], [0.2, 0.12, 0.2])],
	torso: [block(1, [-0.22, 0.95, -0.12], [0.22, 1.5, 0.12])],
	head: [block(2, [-0.13, 1.56, -0.13], [0.13, 1.86, 0.13])]
};

describe.runIf(process.env.TEST_BROWSER)('the fitting room', () => {
	let root: string;
	let site: { origin: string; server: Server };
	let browser: Browser;
	beforeAll(async () => {
		root = await mkdtemp(join(tmpdir(), 'space-fit-'));
		await mkdir(join(root, 'book'));
		await writeFile(join(root, 'book/book.json'), JSON.stringify(BOOK));
		const lines: object[] = [];
		const keep = async (about: { type: string; id: string }, bytes: Uint8Array, media: string, more: object) => {
			const file = createHash('sha256').update(bytes).digest('hex');
			await mkdir(join(root, 'made/files', file.slice(0, 2)), { recursive: true });
			await writeFile(join(root, 'made/files', file.slice(0, 2), `${file}.${media === 'image/png' ? 'png' : 'glb'}`), bytes);
			lines.push({ about, file, media, bytes: bytes.length, ...more });
			return file;
		};
		const joints = (turn: number) => pose([0.9, 0.35, 0.35].map((up) => ({ up, turn })));
		const skeleton = await keep({ type: 'avatar', id: 'rest' }, joints(0), 'model/gltf-binary', { use: 'pose' });
		for (const [id, turn] of [['stand', 3], ['walk', 14]] as const) await keep({ type: 'avatar', id }, joints(turn), 'model/gltf-binary', { use: 'pose' });
		lines.push({ about: { type: 'avatar', id: 'skin-1' }, use: 'skin', rgb: [0.6, 0.35, 0.2] });
		const wear = async (about: { type: string; id: string }, blocks: Block[], covers: string[], more: object) => {
			const { bytes, ...measures } = model(blocks, [strip([[200, 190, 180]])], 1);
			await keep(about, bytes, 'model/gltf-binary', { use: 'model', ...measures, dye: [], skeleton, covers, differs: [], ...more });
		};
		for (const [id, blocks] of Object.entries(BODY)) await wear({ type: 'avatar', id }, blocks, [id], { skin: 0 });
		const dye = [{ place: 'item', material: 0 }];
		await wear({ type: 'item', id: SHIRT }, BODY.torso!, ['torso'], { dye });
		await wear({ type: 'item', id: OVERALL }, [...BODY.torso!, ...BODY.legs!], ['torso', 'legs'], { dye });
		await wear({ type: 'item', id: SHOES }, BODY.feet!, ['feet'], { dye });
		await keep({ type: 'item', id: RED }, strip([[200, 40, 40]]), 'image/png', { use: 'dye', width: 1, height: 1 });
		await keep({ type: 'item', id: BLUE }, strip([[40, 70, 200]]), 'image/png', { use: 'dye', width: 1, height: 1 });
		await writeFile(join(root, 'made/assets.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n'));
		const f = fixture();
		withDetails(f);
		const [pebble] = f.datasets.items as Record<string, unknown>[];
		const takes = (...ids: string[]) => {
			const accepts = ids.map((id) => ({ item_id: Number(id), reference_state: 'resolved', choice: null, tag_refs: [] }));
			return [{ config_items: 1, settings: claim('confirmed_source', { accepts, accent_accepts: null, parts: null, palette: null }, [], 'resolved'), default_dye: noFirst() }];
		};
		const dyes: Record<string, unknown> = { [SHIRT]: takes(RED, BLUE), [OVERALL]: takes(RED, BLUE), [SHOES]: takes(RED) };
		for (const [id, name] of Object.entries(NAMES)) {
			(f.datasets.items as unknown[]).push({ ...pebble, id: Number(id), config_names: [`int_${id}`], ...(dyes[id] ? { dye: dyes[id] } : {}) });
			for (const locale of ['en', 'ja']) (f.datasets[`localization/${locale}`] as unknown[]).push({ dataset: 'items', id: Number(id), field: 'name', key: `IntKey_9${id}`, text: name });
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

	const visit = async (path: string, size = WIDE, script?: string) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: false });
		if (script) await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: script });
		await tab.open(site.origin + path);
		await tab.until(`document.querySelector('[data-part=list] [data-id]')`);
		return tab;
	};
	const pin = (id: string) => `[data-part=list] [data-id="${id}"] .pin`;
	const PLACE = `document.querySelector('[data-part=fitting]')`;
	/** What the figure has on, with its dyes. */
	const figure = `(${PLACE}.dataset.look ?? '').split('~')[0]`;
	const worn = `[...document.querySelectorAll('.worn [data-id]')].map((e) => e.dataset.id).join()`;
	const isDrawn = (tab: Tab) => tab.until(`'shown' in ${PLACE}.querySelector('canvas').dataset`);

	it('puts on, changes what is on the same part of the body, takes off and takes a step back', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/fashion');
		expect(await tab.run(`getComputedStyle(document.querySelector('.pin')).display`)).toBe('none');
		await press(tab, '.top [data-make]');
		await isDrawn(tab);
		await press(tab, pin(SHIRT));
		await becomes(tab, figure, `${SHIRT}.0`);
		await press(tab, pin(SHOES));
		await press(tab, pin(OVERALL));
		await becomes(tab, figure, `${SHOES}.0_${OVERALL}.0`);
		await becomes(tab, `document.querySelector('.status').textContent`, `${w.tookOff}Shirt`);
		expect(await tab.run(`document.querySelector(${JSON.stringify(pin(OVERALL))}).textContent + document.querySelector(${JSON.stringify(pin(SHIRT))}).textContent`)).toBe('−+');
		await press(tab, '[data-part=undo]');
		await becomes(tab, figure, `${SHIRT}.0_${SHOES}.0`);
		await press(tab, pin(SHOES));
		await becomes(tab, figure, `${SHIRT}.0`);
		// What cannot be drawn is worn all the same.
		await press(tab, pin(SCARF));
		await becomes(tab, worn, `${SHIRT},${SCARF}`);
		await press(tab, '[data-choices=pose]');
		await press(tab, '.figure-choices button:nth-of-type(2)');
		await tab.until(`${PLACE}.dataset.look.includes('walk') || ${PLACE}.dataset.look.includes('stand')`);
		await press(tab, '[data-choices=skin]');
		await press(tab, '.figure-choices .tone');
		await tab.until(`${PLACE}.dataset.look.includes('skin-1')`);
		await press(tab, '[data-part=dark]');
		await tab.until(`${PLACE}.querySelector('canvas').hasAttribute('data-dark')`);
		// The sky behind is dark then, and no longer the paper.
		expect(await tab.run(`getComputedStyle(${PLACE}.querySelector('canvas')).backgroundColor`)).toBe('rgb(0, 17, 45)');
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('dyes one piece or all that take the dye, shown on the figure at once', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/fashion?fit');
		await isDrawn(tab);
		for (const id of [SHIRT, SHOES]) await press(tab, pin(id));
		await becomes(tab, figure, `${SHIRT}.0_${SHOES}.0`);
		await press(tab, `.worn [data-id="${SHIRT}"]`);
		await press(tab, '[data-part=dye]');
		await tab.until(`document.querySelector('.dye-cards [data-dye="${BLUE}"] canvas[data-drawn]')`);
		await press(tab, `.dye-cards [data-dye="${BLUE}"] .open`);
		await becomes(tab, figure, `${SHIRT}.0:item.${BLUE}_${SHOES}.0`);
		// The shoes do not take it.
		await press(tab, '.everywhere');
		await becomes(tab, figure, `${SHIRT}.0:item.${BLUE}_${SHOES}.0`);
		await press(tab, `.dye-cards [data-dye="${RED}"] .open`);
		await press(tab, '.everywhere');
		await becomes(tab, figure, `${SHIRT}.0:item.${RED}_${SHOES}.0:item.${RED}`);
		await press(tab, '.back-to');
		await tab.until(`!document.querySelector('.dye-sheet') && document.querySelector(${JSON.stringify(pin(SHIRT))}).checkVisibility()`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('keeps several outfits, says what is missing, and asks before one is deleted', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/fashion?fit');
		await isDrawn(tab);
		await press(tab, pin(SHIRT));
		await becomes(tab, `document.querySelector('.needs summary').textContent`, w.missingN.replace('{n}', '1'));
		await press(tab, `[data-part=list] [data-id="${SHIRT}"] .mark`);
		await tab.until(`document.querySelector('.worn i').textContent === ${JSON.stringify(w.has)}`);
		await press(tab, '.outfits .more');
		await tab.until(`document.querySelectorAll('.outfits button').length === 3`);
		await becomes(tab, worn, '');
		await press(tab, pin(SHOES));
		await becomes(tab, figure, `${SHOES}.0`);
		await tab.until(`document.querySelector('.saved').textContent === ${JSON.stringify(w.saved)}`);
		await tab.open(`${site.origin}/en/book/fashion`);
		await isDrawn(tab);
		await becomes(tab, figure, `${SHOES}.0`);
		await press(tab, '.outfits button:nth-of-type(1)');
		await becomes(tab, figure, `${SHIRT}.0`);
		await press(tab, `.foot [title=${JSON.stringify(w.removeOutfit)}]`);
		await press(tab, '.sure .small:last-child');
		await tab.until(`!document.querySelector('.sure') && document.querySelectorAll('.outfits button').length === 3`);
		await press(tab, `.foot [title=${JSON.stringify(w.removeOutfit)}]`);
		await press(tab, '.sure .small');
		await tab.until(`document.querySelectorAll('.outfits button').length === 2`);
		await becomes(tab, figure, `${SHOES}.0`);
		await tab.close();
	});

	it('wears what is pressed, with nothing opening beside the figure, and comes back to it from the details of a piece', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/fashion?fit');
		await isDrawn(tab);
		const open = (id: string) => `[data-part=list] [data-id="${id}"] .open`;
		const beside = `!document.querySelector('[data-part=look]').hidden`;
		await press(tab, open(OVERALL));
		await becomes(tab, figure, `${OVERALL}.0`);
		await press(tab, open(SHOES));
		await becomes(tab, figure, `${OVERALL}.0_${SHOES}.0`);
		await press(tab, open(SHOES));
		await becomes(tab, figure, `${OVERALL}.0`);
		expect(await tab.run(beside)).toBe(false);
		await press(tab, `.worn [data-id="${OVERALL}"]`);
		await press(tab, `.chosen-one [title=${JSON.stringify(w.widen)}]`);
		await tab.until(`${beside} && document.querySelector('.book').classList.contains('broad')`);
		await press(tab, '[data-part=close]');
		await tab.until(`!(${beside})`);
		await isDrawn(tab);
		await becomes(tab, figure, `${OVERALL}.0`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('shows the figure as high as its place, whole, from every side', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/fashion?fit');
		await isDrawn(tab);
		const canvas = `${PLACE}.querySelector('canvas')`;
		for (const turns of [0, 6]) {
			if (turns > 0) await tab.run(`(delete ${canvas}.dataset.still, Array.from({ length: ${turns} }, () => ${PLACE}.querySelector('[data-step=right]').click()))`);
			const picture = await look(tab, canvas);
			const { width, height } = picture;
			// Down the middle, where nothing lies over it. The paper is at the top.
			const paper = rgb(picture, width >> 1, 0);
			const rows = Array.from({ length: height }, (_, y) => y).filter((y) => rgb(picture, width >> 1, y).some((c, i) => Math.abs(c - paper[i]!) > 40));
			expect((rows.at(-1)! - rows[0]!) / height).toBeGreaterThan(0.75);
			expect(rows[0]).toBeGreaterThan(0);
			expect(rows.at(-1)).toBeLessThan(height - 1);
		}
		await tab.close();
	});

	it('opens an outfit that was sent, also by the old address, and makes it one\'s own only when asked', { timeout: PATIENCE }, async () => {
		const tab = await visit(`/en/items/studio?for=outfit#look=${SHIRT}.0:item.${BLUE}~20,4,1~stand`);
		expect(await tab.run('location.pathname')).toBe('/en/book/fashion');
		await isDrawn(tab);
		await becomes(tab, figure, `${SHIRT}.0:item.${BLUE}`);
		expect(await tab.run(`document.querySelector('.outfits [aria-pressed=true]').textContent`)).toBe(w.shared);
		await press(tab, '.foot .wide');
		await tab.until(`!location.hash && document.querySelector('.foot input')`);
		// The page says when it is kept: before that, leaving the page may lose it.
		await tab.until(`document.querySelector('.saved').textContent === ${JSON.stringify(w.saved)}`);
		await tab.open(`${site.origin}/en/book/fashion`);
		await isDrawn(tab);
		await becomes(tab, figure, `${SHIRT}.0:item.${BLUE}`);
		await tab.close();
	});

	it('shows pictures where nothing can be drawn', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/fashion?fit', WIDE, NO_WEBGL);
		await press(tab, pin(SHIRT));
		await becomes(tab, worn, SHIRT);
		await tab.until(`document.querySelector('[data-part=flat]').checkVisibility() && document.querySelector('[data-part=flat]').children.length === 1`);
		await tab.close();
	});

	it('is folded to one line on a phone, and nothing is wider than it', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/fashion?fit', PHONE);
		await isDrawn(tab);
		await press(tab, '.fold');
		await press(tab, pin(SHIRT));
		await tab.until(`document.querySelector('.tab')`);
		await press(tab, '.fold');
		await isDrawn(tab);
		await becomes(tab, figure, `${SHIRT}.0`);
		expect(await tab.run('document.documentElement.scrollWidth <= innerWidth')).toBe(true);
		expect(await tab.run(`[...document.querySelectorAll('.fit button')].filter((e) => e.checkVisibility()).filter((e) => { const r = e.getBoundingClientRect(); return r.width < 36 || r.height < 36; }).map((e) => e.outerHTML)`)).toEqual([]);
		await tab.close();
	});
});
