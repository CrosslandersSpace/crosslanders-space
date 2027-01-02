/**
 * The book of items in a browser, with invented things and a real mouse.
 * Runs only with TEST_BROWSER, because it builds the site and needs Chrome or Edge.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bookWords } from '../../src/lib/book/words.ts';
import { BOOK_KINDS, type BookSource } from '../../src/lib/contracts/book.ts';
import { model, strip } from '../../src/lib/models/make.ts';
import { buildSite } from '../../tools/test-site/build.ts';
import { serve } from '../../tools/test-site/serve.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { noFirst, withDetails } from '../fixtures/details.ts';
import { becomes, openDyes, press } from '../fixtures/hand.ts';
import { fixture, withPackage } from '../fixtures/package.ts';
import { claim } from '../fixtures/systems.ts';

const PATIENCE = 60_000;
const { words: w } = bookWords('en');
const WIDE = { width: 1536, height: 730 };
const PHONE = { width: 390, height: 760 };
/** The pebble is used on both places, the lamp only at home, and the vases are one thing in two colours. */
const BOOK: BookSource = {
	items: [
		{ id: '11', kind: 'decor', in: [['seats']], where: ['home', 'waystation'] },
		{ id: '12', kind: 'decor', in: [['lights'], ['small', 'kitchen']], where: ['home'], does: ['light'], limit: 'winter' },
		{ id: '9021', kind: 'decor', in: [['small', 'figures']], where: ['home'], of: '9021' },
		{ id: '9022', kind: 'decor', in: [['small', 'figures']], where: ['home'], of: '9021' },
		{ id: '9023', kind: 'fashion', in: [['hats', 'caps']] },
		{ id: '9024', kind: 'dyes', in: [['things']] },
		{ id: '9025', kind: 'dyes', in: [['things']] },
		{ id: '9026', kind: 'finds' },
		{ id: '9027', kind: 'gifts', in: [['friends']] },
		{ id: '9028', kind: 'materials', in: [['raw']], line: '9028' },
		{ id: '9029', kind: 'materials', in: [['raw']], line: '9028' },
		{ id: '9030', kind: 'materials', in: [['raw']] },
		{ id: '9031', kind: 'currencies' },
		{ id: '9032', kind: 'emotes', in: [['titles']] },
		{ id: '9033', kind: 'music', in: [['songs']] },
		{ id: '9034', kind: 'quests', in: [['others']] },
		{ id: '9035', kind: 'tools' },
		{ id: '9037', kind: 'tools', line: '9037' },
		{ id: '9036', kind: 'supplies', in: [['boosts', 'axe']] }
	],
	upgrades: [{ tool: '9035', grades: [{ use: 0 }, { use: 40 }], lines: [['9037']] }],
	makings: { 9035: 'never', 9030: 'each' },
	samples: { things: ['11', '9021'] },
	/** A fish in seven grades in two sets, and a gift that the library takes as it is. */
	library: { shelves: ['63', '66'], grades: { 61: [0, 1, 2], 64: [3, 4, 5, 6], 67: [null] } },
	faces: { seats: '11' },
	tiles: { decor: [{ file: 'one.webp', high: 50, left: 10, low: 0 }] }
};

describe.runIf(process.env.TEST_BROWSER)('the book of items', () => {
	let root: string;
	let site: { origin: string; server: Server };
	let browser: Browser;
	beforeAll(async () => {
		root = await mkdtemp(join(tmpdir(), 'space-book-'));
		await mkdir(join(root, 'book'));
		await writeFile(join(root, 'book/book.json'), JSON.stringify(BOOK));
		await writeFile(join(root, 'book/one.webp'), Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64'));
		// The pebble is a block that takes two dyes.
		const lines: object[] = [];
		const keep = async (id: string, bytes: Uint8Array, media: string, more: object) => {
			const file = createHash('sha256').update(bytes).digest('hex');
			await mkdir(join(root, 'made/files', file.slice(0, 2)), { recursive: true });
			await writeFile(join(root, 'made/files', file.slice(0, 2), `${file}.${media === 'image/png' ? 'png' : 'glb'}`), bytes);
			lines.push({ about: { type: 'item', id }, file, media, bytes: bytes.length, ...more });
		};
		const { bytes, triangles, box } = model([{ least: [-0.5, 0, -0.3], most: [0.5, 0.6, 0.3], material: 0, colour: 0 }], [strip([[120, 120, 120]])], 1);
		await keep('11', bytes, 'model/gltf-binary', { use: 'model', triangles, box, dye: [{ place: 'item', material: 0 }], skeleton: null, differs: [] });
		await keep('9024', strip([[200, 40, 40]]), 'image/png', { use: 'dye', width: 1, height: 1 });
		await keep('9025', strip([[40, 70, 200]]), 'image/png', { use: 'dye', width: 1, height: 1 });
		await writeFile(join(root, 'made/assets.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n'));
		const f = fixture();
		withDetails(f);
		const [pebble] = f.datasets.items as Record<string, unknown>[];
		for (const [id, name] of [[9021, 'Vase (Red)'], [9022, 'Vase (Blue)'], [9023, 'Hat'], [9024, 'Red dye'], [9025, 'Blue dye'], [9026, 'Carp'], [9027, 'Basket'], [9028, 'Ore'], [9029, 'Fine ore'], [9030, 'Clay'], [9031, 'Coupon'], [9032, 'Bard'], [9033, 'Tune'], [9034, 'Lost key'], [9035, 'Camera'], [9036, 'Made-up tonic'], [9037, 'Better camera']] as const) {
			(f.datasets.items as unknown[]).push({ ...pebble, id, config_names: [`int_${id}`] });
			for (const locale of ['en', 'ja']) (f.datasets[`localization/${locale}`] as unknown[]).push({ dataset: 'items', id, field: 'name', key: `IntKey_9${id}`, text: name });
		}
		// A word of the game on the lamp and on the carp.
		for (const one of f.datasets.items as Record<string, unknown>[]) if (one.id === 12 || one.id === 9026) one.shown_terms = ['int_tag'];
		const [set, group, category] = f.datasets.collections as [Record<string, unknown>, Record<string, unknown>, Record<string, unknown>];
		const collection = (id: number) => ({ collection_id: id, reference_state: 'resolved' });
		const items = (id: number, count: number) => Array.from({ length: count }, () => ({ item: `int_${id}`, item_id: id, reference_state: 'resolved' }));
		f.datasets.collections = [
			{ ...set, items: items(9026, 3) },
			{ ...set, id: 64, name: 'int_collection_64', items: items(9026, 4) },
			{ ...set, id: 67, name: 'int_collection_67', items: items(9027, 1), categories: [{ collection_id: 66 }], groups: [{ collection_id: 65 }] },
			{ ...group, members: [collection(61), collection(64)] },
			{ ...group, id: 65, name: 'int_collection_65', members: [collection(67)], categories: [{ collection_id: 66 }] },
			category,
			{ ...category, id: 66, name: 'int_collection_66', members: [collection(65)] }
		];
		const accepts = ['9024', '9025'].map((id) => ({ item_id: Number(id), reference_state: 'resolved', choice: null, tag_refs: [] }));
		(pebble as { dye: unknown }).dye = [{ config_items: 1, settings: claim('confirmed_source', { accepts, accent_accepts: null, parts: null, palette: null }, [], 'resolved'), default_dye: noFirst() }];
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

	const visit = async (path: string, size = WIDE) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: false });
		await tab.open(site.origin + path);
		await tab.until(`document.querySelector('[data-test-mark], .test-mark')`);
		return tab;
	};
	const card = (id: string) => `[data-part=list] [data-id="${id}"]`;
	const shown = (tab: Tab) => tab.run<string[]>(`[...new Set([...document.querySelectorAll('[data-part=list] [data-id]')].map((e) => e.dataset.id))].sort()`);
	const count = (tab: Tab, words: string) => tab.until(`document.querySelector('[data-part=count]').textContent === ${JSON.stringify(words)}`);

	it('opens with thirteen kinds, instead of the old list, and says how much one has', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/items');
		expect(await tab.run('location.pathname')).toBe('/en/book');
		expect(await tab.run(`[...document.querySelectorAll('main a')].map((a) => a.getAttribute('href').split('/').at(-1))`)).toEqual([...BOOK_KINDS]);
		await tab.until(`document.querySelector('[data-count=decor]').textContent === '0 / 4'`);
		expect(await tab.run(`document.querySelector('[data-count=tools]')`)).toBeNull();
		await press(tab, 'main a.decor');
		await tab.until(`location.pathname === '/en/book/decor' && document.querySelector(${JSON.stringify(card('11'))})`);
		await press(tab, `${card('11')} .mark`);
		await count(tab, '1 / 4');
		await press(tab, '.back');
		await tab.until(`document.querySelector('[data-count=decor]')?.textContent === '1 / 4'`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('finds a thing by its name among all kinds', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book');
		await press(tab, 'input[type=search]');
		await tab.send('Input.insertText', { text: 'hat' });
		await tab.key('Enter');
		await tab.until(`location.pathname === '/en/book/all' && document.querySelector(${JSON.stringify(card('9023'))})`);
		expect(await shown(tab)).toEqual(['9023']);
		await tab.close();
	});

	it('shows a thing in both of its sections, narrows by the switches, and keeps the choice in the address', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor');
		await tab.until(`document.querySelectorAll(${JSON.stringify(card('12'))}).length === 2`);
		// Two colours are one card, and count as two.
		expect(await shown(tab)).toEqual(['11', '12', '9021']);
		await count(tab, '0 / 4');
		await press(tab, '.bar [data-filter=place] [data-value=waystation]');
		expect(await shown(tab)).toEqual(['11']);
		await press(tab, '.views [data-value=ways]');
		await tab.until(`document.querySelector('.ways')`);
		expect(await tab.run('location.search')).toBe('?view=ways&place=waystation');
		await tab.open(`${site.origin}/en/book/decor?view=ways&place=waystation`);
		await tab.until(`document.querySelector('.ways')`);
		expect(await shown(tab)).toEqual(['11']);
		await press(tab, '[data-part=filter]');
		await press(tab, 'dialog [data-filter=does] [data-value=light]');
		await tab.until(`document.querySelector('[data-part=badge]').textContent === '1'`);
		await press(tab, 'dialog .go');
		await press(tab, '.none button');
		await tab.until(`document.querySelectorAll('[data-part=list] [data-id]').length > 2`);
		await tab.close();
	});

	it('shows the words of the game with a thing, and each leads to all that have it', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor');
		await tab.until(`document.querySelector(${JSON.stringify(`${card('12')} .limit`)})?.title === ${JSON.stringify(w.limits.winter)}`);
		await press(tab, `${card('12')} .open`);
		await tab.until(`document.querySelectorAll('.tags button').length === 2`);
		expect(await tab.run(`[...document.querySelectorAll('.tags button')].map((b) => b.textContent)`)).toEqual([w.limits.winter, 'Common']);
		await press(tab, '.tags [data-tag^="tag:"]');
		await tab.until(`location.search.startsWith('?tag=')`);
		// The pebble has the word because somebody likes it for that; the vases do not have it.
		expect(await shown(tab)).toEqual(['11', '12']);
		await press(tab, '[data-part=filter]');
		await press(tab, 'dialog [data-filter=tag] [data-value=""]');
		await press(tab, 'dialog [data-filter=limit] [data-value=none]');
		await tab.until(`location.search === '?limit=none'`);
		await press(tab, 'dialog .go');
		expect(await shown(tab)).toEqual(['11', '9021']);
		await tab.close();
		// In the library the word is looked for in all shelves.
		const finds = await visit('/en/book/finds', PHONE);
		await press(finds, '[data-part=filter]');
		await press(finds, 'dialog [data-filter=tag] button:last-child');
		await finds.until(`location.search.startsWith('?tag=')`);
		await press(finds, 'dialog .go');
		await finds.until(`document.querySelectorAll('[data-part=list] section').length > 1 && !document.querySelector('[data-part=index] [aria-current]')`);
		// One thing of the library has it.
		expect(await finds.run(`[...new Set([...document.querySelectorAll('[data-part=list] .places [data-id]')].map((place) => place.dataset.id))]`)).toEqual(['9026']);
		await finds.close();
	});

	it('shows one thing beside the list, with its other colours, and closes it', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor');
		await press(tab, `${card('9021')} .open`);
		await tab.until(`document.querySelector('[data-part=facts] h2')?.textContent === 'Vase (Red)'`);
		await tab.until(`document.querySelector('[data-part=stage] [data-look-of="9021"]')`);
		await press(tab, '.swatches [data-id="9022"]');
		await tab.until(`document.querySelector('[data-part=facts] h2')?.textContent === 'Vase (Blue)'`);
		await press(tab, '.buttons .wide');
		await count(tab, '1 / 4');
		await tab.key('Escape');
		await tab.until(`document.querySelector('[data-part=look]').hidden`);
		await tab.close();
	});

	it('changes to the details of the thing, which have an address, and goes from one thing to the next', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor');
		const path = 'location.pathname';
		const wide = (id: string) => `document.querySelector('.broad [data-part=all]:not([hidden]) [data-whole-of="${id}"]') && ${path} === '/en/book/decor/${id}'`;
		await press(tab, `${card('11')} .open`);
		await tab.until(`document.querySelector('[data-part=stage] [data-look-of="11"]')`);
		expect(await tab.run(`[${path}, document.querySelector('[data-part=all]').hidden]`)).toEqual(['/en/book/decor', true]);
		await press(tab, '[data-part=widen]');
		await tab.until(wide('11'));
		expect(await tab.run(`[document.querySelector('[data-part=widen]').textContent.trim(), document.title.startsWith(document.querySelector('[data-part=facts] h2').textContent)]`)).toEqual([w.narrow, true]);
		// It is a view of its own: nothing of the list or of the short facts is seen, and each kind of information has its place.
		expect(await tab.run(`[...document.querySelectorAll('[data-whole-of="11"] [data-group]')].map((p) => p.dataset.group)`)).toEqual(['basic', 'get', 'use', 'leave', 'near']);
		expect(await tab.run(`(() => { const r = document.querySelector('main').getBoundingClientRect(); return !!document.elementFromPoint(r.left + 40, r.top + r.height / 2)?.closest('[data-part=look]'); })()`)).toBe(true);
		expect(await tab.run(`['[data-part=facts] dl', '.bar', '.top [data-part=filter]', '.top .make'].filter((s) => document.querySelector(s)?.offsetHeight > 0)`)).toEqual([]);
		// The next thing of the list is one press away.
		await press(tab, '[data-part=after]');
		await tab.until(wide('12'));
		await tab.key('ArrowLeft');
		await tab.until(wide('11'));
		await press(tab, '[data-part=after]');
		await tab.until(wide('12'));
		// Changed back it is the quick view again, with the address of the list.
		await press(tab, '[data-part=widen]');
		await tab.until(`${path} === '/en/book/decor' && !document.querySelector('.broad') && !document.querySelector('[data-part=look]').hidden`);
		await press(tab, '[data-part=widen]');
		await tab.until(wide('12'));
		await tab.run('history.back()');
		await tab.until(`${path} === '/en/book/decor' && document.querySelector('[data-part=look]').hidden`);
		await tab.run('history.forward()');
		await tab.until(wide('12'));
		await tab.key('Escape');
		await tab.until(`${path} === '/en/book/decor' && document.querySelector('[data-part=look]').hidden`);
		// What is searched for stands in the list.
		await tab.open(`${site.origin}/en/book/decor/12`);
		await tab.until(wide('12'));
		await tab.run(`(() => { const s = document.querySelector('[data-part=search]'); s.value = 'vase'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
		await tab.until(`!document.querySelector('.broad') && document.querySelector('[data-part=look]').hidden && document.querySelector('main [data-id]')`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('shows how a tool gets better in place of what it is made of', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/tools/9037');
		const line = `document.querySelector('[data-whole-of="9037"] [data-better]')`;
		await tab.until(line);
		const said = await tab.run(`${line}.textContent.replace(/\\s+/g, ' ')`);
		for (const words of [w.better, w.gradeNames[0]!, w.byUse.replace('{n}', '40'), w.thenLines.replace('{grade}', w.gradeNames[1]!).replace('{n}', '1')]) expect(said).toContain(words);
		// The step that the page is about is marked.
		expect(await tab.run(`[...${line}.querySelectorAll('[aria-current]')].length`)).toBe(1);
		await tab.open(`${site.origin}/en/book/materials/9030`);
		await tab.until(`document.querySelector('[data-whole-of="9030"]')?.textContent.includes(${JSON.stringify(w.eachMade)})`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it.each([WIDE, PHONE])('opens the page of a thing at once, and its cross leads to the list, at $width', { timeout: PATIENCE }, async (size) => {
		const tab = await visit('/en/book/decor/11', size);
		await tab.until(`document.querySelector('.broad [data-whole-of="11"]') && document.querySelector('[data-part=stage] [data-look-of="11"]')`);
		await tab.until(`document.querySelector('[data-part=facts] .buttons')`);
		expect(await tab.run(`[document.querySelector('link[rel=canonical]').getAttribute('href'), document.documentElement.scrollWidth <= innerWidth]`)).toEqual(['/en/book/decor/11', true]);
		await press(tab, '[data-part=close]');
		await tab.until(`location.pathname === '/en/book/decor' && document.querySelector('[data-part=look]').hidden`);
		await tab.until(`document.querySelector(${JSON.stringify(card('12'))})`);
		// The address of before, and that under another kind, lead there too.
		for (const other of ['/en/items/11', '/en/book/dyes/11']) {
			await tab.open(site.origin + other);
			await tab.until(`location.pathname === '/en/book/decor/11' && document.querySelector('[data-whole-of="11"]')`);
		}
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('shows the whole frame of the chosen card', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor');
		await press(tab, `${card('11')} .open`);
		await tab.until(`document.querySelector('main .chosen')`);
		// What a section clips begins further out than the frame of its first card.
		expect(await tab.run<number>(`(() => { const c = document.querySelector('main .chosen'); return c.getBoundingClientRect().left - c.closest('main > section, main > * > section').getBoundingClientRect().left - parseFloat(getComputedStyle(c).outlineWidth); })()`)).toBeGreaterThanOrEqual(0);
		await tab.close();
	});

	it('has the frame on the tile of what is shown, among those that stand side by side too', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/materials');
		const framed = () => tab.run<string[]>(`[...document.querySelectorAll('main .chosen')].map((e) => e.dataset.id)`);
		const name = (words: string) => tab.until(`document.querySelector('[data-part=facts] h2')?.textContent === '${words}'`);
		await press(tab, `${card('9029')} .open`);
		await name('Fine ore');
		expect(await framed()).toEqual(['9029']);
		await press(tab, '.swatches [data-id="9028"]');
		await name('Ore');
		expect(await framed()).toEqual(['9028']);
		await press(tab, '.swatches [data-id="9029"]');
		await name('Fine ore');
		expect(await framed()).toEqual(['9029']);
		await press(tab, `${card('9030')} .open`);
		await name('Clay');
		expect(await framed()).toEqual(['9030']);
		expect(tab.complaints).toEqual([]);
		await tab.close();
		// Things in two colours have one tile, which keeps the frame.
		const decor = await visit('/en/book/decor');
		await press(decor, `${card('9021')} .open`);
		await press(decor, '.swatches [data-id="9022"]');
		await decor.until(`document.querySelector('.swatches [data-id="9022"]')?.getAttribute('aria-current') === 'true'`);
		expect(await decor.run(`[...document.querySelectorAll('main .chosen')].map((e) => e.dataset.id)`)).toEqual(['9021']);
		await decor.close();
	});

	it.each([['a wide screen', WIDE], ['a phone', PHONE]] as const)('has room for each part of the quick view on %s: nothing lies over another, and the name stands still', { timeout: PATIENCE }, async (_, size) => {
		const tab = await visit('/en/book/decor', size);
		/** What touches what, and what is cut off at a side. */
		const crowded = () => tab.run<string[]>(`(() => {
			const side = document.querySelector('[data-part=look]');
			const all = [...side.querySelectorAll('.doors button, canvas, [data-part=size], [data-part=views] button, .bar a, .rest summary, [data-part=facts] h2')].filter((e) => e.checkVisibility()).map((e) => [e.dataset.part || e.className || e.tagName, e.getBoundingClientRect()]);
			const whole = side.getBoundingClientRect();
			return all.flatMap(([name, a], i) => [
				...(a.left < whole.left || a.right > whole.right || a.width === 0 ? [name + ' is cut off'] : []),
				...all.slice(i + 1).filter(([, b]) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1).map(([other]) => name + ' and ' + other)
			]);
		})()`);
		const height = () => tab.run<number>(`Math.round(document.querySelector('[data-part=facts] h2').getBoundingClientRect().top)`);
		await press(tab, `${card('11')} .open`);
		// Without a graphics card it waits to be asked for.
		const [asks, there] = ['[data-part=look] [data-part=open]:not(:disabled)', `document.querySelector('[data-part=look] canvas[data-shown]')`];
		await tab.until(`document.querySelector('${asks}')?.checkVisibility() || ${there}`);
		if (!(await tab.run(`Boolean(${there})`))) await press(tab, asks);
		await tab.until(there);
		const first = await height();
		expect(await crowded()).toEqual([]);
		await tab.run(`void (document.querySelector('[data-part=look] [data-part=cells]').hidden = false)`);
		for (const part of ['cells', 'same', 'dark']) {
			if (!(await tab.run(`document.querySelector('[data-part=look] [data-part=${part}]').checkVisibility()`))) continue;
			await press(tab, `[data-part=look] [data-part=${part}]`);
			expect(await crowded(), part).toEqual([]);
		}
		// All that moves the view stands in one row.
		await press(tab, '[data-part=look] .rest summary');
		expect(await tab.run(`new Set([...document.querySelectorAll('[data-part=look] .steps button')].map((b) => Math.round(b.getBoundingClientRect().top))).size`)).toBe(1);
		expect(await height()).toBe(first);
		// The band above is not equally high for every kind, so these are compared by their share of the height.
		const SHARE = `((name, stage, side) => (name.top - stage.top) / (side.bottom - stage.top))(...['[data-part=facts] h2', '[data-part=stage]', '[data-part=look]'].map((q) => document.querySelector(q).getBoundingClientRect()))`;
		const share = await tab.run<number>(SHARE);
		expect(tab.complaints).toEqual([]);
		await tab.close();
		// A thing without a model and with little to say has its name there too; only beside gestures, of which there is more to see, all names stand lower.
		const nameOf = async (kind: string, id: string) => {
			const other = await visit(`/en/book/${kind}`, size);
			await press(other, `${card(id)} .open`);
			const at = await other.run<number>(SHARE);
			await other.close();
			return at;
		};
		expect(await nameOf('materials', '9028')).toBeCloseTo(share, 2);
		expect(await nameOf('emotes', '9032')).toBeGreaterThan(share + 0.1);
	});

	it('has a list for every kind, with its things and without a mark on what is used up', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book');
		for (const [kind, ids, marks] of [['tools', ['9035', '9037'], 0], ['materials', ['9028', '9029', '9030'], 0], ['currencies', ['9031'], 0], ['supplies', ['9036'], 0], ['dyes', ['9024', '9025'], 2], ['emotes', ['9032'], 1], ['music', ['9033'], 1], ['gifts', ['9027'], 1], ['quests', ['9034'], 0]] as const) {
			await tab.open(`${site.origin}/en/book/${kind}`);
			await tab.until(`document.querySelector('[data-part=list] [data-id]')`);
			expect(await shown(tab), kind).toEqual([...ids]);
			expect(await tab.run(`document.querySelectorAll('[data-part=list] .mark').length`), kind).toBe(marks);
		}
		// Grades stand side by side, and what has none by itself.
		await tab.open(`${site.origin}/en/book/materials`);
		await tab.until(`document.querySelector('.family')`);
		expect(await tab.run(`[...document.querySelectorAll('.family')].map((f) => [...f.querySelectorAll('[data-id]')].map((e) => e.dataset.id))`)).toEqual([['9028', '9029']]);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('shows a dye on a thing, and gives the same thing the next colour', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/dyes');
		await press(tab, '.bar [data-value=blue]');
		await tab.until(`document.querySelectorAll('[data-part=list] [data-id]').length === 1`);
		expect(await shown(tab)).toEqual(['9025']);
		await press(tab, '.bar [data-filter=hue] [data-value=""]');
		await press(tab, `${card('9024')} .open`);
		const dye = `document.querySelector('[data-part=stage] [data-look-of="11"] [data-part=places] select')?.value`;
		await tab.until(`${dye} === '9024'`);
		await press(tab, `${card('9025')} .open`);
		await tab.until(`${dye} === '9025'`);
		expect(await tab.run(`document.querySelector('[data-part=facts] h2').textContent`)).toBe('Blue dye');
		await press(tab, '.swatches [aria-label="Shown on: Vase (Red)"]');
		await tab.until(`document.querySelector('[data-part=stage] [data-look-of="9021"]')`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('says of a set in the library how many are still to go', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/finds?own=no');
		await tab.until(`document.querySelector('.set header small')?.textContent === '3 to go'`);
		await tab.close();
	});

	it('makes several mood boards beside every way of showing the list', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor');
		await tab.until(`document.querySelector(${JSON.stringify(card('11'))})`);
		expect(await tab.run(`getComputedStyle(document.querySelector('.pin')).display`)).toBe('none');
		const at = (n: number) => `document.querySelectorAll('.board')[${n}]`;
		const pins = (n: number) => tab.run<number>(`${at(n)}.querySelectorAll('.cork li').length`);
		await press(tab, '.top [data-make]');
		await press(tab, '.question button:nth-of-type(2)');
		// Only what can stand there is offered.
		await tab.until(`document.querySelector('.board') && document.querySelectorAll('[data-part=list] [data-id]').length === 1`);
		await press(tab, `${card('11')} .pin`);
		await tab.until(`${at(0)}.querySelectorAll('.cork li').length === 1`);
		await press(tab, '.cork .step:last-child');
		await tab.until(`${at(0)}.querySelector('.steps b').textContent === '2'`);
		await press(tab, '.new');
		await press(tab, '.question button:nth-of-type(1)');
		await tab.until(`document.querySelectorAll('.board').length === 2`);
		for (const view of ['ways', 'sets']) await press(tab, `.views [data-value=${view}]`);
		await press(tab, `${card('12')} .pin`);
		await tab.until(`${at(1)}.querySelectorAll('.cork li').length === 1`);
		expect(await pins(0)).toBe(1);
		// It is on the other board, and says so.
		expect(await tab.run(`document.querySelector(${JSON.stringify(`${card('11')} .other`)}).hidden`)).toBe(false);
		// Each press is one more, and the list says how many there are. On the board they are taken off.
		await press(tab, `${card('12')} .pin`);
		await tab.until(`${at(1)}.querySelector('.steps b').textContent === '2' && document.querySelector(${JSON.stringify(`${card('12')} .pins`)}).textContent === '2'`);
		for (let i = 0; i < 2; i++) await press(tab, '.board:nth-of-type(2) .cork .step:first-child');
		await tab.until(`!${at(1)}.querySelector('.cork li')`);
		await press(tab, '.fold');
		await tab.until(`document.querySelectorAll('.tab').length === 3 && !document.querySelector('.board')`);
		// It is as the reader left it, and off when the reader is done.
		await tab.open(`${site.origin}/en/book/decor`);
		await tab.until(`document.querySelectorAll('.tab').length === 3`);
		await press(tab, '.top [data-make]');
		await tab.until(`document.querySelector('[data-part=boards]').hidden && getComputedStyle(document.querySelector('.pin')).display === 'none'`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	const drawn = (dye: string) => `document.querySelector('.dye-cards [data-dye="${dye}"] canvas[data-drawn]')`;
	// Without a graphics card the drawing takes nearly all of the time, so each half has the limit for itself.
	describe.each([['a wide window', WIDE], ['a phone', PHONE]])('the thing itself in every colour, in %s', (_, size) => {
		let tab: Tab;
		it('is dyed at a press, and goes back to the list', { timeout: PATIENCE }, async () => {
			tab = await visit('/en/book/decor', size);
			await press(tab, `${card('11')} .open`);
			await openDyes(tab);
			for (const dye of ['', '9024', '9025']) await tab.until(drawn(dye));
			// Each is drawn in its own colour: the middle of the block.
			const middle = (dye: string) => tab.run<number[]>(`((c) => [...c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data])(${drawn(dye)})`);
			const [red, blue] = [await middle('9024'), await middle('9025')];
			expect(red[0]).toBeGreaterThan(2 * red[2]!);
			expect(blue[2]).toBeGreaterThan(2 * blue[0]!);
			await press(tab, '.dye-cards [data-dye="9025"] .open');
			await tab.until(`document.querySelector('.dye-now').textContent === 'Blue dye' && document.querySelector('[data-place="item"]').value === '9025'`);
			await press(tab, '.dye-cards [data-dye="9024"] .mark');
			await tab.until(`document.querySelector('.dye-cards [data-dye="9024"] .mark').ariaPressed === 'true'`);
			await press(tab, '.hues > button:last-of-type');
			await becomes(tab, `[...document.querySelectorAll('.dye-cards li')].filter((e) => e.checkVisibility()).map((e) => e.dataset.dye).join()`, '9024');
			await press(tab, '.hues > button:first-of-type');
			await press(tab, '.dye-sheet .views button:last-child');
			await tab.until(`!document.querySelector('.dye-cards canvas').checkVisibility() && document.querySelector('.dye-cards .dot').checkVisibility()`);
			expect(await tab.run('document.documentElement.scrollWidth <= innerWidth')).toBe(true);
			await press(tab, '.back-to');
			await tab.until(`!document.querySelector('.dye-sheet') && document.querySelector('[data-part=facts] h2').checkVisibility()`);
		});
		it('closes with Escape: first the colours, then the thing', { timeout: PATIENCE }, async () => {
			await press(tab, '[data-dye-open]');
			await tab.until(`document.querySelector('.dye-sheet')`);
			await tab.key('Escape');
			await tab.until(`!document.querySelector('.dye-sheet')`);
			expect(await tab.run(`document.querySelector('[data-part=look]').hidden`)).toBe(false);
			await tab.key('Escape');
			await tab.until(`document.querySelector('[data-part=look]').hidden`);
			expect(await tab.run('location.pathname')).toBe('/en/book/decor');
			expect(tab.complaints).toEqual([]);
			await tab.close();		});
	});


	describe('the same thing on a board in several colours', () => {
		let tab: Tab;
			const board = `[...document.querySelectorAll('.cork li')].map((e) => e.querySelector('.thing').title + ' ' + e.querySelector('.steps b').textContent).join('; ')`;
		it('is there with each by itself', { timeout: PATIENCE }, async () => {
			tab = await visit('/en/book/decor');
			await press(tab, '.top [data-make]');
			await press(tab, '.question button:nth-of-type(4)');
			await tab.until(`document.querySelector('.board')`);
			await press(tab, `${card('11')} .pin`);
			await press(tab, `${card('11')} .open`);
			await openDyes(tab);
			await tab.until(drawn('9025'));
			for (const dye of ['9024', '9024', '9025']) await press(tab, `.dye-cards [data-dye="${dye}"] .pin`);
			await becomes(tab, board, 'Pebble 1; Pebble · Red dye 2; Pebble · Blue dye 1');
			await tab.until(`document.querySelectorAll('.cork .thing img[src^="data:"]').length === 2`);
			await press(tab, '[data-part=close]');
			expect(await tab.run(`document.querySelector(${JSON.stringify(`${card('11')} .pins`)}).textContent`)).toBe('4');
		});
		it('changes one of them there, and keeps the pictures', { timeout: PATIENCE }, async () => {
			// Opened from the board, it is in the colour of the pin, and another one is chosen for all of that pin.
			await press(tab, '.cork li:nth-child(2) .thing');
			await tab.until(`document.querySelector('.for-board') && document.querySelector('.dye-now').textContent === 'Red dye'`);
			await press(tab, '.dye-cards [data-dye="9025"] .open');
			await becomes(tab, board, 'Pebble 1; Pebble · Blue dye 3');
			await press(tab, '[data-part=close]');
			await press(tab, '.needs summary');
			await press(tab, '.used');
			await tab.until(`document.querySelector('.used').textContent === 'Blue dye' && document.querySelector('.used').ariaPressed === 'true'`);
			// The pictures are kept with it.
			await tab.open(`${site.origin}/en/book/decor`);
			await tab.until(`${board} === 'Pebble 1; Pebble · Blue dye 3' && document.querySelector('.cork .thing img[src^="data:"]')`);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		});
	});


	it('loses no press while a board is kept and drawn anew', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor');
		await press(tab, '.top [data-make]');
		await press(tab, '.question button:nth-of-type(4)');
		await tab.until(`document.querySelector('.board')`);
		await press(tab, `${card('11')} .pin`);
		const n = `document.querySelector('.cork .steps b')?.textContent ?? ''`;
		await becomes(tab, n, '1');
		const more = `document.querySelector('.cork .step:last-child')`;
		const { x, y } = await tab.run<{ x: number; y: number }>(`(({ left, top, width, height }) => ({ x: left + width / 2, y: top + height / 2 }))(${more}.getBoundingClientRect())`);
		const mouse = (type: string) => tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
		// One is held down while another one is kept.
		await mouse('mousePressed');
		await tab.run(`${more}.click()`);
		await tab.run('new Promise((done) => setTimeout(done, 500))');
		await mouse('mouseReleased');
		await becomes(tab, n, '3');
		// Pressed again before the first is kept.
		await tab.run(`((less) => { less.click(); less.click(); })(document.querySelector('.cork .step:first-child'))`);
		await becomes(tab, n, '1');
		await tab.close();
	});

	it('asks before a board is deleted', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor');
		await press(tab, '.top [data-make]');
		await press(tab, '.question button:nth-of-type(4)');
		await press(tab, '.foot > .small');
		expect(await tab.run(`document.querySelector('.sure').textContent`)).toContain(w.sure);
		await press(tab, '.sure .small:last-child');
		await tab.until(`document.querySelector('.board') && !document.querySelector('.sure')`);
		await press(tab, '.foot > .small');
		await press(tab, '.sure .small');
		await tab.until(`!document.querySelector('.board')`);
		await tab.close();
	});

	it('has the finds as the library has them: one place for each grade, a whole set at once, and only what is lacking', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/finds');
		const place = (grade: number) => `[data-part=list] [data-id="9026"][data-grade="${grade}"]`;
		await tab.until(`document.querySelectorAll('[data-set] [data-grade]').length === 7`);
		await count(tab, '0 / 8');
		expect(await tab.run(`[...document.querySelectorAll('[data-part=index] button')].map((b) => b.dataset.key)`)).toEqual(['63', '66']);
		await press(tab, `${place(6)} .mark`);
		await count(tab, '1 / 8');
		// Only the button itself tells what it noted: what was there before stays.
		await press(tab, '[data-set="64"] .whole');
		await count(tab, '4 / 8');
		await press(tab, '[data-set="64"] .whole');
		await count(tab, '1 / 8');
		await press(tab, '[data-set="61"] .whole');
		await count(tab, '4 / 8');
		await press(tab, '.bar [data-filter=own] [data-value=no]');
		await tab.until(`!document.querySelector('[data-set="61"]')`);
		expect(await tab.run(`[...document.querySelectorAll('[data-set] [data-grade]')].map((e) => e.dataset.grade)`)).toEqual(['3', '4', '5']);
		// The details have every grade.
		await press(tab, `${place(4)} .open`);
		await tab.until(`document.querySelectorAll('.grades button').length === 7`);
		expect(await tab.run(`document.querySelectorAll('.grades [aria-pressed=true]').length`)).toBe(4);
		await press(tab, '.grades li:nth-child(5) button');
		await count(tab, '5 / 8');
		// A gift is the same thing in the list of the gifts.
		await tab.open(`${site.origin}/en/book/finds?shelf=66`);
		await press(tab, `${card('9027')} .mark`);
		await count(tab, '6 / 8');
		await tab.open(`${site.origin}/en/book`);
		await tab.until(`document.querySelector('[data-count=finds]').textContent === '6 / 8'`);
		await tab.open(`${site.origin}/en/book/gifts`);
		await tab.until(`document.querySelector('.mark')?.getAttribute('aria-pressed') === 'true'`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('shows the finds on a phone, no wider than it, and finds them by name', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/finds', PHONE);
		await tab.until(`document.querySelectorAll('[data-set] [data-grade]').length === 7`);
		expect(await tab.run('document.documentElement.scrollWidth <= innerWidth')).toBe(true);
		// What is chosen is in sight, also as the last of a long row.
		await tab.open(`${site.origin}/en/book/finds?shelf=66`);
		await tab.until(`document.querySelector('[data-set="67"]')`);
		expect(await tab.run(`(() => { const { left, right } = document.querySelector('[data-part=index] [aria-current]').getBoundingClientRect(); return left >= 0 && right <= innerWidth; })()`)).toBe(true);
		await press(tab, 'input[type=search]');
		await tab.send('Input.insertText', { text: 'basket' });
		await tab.until(`!document.querySelector('[data-grade]') && document.querySelector('[data-set="67"]')`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('has everything behind one button on a phone, and nothing is wider than it', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/book/decor', PHONE);
		await tab.until(`document.querySelector(${JSON.stringify(card('11'))})`);
		expect(await tab.run(`[...document.querySelectorAll('.top [data-filter], .top [data-make]')].some((e) => e.checkVisibility())`)).toBe(false);
		await press(tab, '[data-part=filter]');
		await press(tab, 'dialog [data-filter=own] [data-value=no]');
		await press(tab, 'dialog [data-filter=view] [data-value=ways]');
		await press(tab, 'dialog .go');
		await tab.until(`document.querySelector('.ways') && !document.querySelector('dialog[open]')`);
		for (const path of ['/en/book/decor', '/de/book', '/en/book/fashion']) {
			await tab.open(site.origin + path);
			await tab.until(`document.querySelector('[data-test-mark]')`);
			expect(await tab.run('document.documentElement.scrollWidth <= innerWidth'), path).toBe(true);
		}
		await tab.close();
	});
});
