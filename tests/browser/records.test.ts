/**
 * The reader's own records in a real browser, on the site as it is built with the sample data (`npm run build`).
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { NameIndex } from '../../src/lib/contracts/names.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const r = MESSAGES.en.records;
const t = r.overview;
/** Other work on the same computer can make a browser slow. */
const PATIENCE = 120_000;
const TIME = '2030-01-07T10:00:00.000Z';

describe.skipIf(!process.env.TEST_BROWSER)('the records of a reader in a browser (needs a build and TEST_BROWSER)', () => {
	let browser: Browser;
	let site: Awaited<ReturnType<typeof openPreview>>;
	let origin: string;
	let folder: string;
	const tabs: Tab[] = [];

	beforeAll(async () => {
		folder = await mkdtemp(join(tmpdir(), 'space-records-'));
		site = await openPreview();
		origin = site.origin;
		browser = await openBrowser();
	}, 120_000);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
		if (folder) await rm(folder, { recursive: true, force: true });
	}, 60_000);

	const newTab = async (options?: { script?: boolean; apart?: boolean }) => {
		const tab = await browser.tab(options);
		tabs.push(tab);
		return tab;
	};
	/** Nothing of a reader is in any request: every address is one of a page as the server links it, and nothing is sent along. */
	const holdsNothing = (tab: Tab) => {
		for (const { url, method, body } of tab.sent.filter((s) => !s.url.startsWith('data:') && !s.url.startsWith('blob:'))) {
			expect([method, body]).toEqual(['GET', undefined]);
			expect(url.startsWith(origin) ? url.slice(origin.length) : url).toMatch(
				/^\/(en|ja|de)(\/(items(\/\d+|\/collection)?|guide\/crafting\/\d+|names|found|models\/\d+))?$|^\/assets\/[\w./-]+$|^\/(en|ja|de)\/found\?(q=[\w%]+|category=rarity%3Asample-grade)$|^\/(en|ja|de)\/items(\/\d+)?\?(q=[\w%]+(&(category|method|kind|use|side|dye|order)=)*|category=rarity%3Asample-grade|from=[\w%.=-]+)$|^\/_app\/immutable\/[\w./-]+$|^\/favicon\.ico$/
			);
		}
	};
	afterEach(async () => {
		for (const tab of tabs.splice(0)) {
			holdsNothing(tab);
			// Also: the policy of the page forbids nothing that the script needs.
			expect(tab.complaints).toEqual([]);
			await tab.run(`new Promise((done) => { const r = indexedDB.open('crosslanders-space-records'); r.onsuccess = () => { const t = r.result.transaction('records', 'readwrite'); t.objectStore('records').clear(); t.oncomplete = () => { r.result.close(); done(); }; }; r.onerror = done; })`).catch(() => {});
			await tab.close();
		}
	}, PATIENCE);
	const kept = (tab: Tab) =>
		tab.run<Record<string, unknown>[]>(`new Promise((done) => { const r = indexedDB.open('crosslanders-space-records'); r.onsuccess = () => { const q = r.result.transaction('records').objectStore('records').getAll(); q.onsuccess = () => { r.result.close(); done(q.result); }; }; })`);
	const notes = async (tab: Tab) => (await kept(tab)).map(({ changed, ...rest }) => (expect(changed).toMatch(/Z$/), rest));
	const says = (tab: Tab, words: string, part = 'status') => tab.until(`[...document.querySelectorAll('[data-part="${part}"]')].some((e) => e.textContent.includes(${JSON.stringify(words)}))`);
	const ready = (tab: Tab) => tab.until(`document.querySelector('[data-records] [data-when="on"]:not([hidden])')`);
	const at = async (tab: Tab, path: string) => {
		await tab.open(origin + path);
		await ready(tab);
		await tab.run(`document.querySelectorAll('details:is([data-records="panel"], [data-records="list"], [data-records="backup"])').forEach((d) => (d.open = true))`);
	};
	const click = (tab: Tab, selector: string) => tab.run(`document.querySelector(${JSON.stringify(selector)}).click()`);
	const focused = (tab: Tab) => tab.run<string>(`document.activeElement.id || document.activeElement.dataset.part || document.activeElement.tagName`);
	const choose = async (tab: Tab, text: string) => {
		const path = join(folder, `file-${Math.random()}.json`);
		await writeFile(path, text);
		const { root } = (await tab.send('DOM.getDocument')) as { root: { nodeId: number } };
		const { nodeId } = await tab.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#record-file' });
		await tab.send('DOM.setFileInputFiles', { nodeId, files: [path] });
	};
	const backup = (...records: Record<string, unknown>[]) =>
		JSON.stringify({ format: 'crosslanders-space-records', version: 1, written: TIME, records: records.map((x) => ({ changed: TIME, ...x })) });
	/** No sideways scrolling, targets of 44 px, names for all fields, each ID once. */
	const layout = (tab: Tab) =>
		tab.run<string[]>(`(() => {
			const bad = [];
			if (document.documentElement.scrollWidth > innerWidth) bad.push('wide ' + document.documentElement.scrollWidth);
			const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
			if (new Set(ids).size < ids.length) bad.push('an ID twice');
			for (const e of document.querySelectorAll('.records :is(button, select, summary, .choice, input[type=file]), .own .choice'))
				if (e.checkVisibility() && e.getBoundingClientRect().height < 43.5) bad.push('small ' + e.outerHTML.slice(0, 90));
			for (const e of document.querySelectorAll('.records input, .records select, .own input')) if (!e.labels.length && !e.ariaLabel) bad.push('no name ' + e.outerHTML);
			return bad;
		})()`);

	it('are noted on the page of an item, with the keyboard alone, and are there after a reload', async () => {
		const tab = await newTab();
		await tab.open(`${origin}/en/items/1`);
		await ready(tab);
		await tab.run(`document.querySelector('[data-records] summary').focus()`);
		await tab.key('Enter');
		await tab.key('Tab');
		expect(await focused(tab)).toBe('record-obtained-none');
		await tab.key('ArrowDown');
		await says(tab, r.saved);
		expect(await focused(tab)).toBe('record-obtained-yes');
		await tab.key('Tab');
		await tab.key('ArrowDown');
		await tab.key('ArrowDown');
		await tab.until(`document.querySelector('#record-owned-no').checked`);
		await says(tab, `${r.yes.obtained} · ${r.no.owned}`, 'summary');
		expect(await notes(tab)).toEqual([{ type: 'item', id: '1', obtained: true, owned: false }]);
		expect(await layout(tab)).toEqual([]);
		await at(tab, '/ja/items/1');
		await says(tab, `${MESSAGES.ja.records.yes.obtained} · ${MESSAGES.ja.records.no.owned}`, 'summary');
		// Back to nothing noted is not the same as no.
		await click(tab, '#record-owned-none');
		await tab.until(`!document.querySelector('[data-part="summary"]').textContent.includes('${MESSAGES.ja.records.no.owned}')`);
		expect(await notes(tab)).toEqual([{ type: 'item', id: '1', obtained: true }]);
	}, PATIENCE);

	it('of a recipe are its own, whatever its number', async () => {
		const tab = await newTab();
		await at(tab, '/en/guide/crafting/7');
		await click(tab, '#record-learned-yes');
		await says(tab, r.saved);
		expect(await notes(tab)).toEqual([{ type: 'recipe', id: '7', learned: true }]);
		await at(tab, '/en/items/1');
		await says(tab, r.nothing, 'summary');
	}, PATIENCE);

	it('are changed in another tab at once', async () => {
		const [one, two] = [await newTab(), await newTab()];
		await at(one, '/en/items/1');
		await at(two, '/en/items/1');
		await click(one, '#record-owned-yes');
		await two.until(`document.querySelector('#record-owned-yes').checked`);
		await click(two, '#record-favorite');
		await one.until(`document.querySelector('#record-favorite').checked`);
		expect(await notes(one)).toEqual([{ type: 'item', id: '1', owned: true, favorite: true }]);
	}, PATIENCE);

	it('that cannot be saved are not shown as saved', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/1');
		await click(tab, '#record-owned-yes');
		await says(tab, r.saved);
		await tab.run(`{ IDBObjectStore.prototype.put = () => { throw new DOMException('no', 'QuotaExceededError'); }; }`);
		await click(tab, '#record-owned-no');
		await says(tab, r.problem.full);
		expect(await tab.run(`document.querySelector('#record-owned-yes').checked`)).toBe(true);
		expect(await notes(tab)).toEqual([{ type: 'item', id: '1', owned: true }]);
	}, PATIENCE);

	it('are noted for many items of a list at once, and taken back', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/2');
		await click(tab, '#record-owned-no');
		await says(tab, r.saved);
		await tab.open(`${origin}/en/items`);
		await ready(tab);
		const boxes = `[...document.querySelectorAll('.own .choice')].filter((e) => e.checkVisibility()).length`;
		expect(await tab.run(boxes)).toBe(0);
		await click(tab, '[data-records="list"] summary');
		const items = await tab.run<number>(`document.querySelectorAll('[data-record]').length`);
		await tab.until(`${boxes} === ${items}`);
		expect(items).toBeGreaterThan(1);
		expect(await layout(tab)).toEqual([]);
		await click(tab, '[data-part="form"] [type="submit"]');
		await says(tab, r.many.nothingSelected);
		await click(tab, '[data-part="all"]');
		await says(tab, r.many.count(items), 'count');
		await click(tab, '[data-part="form"] [type="submit"]');
		await says(tab, r.many.nothingChosen);
		expect(await focused(tab)).toBe('record-what');
		await tab.run(`document.querySelector('#record-what').value = 'owned:yes'`);
		await click(tab, '[data-part="form"] [type="submit"]');
		await says(tab, `${r.many.done(items)} ${r.many.replaced(1)}`);
		expect((await notes(tab)).filter((n) => n.owned === true)).toHaveLength(items);
		await click(tab, '[data-part="undo"]');
		await says(tab, r.many.undone);
		expect(await notes(tab)).toEqual([{ type: 'item', id: '2', owned: false }]);
	}, PATIENCE);

	it('that another tab has changed since are left when a step for many is taken back', async () => {
		const [one, two] = [await newTab(), await newTab()];
		await at(one, '/en/items');
		await click(one, '[data-part="all"]');
		await one.run(`document.querySelector('#record-what').value = 'owned:yes'`);
		await click(one, '[data-part="form"] [type="submit"]');
		const items = await one.run<number>(`document.querySelectorAll('[data-record]').length`);
		await says(one, r.many.done(items));
		await at(two, '/en/items/1');
		await click(two, '#record-owned-no');
		await says(two, r.saved);
		await click(one, '[data-part="undo"]');
		await says(one, `${r.many.undone} ${r.left(1)}`);
		expect(await notes(one)).toEqual([{ type: 'item', id: '1', owned: false }]);
	}, PATIENCE);

	it('are listed, narrowed and counted among everything, without a guess about what is not noted', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/collection');
		// The names are asked for by opening the list, although nothing is noted.
		expect(tab.sent.some((s) => s.url.endsWith('/en/names'))).toBe(false);
		await click(tab, '[data-part="all"] summary');
		await says(tab, t.found(0), 'found');
		expect(tab.sent.filter((s) => s.url.endsWith('/en/names'))).toHaveLength(1);
		await choose(tab, backup(
			{ type: 'item', id: '1', owned: true, favorite: true },
			{ type: 'item', id: '2', owned: false, favorite: true },
			{ type: 'item', id: '999999', obtained: true, favorite: true },
			{ type: 'recipe', id: '7', learned: true }
		));
		await says(tab, r.backup.gone(1), 'facts');
		await click(tab, '[data-part="apply"]');
		await says(tab, t.found(4), 'found');
		const list = () => tab.run<string[]>(`[...document.querySelectorAll('[data-part="rows"] > li')].map((e) => (e.querySelector('a')?.pathname ?? '') + '|' + e.firstElementChild.textContent)`);
		expect((await list()).sort()).toEqual(['/en/guide/crafting/7|Recipe: ', '/en/items/1|Sample Reed', '/en/items/2|', `|${r.goneThing('999999')}`].map((x) => expect.stringContaining(x)).sort());
		const all = (await (await fetch(`${origin}/en/names`)).json()) as NameIndex;
		const total = all.names.item.length;
		const shares = () => tab.run<string>(`document.querySelector('[data-part="shares"]').textContent`);
		// The one that is gone is not counted: nobody can say what it is a share of.
		expect(await shares()).toMatch(new RegExp(`Obtained: 0 of ${total} \\(0%\\)\\. Not obtained: 0, nothing noted: ${total}`));
		expect(await shares()).toMatch(new RegExp(`Owned now: 1 of ${total} \\([\\d.]+%\\)\\. Not owned: 1, nothing noted: ${total - 2}`));
		expect(await layout(tab)).toEqual([]);
		const pick = (id: string, value: string) => tab.run(`{ const e = document.querySelector('#${id}'); e.value = '${value}'; e.dispatchEvent(new Event('change', { bubbles: true })); }`);
		await click(tab, '#own-favorite');
		for (const [state, name] of [['owned:yes', 'Sample Reed'], ['owned:none', r.goneThing('999999')], ['gone', r.goneThing('999999')]] as const) {
			await pick('own-state', state);
			await says(tab, t.found(1), 'found');
			expect((await list())[0]).toContain(name);
		}
		await pick('own-state', 'owned:no');
		expect((await list())[0]).toContain('/en/items/2|');
		await click(tab, '#own-favorite');
		await pick('own-state', '');
		await pick('own-type', 'recipe');
		await says(tab, t.found(1), 'found');
		expect(await shares()).not.toContain('Owned');
		await pick('own-type', '');
		const place = all.names.item.find(([id]) => id === '2')![1][0]!;
		await pick('own-category', String(place));
		expect(await list()).toEqual(['/en/items/2|Sample Lantern']);
		expect(await shares()).toContain('Owned now: 0 of 1 (0%). Not owned: 1, nothing noted: 0');
		// Deleting the note of something that has no page any more, and taking that back.
		await pick('own-category', '');
		await pick('own-state', 'gone');
		await click(tab, '[data-part="rows"] button');
		await says(tab, t.forgotten);
		expect(await focused(tab)).toBe('undo');
		expect(await notes(tab)).toHaveLength(3);
		await click(tab, '[data-records="overview"] [data-part="undo"]');
		await says(tab, r.many.undone);
		expect(await notes(tab)).toContainEqual({ type: 'item', id: '999999', obtained: true, favorite: true });
	}, PATIENCE);

	it('are listed without the name that is not for readers, and with the language of one in another', async () => {
		const tab = await newTab();
		// As if the release had withheld one name and lacked the other in Japanese.
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `{
			const load = window.fetch;
			window.fetch = async (...a) => {
				const index = await (await load(...a)).json();
				index.names.item = [['1', [], 'Reed in English', 'en']];
				index.withheld.item = ['2'];
				return new Response(JSON.stringify(index));
			};
		}` });
		await at(tab, '/ja/items/collection');
		await choose(tab, backup({ type: 'item', id: '1', owned: true }, { type: 'item', id: '2', owned: true }));
		await says(tab, MESSAGES.ja.records.backup.added(2), 'facts');
		expect(await tab.run(`document.querySelector('[data-part="facts"]').textContent`)).not.toContain(MESSAGES.ja.records.backup.gone(1));
		await click(tab, '[data-part="apply"]');
		await says(tab, MESSAGES.ja.records.backup.done);
		await click(tab, '[data-part="all"] summary');
		await says(tab, MESSAGES.ja.records.overview.found(2), 'found');
		const j = MESSAGES.ja.records;
		const rows = await tab.run<string[]>(`[...document.querySelectorAll('[data-part="rows"] > li')].map((li) => { li.querySelector('.own').remove(); return li.textContent; })`);
		expect(rows).toEqual([`Reed in English\u00a0[${j.shownIn}\u00a0English]`, j.withheldThing('2')]);
		expect(await tab.run(`[...document.querySelectorAll('[data-part="rows"] a')].map((a) => a.pathname).join()`)).toBe('/ja/items/1');
		// One of the one that counts, not of two.
		expect(await tab.run(`document.querySelector('[data-part="shares"]').textContent`)).toContain(j.share(j.axes.owned, 1, 1, '100%'));
		expect(await tab.run(`document.querySelector('[data-records="overview"]').textContent`)).toContain(j.overview.shareNote);
		await tab.run(`{ const e = document.querySelector('#own-state'); e.value = 'gone'; e.dispatchEvent(new Event('change', { bubbles: true })); }`);
		await says(tab, j.overview.found(0), 'found');
	}, PATIENCE);

	it('are listed by number, with no share and no guess, if the names cannot be loaded', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/1');
		await click(tab, '#record-owned-yes');
		await says(tab, r.saved);
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.fetch = async () => new Response('', { status: 503 })` });
		await at(tab, '/en/items/collection');
		await click(tab, '[data-part="all"] summary');
		await says(tab, t.noNames, 'names');
		expect(await tab.run(`document.querySelector('[data-part="rows"] a').textContent`)).toBe(r.number('1'));
		expect(await tab.run(`document.querySelector('[data-part="shares"]').textContent`)).toBe('Owned now: 1. Not owned: 0, nothing noted: 0');
		expect(await tab.run(`document.querySelector('#own-category').disabled`)).toBe(true);
	}, PATIENCE);

	it('keep the names that are shown when the site refuses another call, and a page asks for them once', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/1');
		await click(tab, '#record-owned-yes');
		await says(tab, r.saved);
		await at(tab, '/en/items/collection');
		await click(tab, '[data-part="all"] summary');
		await says(tab, t.found(1), 'found');
		const first = `document.querySelector('[data-part="all"] [data-part="rows"] a').textContent`;
		const name = await tab.run<string>(first);
		expect(name).not.toBe(r.number('1'));
		await tab.run(`{ window.refused = 0; window.fetch = async () => (window.refused++, new Response('{"message":"too many requests"}', { status: 429, headers: { 'retry-after': '10' } })); }`);
		await click(tab, '[data-part="all"] summary');
		await click(tab, '[data-part="all"] summary');
		await click(tab, '[data-records="open"] summary');
		await tab.until(`document.querySelector('[data-records="open"] [data-part="lists"]').checkVisibility()`);
		await choose(tab, backup({ type: 'item', id: '1', owned: false }));
		await tab.until(`document.activeElement.dataset.part === 'title'`);
		expect(await tab.run(first)).toBe(name);
		expect(tab.sent.filter((s) => s.url.endsWith('/names'))).toHaveLength(1);
		expect(await tab.run('window.refused')).toBe(0);
	}, PATIENCE);

	it('are noted in the collections of the game, apart from what the game says', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/collection');
		const share = `document.querySelector('[data-share]')`;
		expect(await tab.run(`${share}.hidden`)).toBe(true);
		const box = `document.querySelector('[data-record="item:1"] input')`;
		await tab.until(`${box}.checkVisibility()`);
		expect(await layout(tab)).toEqual([]);
		await tab.run(`${box}.click()`);
		await tab.run(`document.querySelector('#record-what').value = 'obtained:yes'`);
		await click(tab, '[data-records="list"] [type="submit"]');
		await says(tab, r.many.done(1));
		expect(await tab.run(`${share}.querySelector('.raw').textContent`)).toBe('Obtained: 1 of 2 (50%). Not obtained: 0, nothing noted: 1');
		await says(tab, r.kept(1), 'kept');
	}, PATIENCE);

	it('are stamped on the pictures of a set with one press, and lead to the same marks in the list of all items', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/2');
		// The disc of a mark belongs to the marks alone, not to the pictures of the tabs.
		expect(await tab.run(`[...document.querySelectorAll('[data-tab] .sign')].map((e) => getComputedStyle(e).backgroundColor).every((c) => c === 'rgba(0, 0, 0, 0)')`)).toBe(true);
		expect(await tab.run(`document.querySelectorAll('[data-tab] .sign').length`)).toBeGreaterThan(1);
		await click(tab, '#record-owned-yes');
		await click(tab, '#record-obtained-no');
		await says(tab, r.no.obtained, 'summary');
		await at(tab, '/en/items/collection');
		const stamp = (id: string) => `document.querySelector('[data-record="item:${id}"]').parentElement.querySelector('[data-stamp]')`;
		const marks = (id: string) => tab.run<string[]>(`[...document.querySelectorAll('[data-record="item:${id}"] .sign')].map((e) => e.dataset.noted + ' ' + e.textContent)`);
		const share = () => tab.run<string>(`document.querySelector('[data-share]').innerText.replace(/\\s+/g, ' ')`);
		expect(await tab.run(`${stamp('1')}.ariaLabel`)).toBe(r.stamp('Sample Reed'));
		expect(await marks('1')).toEqual([]);
		expect(await marks('2')).toEqual([`no ${r.no.obtained}`, `yes ${r.yes.owned}`]);
		const press = async (at: string) => {
			const { x, y } = await tab.run<{ x: number; y: number }>(`(() => { const e = ${at}; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
			for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
		};
		const pressed = (id: string, is: boolean) => tab.until(`${stamp(id)}.ariaPressed === '${is}'`);
		await press(stamp('1'));
		await pressed('1', true);
		expect(await share()).toContain(r.of(1, 2));
		// What was no is yes now, and what else is noted stays.
		await press(stamp('2'));
		await pressed('2', true);
		expect(await share()).toContain(r.of(2, 2));
		expect(await marks('2')).toEqual([`yes ${r.yes.owned}`]);
		// Pressed again there is nothing noted, which is not a no.
		await press(stamp('1'));
		await pressed('1', false);
		expect(await notes(tab)).toEqual([{ type: 'item', id: '2', owned: true, obtained: true }]);
		// The same with the keyboard.
		await tab.run(`${stamp('1')}.focus()`);
		await tab.key('Enter');
		await pressed('1', true);
		expect(await layout(tab)).toEqual([]);

		expect(await tab.run(`[...document.querySelectorAll('[data-lead]')].filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\\s+/g, ' '))`)).toEqual([`${r.yes.owned} 1`, `${r.yes.obtained} 2`]);
		await press(`document.querySelector('[data-lead="owned:yes"]')`);
		await tab.until(`location.pathname === '/en/items'`);
		await heading(tab, r.yes.owned);
		expect(await tab.run('location.search')).toBe('');
		expect(await shown(tab)).toHaveLength(1);
		expect(await marks('2')).toEqual([`yes ${r.yes.obtained}`, `yes ${r.yes.owned}`]);
		await press(`document.querySelector('[data-part="narrow-off"]')`);
		await says(tab, n.off, 'narrow-status');
		expect((await shown(tab)).length).toBeGreaterThan(1);
	}, PATIENCE);

	/** Many invented items, as many as the game has: 1 and 2 are those of the site. */
	const MANY = 4000;
	const withMany = `{
		const load = window.fetch;
		window.fetch = async (...a) => {
			const index = await (await load(...a)).json();
			index.categories = [{ kind: 'rarity', name: 'Few' }, { kind: 'food', name: 'Most' }];
			index.names.item = Array.from({ length: ${MANY} }, (_, i) => [String(i + 1), [i < 3 ? 0 : 1], 'Thing ' + (i + 1)]);
			index.withheld.item = ['5001', '5002'];
			return new Response(JSON.stringify(index));
		};
	}`;
	const o = r.open;
	const rowsOf = (tab: Tab, root: string, part: string) => tab.run<string[]>(`[...document.querySelectorAll('${root} [data-part="${part}"] [data-part="rows"] > li')].map((e) => e.querySelector('a').pathname + '|' + e.textContent)`);
	const countOf = (tab: Tab, root: string, part: string) => tab.run<string>(`document.querySelector('${root} [data-part="${part}"] [data-part="found"]').textContent`);

	it('I03V-T: what was said no to and what nothing is noted about are two lists, in pages, of thousands of things', async () => {
		const tab = await newTab();
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: withMany });
		await at(tab, '/en/items/collection');
		await choose(tab, backup(
			{ type: 'item', id: '1', owned: false, obtained: true },
			{ type: 'item', id: '2', owned: true },
			{ type: 'item', id: '30', owned: false },
			{ type: 'item', id: '5001', owned: false },
			{ type: 'item', id: '999999', owned: false }
		));
		await says(tab, r.backup.gone(1), 'facts');
		await click(tab, '[data-part="apply"]');
		await says(tab, r.backup.done);
		const root = '[data-records="open"]';
		// With the keyboard alone: open it, choose the question, and turn the pages.
		await tab.run(`document.querySelector('${root} summary').focus()`);
		await tab.key('Enter');
		await tab.until(`document.querySelector('${root} [data-part="none"] li')`);
		expect(await countOf(tab, root, 'no')).toBe(o.count(0));
		await tab.key('Tab');
		expect(await focused(tab)).toBe('open-question');
		await tab.key('ArrowDown');
		await tab.until(`document.querySelector('#open-question').value === 'owned' && document.querySelector('${root} [data-part="no"] li')`);
		expect(await tab.run(`document.querySelector('#open-no').textContent`)).toBe(o.no(r.no.owned));
		expect(await tab.run(`document.querySelector('#open-none').textContent`)).toBe(o.none(r.axes.owned));
		expect(await rowsOf(tab, root, 'no')).toEqual([`/en/items/1|Thing 1${r.yes.obtained}`, '/en/items/30|Thing 30']);
		expect(await countOf(tab, root, 'none')).toBe(`${o.count(MANY - 3)} – ${t.page(1, 80)}`);
		// Never all of them at once.
		expect(await tab.run(`document.querySelectorAll('${root} [data-part="rows"] > li').length`)).toBe(52);
		expect(await tab.run(`document.querySelector('${root} [data-part="left"]').textContent`)).toBe(o.withheld(2) + o.gone(1));
		expect(await layout(tab)).toEqual([]);
		// Every page: nothing twice, nothing left out, and nothing that is in the other list.
		const seen: string[] = [];
		for (let page = 1; ; page++) {
			seen.push(...(await rowsOf(tab, root, 'none')).map((x) => x.split('|')[0]!));
			if (await tab.run(`document.querySelector('${root} [data-part="none"] [data-part="next"]').disabled`)) break;
			await tab.run(`document.querySelector('${root} [data-part="none"] [data-part="next"]').focus()`);
			await tab.key('Enter');
			await tab.until(`document.querySelector('${root} [data-part="none"] [data-part="found"]').textContent.endsWith(${JSON.stringify(t.page(page + 1, 80))})`);
			expect(await focused(tab)).toBe('found');
		}
		const wanted = Array.from({ length: MANY }, (_, i) => i + 1).filter((n) => ![1, 2, 30].includes(n));
		expect(seen).toEqual(wanted.map((n) => `/en/items/${n}`));
		// By category, from the first page again.
		await tab.run(`{ const e = document.querySelector('#open-category'); e.value = '0'; e.dispatchEvent(new Event('change', { bubbles: true })); }`);
		expect(await rowsOf(tab, root, 'no')).toEqual([`/en/items/1|Thing 1${r.yes.obtained}`]);
		expect(await rowsOf(tab, root, 'none')).toEqual(['/en/items/3|Thing 3']);
		expect(tab.sent.filter((s) => s.url.endsWith('/en/names'))).toHaveLength(1);
		// What the page says of it: not known, and not promised.
		const words = await tab.run<string>(`document.querySelector('${root}').innerText`);
		expect(words).toContain(o.noneNote);
		expect(words).toContain(o.note);
		expect(words).not.toMatch(/you lack|missing/i);
	}, PATIENCE);

	it('I03V-T: the pictures of a set of the game tell a no from what nothing is noted about, without asking for anything', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/2');
		await click(tab, '#record-obtained-no');
		await says(tab, r.saved);
		await at(tab, '/en/items/collection');
		const marks = (id: string) => tab.run<string[]>(`[...document.querySelectorAll('[data-record="item:${id}"] .sign')].map((e) => e.textContent)`);
		expect(await marks('2')).toEqual([r.no.obtained]);
		expect(await marks('1')).toEqual([]);
		// Without the mouse the words are there as well.
		expect(await tab.run(`document.querySelector('[data-record="item:2"] .sign').title`)).toBe(r.no.obtained);
		expect(await tab.run(`getComputedStyle(document.querySelector('[data-record="item:2"] .sign')).borderRadius`)).toBe('50%');
		expect(await tab.run(`document.querySelector('[data-share] .raw').textContent`)).toBe('Obtained: 0 of 2 (0%). Not obtained: 1, nothing noted: 1');
		expect(tab.sent.some((s) => s.url.endsWith('/names'))).toBe(false);
	}, PATIENCE);

	it('I03V-T: there is no list of what nothing is noted about if the names cannot be loaded', async () => {
		const tab = await newTab();
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.fetch = async () => new Response('', { status: 503 })` });
		await at(tab, '/en/items/collection');
		await click(tab, '[data-records="open"] summary');
		await says(tab, o.noNames, 'names');
		expect(await tab.run(`document.querySelector('[data-records="open"] [data-part="lists"]').checkVisibility()`)).toBe(false);
	}, PATIENCE);

	it('F04: from the search to the item, noted, saved, and restored in another browser', async () => {
		const tab = await newTab();
		await tab.open(`${origin}/en/items`);
		await tab.run(`{ const f = document.querySelector('#search-text'); f.value = 'reed'; f.form.requestSubmit(); }`);
		await tab.until(`location.search.includes('q=reed') && document.readyState === 'complete'`);
		await tab.run(`document.querySelector('.results a[href*="/items/1"]').click()`);
		await tab.until(`location.pathname === '/en/items/1' && document.querySelector('#record-owned-yes')?.checkVisibility() !== undefined`);
		await ready(tab);
		await tab.run(`document.querySelector('details[data-records]').open = true`);
		await click(tab, '#record-obtained-yes');
		await says(tab, r.saved);
		await click(tab, '#record-owned-no');
		await says(tab, r.no.owned, 'summary');
		await click(tab, '#record-favorite');
		await says(tab, r.yes.favorite, 'summary');
		await tab.run(`document.querySelector('[data-records] .links a').click()`);
		await tab.until(`location.pathname === '/en/items/collection' && document.readyState === 'complete'`);
		await ready(tab);
		// The page says that the records can be lost, and has the backup beside that.
		expect(await tab.run(`document.querySelector('[data-records="overview"]').innerText`)).toContain(r.where);
		expect(await tab.run(`document.querySelector('#backup').checkVisibility()`)).toBe(true);
		await tab.run(`{ const make = URL.createObjectURL; URL.createObjectURL = (blob) => { blob.text().then((t) => (window.made = t)); return make.call(URL, blob); }; HTMLAnchorElement.prototype.click = function () {}; }`);
		await click(tab, '[data-part="save"]');
		await tab.until('window.made');
		const file = await tab.run<string>('window.made');

		const other = await newTab({ apart: true });
		await at(other, '/ja/items/collection');
		expect(await kept(other)).toEqual([]);
		await choose(other, file);
		await other.until(`!document.querySelector('[data-part="preview"]').hidden`);
		await click(other, '[data-part="apply"]');
		await says(other, MESSAGES.ja.records.backup.done);
		expect(await kept(other)).toEqual(await kept(tab));
		await at(other, '/ja/items/1');
		const j = MESSAGES.ja.records;
		await says(other, [j.yes.obtained, j.no.owned, j.yes.favorite].join(' · '), 'summary');
	}, PATIENCE);

	const narrow = '[data-records="narrow"]';
	const n = r.narrow;
	const pick = (tab: Tab, axis: string, answer: string) =>
		tab.run(`{ const e = document.querySelector('#narrow-${axis}'); e.value = '${answer}'; e.dispatchEvent(new Event('change', { bubbles: true })); }`);
	const heading = (tab: Tab, ...answers: string[]) => tab.until(`document.querySelector('#narrow-title').checkVisibility() && document.querySelector('#narrow-title').textContent === ${JSON.stringify(n.results(answers))}`);
	const shown = (tab: Tab) => tab.run<string[]>(`[...document.querySelectorAll('.results > li')].filter((e) => e.checkVisibility()).map((e) => e.querySelector('a').getAttribute('href') + '|' + e.innerText.replace(/\\s+/g, ' ').trim())`);
	const asked = (tab: Tab) => tab.sent.filter((s) => s.url.includes('/found')).map((s) => s.url.slice(origin.length));
	const nothing = r.overview.stateNone(r.axes.owned);

	it('I01V-T: narrow the results of the search to owned, not owned and nothing noted, which are three things', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/2');
		await click(tab, '#record-owned-no');
		await click(tab, '#record-obtained-yes');
		await says(tab, `${r.yes.obtained} · ${r.no.owned}`, 'summary');
		await tab.open(`${origin}/en/items`);
		await ready(tab);
		const every = await shown(tab);
		expect(every.length).toBeGreaterThan(1);
		// Nothing is asked for before the reader narrows.
		expect(asked(tab)).toEqual([]);
		// With the keyboard alone. The focus stays in the field.
		await tab.run(`document.querySelector('[popovertarget="narrow"]').focus()`);
		await tab.key('Enter');
		await tab.until(`document.querySelector('#narrow-owned').checkVisibility()`);
		await tab.run(`document.querySelector('#narrow-owned').focus()`);
		expect(await focused(tab)).toBe('narrow-owned');
		await tab.key('ArrowDown');
		await heading(tab, r.yes.owned);
		expect(await countOf(tab, narrow, 'narrow-rows')).toBe(n.count(0, every.length));
		expect(await shown(tab)).toEqual([]);
		await tab.key('ArrowDown');
		await heading(tab, r.no.owned);
		expect(await focused(tab)).toBe('narrow-owned');
		expect(await countOf(tab, narrow, 'narrow-rows')).toBe(n.count(1, every.length));
		expect(await shown(tab)).toEqual(every.filter((row) => /^\/en\/items\/2[?|]/.test(row)));
		expect(await tab.run(`document.querySelector('[data-part="narrow-none"]').checkVisibility()`)).toBe(false);
		await tab.key('ArrowDown');
		await heading(tab, nothing);
		expect(await shown(tab)).toEqual(every.filter((row) => !/^\/en\/items\/2[?|]/.test(row)));
		expect(await tab.run(`document.querySelector('[data-part="narrow-none"]').innerText`)).toBe(n.noneNote);
		expect(await layout(tab)).toEqual([]);
		// Both questions together.
		await pick(tab, 'owned', 'no');
		await pick(tab, 'obtained', 'yes');
		await heading(tab, r.no.owned, r.yes.obtained);
		expect(await shown(tab)).toHaveLength(1);
		await pick(tab, 'obtained', 'none');
		await heading(tab, r.no.owned, r.overview.stateNone(r.axes.obtained));
		expect(await shown(tab)).toHaveLength(0);
		await pick(tab, 'obtained', '');
		await pick(tab, 'owned', '');
		await says(tab, n.off, 'narrow-status');
		expect(await shown(tab)).toEqual(every);
		// One request, whatever was chosen.
		expect(asked(tab)).toEqual(['/en/found']);
	}, PATIENCE);

	it('I01V-T: the narrowed results are those of the search, in the same words, order and languages', async () => {
		const tab = await newTab();
		for (const path of ['/en/items', '/ja/items', '/de/items', '/en/items?q=sample', `/en/items?q=${encodeURIComponent('サンプル')}`, '/de/items?q=LANTERN', '/ja/items?category=rarity%3Asample-grade']) {
			await tab.open(origin + path);
			await ready(tab);
			// Without the choice of the page before.
			await pick(tab, 'owned', '');
			await tab.until(`document.querySelector('[data-part="every"]').checkVisibility()`);
			const every = await shown(tab);
			await pick(tab, 'owned', 'none');
			await tab.until(`document.querySelector('#narrow-title').checkVisibility()`);
			expect(await shown(tab), path).toEqual(every);
			expect(await tab.run(`[...document.querySelectorAll('.results > li [lang]')].filter((e) => e.checkVisibility()).map((e) => e.lang + e.textContent)`), path).toEqual(
				await tab.run(`[...document.querySelectorAll('[data-part="every"] .results > li [lang]')].map((e) => e.lang + e.textContent)`)
			);
		}
	}, PATIENCE);

	it('I01V-T: the choice is kept for the tab only, and never in an address, a link or a request', async () => {
		const [tab, other] = [await newTab(), await newTab({ apart: true })];
		await at(tab, '/en/items/1');
		await click(tab, '#record-owned-yes');
		await says(tab, r.saved);
		await tab.open(`${origin}/en/items`);
		await ready(tab);
		await pick(tab, 'owned', 'yes');
		await heading(tab, r.yes.owned);
		expect(await tab.run('location.href')).toBe(`${origin}/en/items`);
		// Another search in the same tab.
		await tab.run(`{ const f = document.querySelector('#search-text'); f.value = 'reed'; f.form.requestSubmit(); }`);
		await tab.until(`location.search.includes('q=reed') && document.readyState === 'complete'`);
		await heading(tab, r.yes.owned);
		expect(await shown(tab)).toHaveLength(1);
		expect(await tab.run(`document.querySelector('#narrow-owned').value`)).toBe('yes');
		expect(await tab.run('document.documentElement.outerHTML.match(/(href|action)="[^"]*(own|narrow|obtain)[^"]*"/)')).toBeNull();
		// Somebody who has noted nothing and chooses something else asks for the same.
		await other.open(`${origin}/en/items`);
		await ready(other);
		await pick(other, 'obtained', 'none');
		await heading(other, r.overview.stateNone(r.axes.obtained));
		await other.open(await tab.run<string>('location.href'));
		await heading(other, r.overview.stateNone(r.axes.obtained));
		expect(asked(tab)).toEqual(['/en/found', '/en/found?q=reed']);
		expect(asked(other)).toEqual(asked(tab));
		const headers = (t: Tab) => t.sent.filter((s) => s.url.includes('/found')).map((s) => s.headers);
		expect(headers(tab)).toEqual(headers(other));
		// The browser names an empty referrer when it sends none.
		for (const sent of headers(tab)) expect(Object.entries(sent).filter(([name, value]) => /referer|cookie/i.test(name) && value !== '')).toEqual([]);
		// Taken back, and then not there any more.
		await pick(tab, 'owned', '');
		await says(tab, n.off, 'narrow-status');
		await tab.open(`${origin}/en/items`);
		await ready(tab);
		expect(await tab.run('sessionStorage.length')).toBe(0);
		expect(asked(tab)).toHaveLength(2);
	}, PATIENCE);

	it('I01V-T: thousands of narrowed results have pages without repeats and gaps, and can be noted', async () => {
		const tab = await newTab();
		const total = 4000;
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.fetch = async () => new Response(JSON.stringify({ language: 'en', numbers: 'en', between: ', ', coins: [], grades: [], categories: [{ text: 'Few' }],
			items: Array.from({ length: ${total} }, (_, i) => ({ id: String(${total} - i), name: { text: 'Thing ' + i }, categories: [0] })) }))` });
		await at(tab, '/en/items/1');
		await click(tab, '#record-owned-yes');
		await says(tab, r.saved);
		await tab.open(`${origin}/en/items`);
		await ready(tab);
		await pick(tab, 'owned', 'none');
		await heading(tab, nothing);
		const rows = () => tab.run<string[]>(`[...document.querySelectorAll('[data-part="narrow-rows"] [data-record]')].map((e) => e.dataset.record.slice(5))`);
		const found = (count: number, page: number, pages: number) => says(tab, `${n.count(count, total)} – ${t.page(page, pages)}`, 'found');
		await found(total - 1, 1, 80);
		expect(await layout(tab)).toEqual([]);
		const seen: string[] = [];
		for (let page = 1; ; page++) {
			seen.push(...(await rows()));
			if (page === 80) break;
			await tab.run(`document.querySelector('[data-part="narrow-rows"] [data-part="next"]').focus()`);
			await tab.key('Enter');
			await found(total - 1, page + 1, 80);
			expect(await focused(tab)).toBe('found');
		}
		expect(seen).toEqual(Array.from({ length: total - 1 }, (_, i) => String(total - i)));
		// Back from a thing: the same page of the list.
		await tab.run(`document.querySelector('[data-part="narrow-rows"] a[href^="/en/items/2?"]').click()`);
		await tab.until(`location.pathname === '/en/items/2' && document.readyState === 'complete'`);
		await tab.run('history.back()');
		await tab.until(`location.pathname === '/en/items' && document.readyState === 'complete' && document.querySelector('#narrow-title')`);
		await found(total - 1, 80, 80);
		// Noted for those on this page only: they leave the list, and come back with the step.
		await click(tab, '[data-records="list"] summary');
		await tab.until(`document.querySelector('[data-part="narrow-rows"] .choice')?.checkVisibility()`);
		expect(await layout(tab)).toEqual([]);
		await click(tab, '[data-records="list"] [data-part="all"]');
		await says(tab, r.many.count(49), 'count');
		await tab.run(`document.querySelector('#record-what').value = 'owned:no'`);
		await click(tab, '[data-records="list"] [type="submit"]');
		await says(tab, r.many.done(49));
		await found(total - 50, 79, 79);
		await says(tab, r.many.count(0), 'count');
		await click(tab, '[data-records="list"] [data-part="undo"]');
		await found(total - 1, 79, 80);
		expect(await notes(tab)).toHaveLength(1);
	}, PATIENCE);

	it.each([503, 429])('I01V-T: all results stay, and the page says so, if they cannot be narrowed (%i)', async (status) => {
		const tab = await newTab();
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.fetch = async () => new Response('', { status: ${status} })` });
		await tab.open(`${origin}/en/items`);
		await ready(tab);
		const every = await shown(tab);
		await pick(tab, 'owned', 'no');
		await says(tab, n.failed, 'narrow-status');
		expect(await shown(tab)).toEqual(every);
		expect(await tab.run(`document.querySelector('#narrow-owned').value`)).toBe('');
	}, PATIENCE);

	it('I01V-T: without JavaScript the search is as it was, and nothing speaks of narrowing', async () => {
		const still = await newTab({ script: false });
		await still.open(`${origin}/en/items?q=sample`);
		const { root } = (await still.send('DOM.getDocument', { depth: -1 })) as { root: { nodeId: number } };
		const html = async (selector: string) => {
			const { nodeId } = await still.send('DOM.querySelector', { nodeId: root.nodeId, selector }) as { nodeId: number };
			return ((await still.send('DOM.getOuterHTML', { nodeId })) as { outerHTML: string }).outerHTML;
		};
		expect(await html('[data-part="narrow"]')).toMatch(/^<form[^>]* hidden/);
		expect(await html('[data-part="narrowed"]')).toMatch(/^<div[^>]* hidden/);
		expect(await html('[data-part="every"]')).not.toMatch(/^<div[^>]* hidden/);
		expect(await html('[data-part="every"]')).toContain('Sample Reed');
		await still.close();
		tabs.pop();
	}, PATIENCE);

	it('are saved as a file that brings them back in an empty browser', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/1');
		await click(tab, '#record-owned-no');
		await click(tab, '#record-favorite');
		await says(tab, r.yes.favorite, 'summary');
		const before = await kept(tab);
		await at(tab, '/en/items/collection');
		await says(tab, r.kept(1), 'kept');
		// The file as the page makes it, instead of where a browser puts it.
		await tab.run(`{ const make = URL.createObjectURL; URL.createObjectURL = (blob) => { blob.text().then((t) => (window.made = t)); return make.call(URL, blob); }; HTMLAnchorElement.prototype.click = function () { window.name_ = this.download; }; }`);
		await click(tab, '[data-part="save"]');
		await says(tab, r.backup.saved(1), 'saved');
		await tab.until('window.made');
		const file = await tab.run<string>('window.made');
		expect(await tab.run('window.name_')).toMatch(/^crosslanders-space-records-\d{4}-\d\d-\d\d\.json$/);
		expect(JSON.parse(file).records).toEqual(before);
		await tab.run(`new Promise((done) => { const r = indexedDB.open('crosslanders-space-records'); r.onsuccess = () => { const t = r.result.transaction('records', 'readwrite'); t.objectStore('records').clear(); t.oncomplete = () => { r.result.close(); done(); }; }; })`);
		await at(tab, '/en/items/collection');
		await says(tab, r.kept(0), 'kept');
		await choose(tab, file);
		await tab.until(`!document.querySelector('[data-part="preview"]').hidden`);
		expect(await focused(tab)).toBe('record-preview');
		await says(tab, r.backup.added(2), 'facts');
		// Looking at it changes nothing yet.
		expect(await kept(tab)).toEqual([]);
		await click(tab, '[data-part="apply"]');
		await says(tab, r.backup.done);
		expect(await kept(tab)).toEqual(before);
	}, PATIENCE);

	it('are compared with a file one by one, with things that are gone, and changed only by choice', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/1');
		await click(tab, '#record-owned-yes');
		await click(tab, '#record-obtained-yes');
		await says(tab, `${r.yes.obtained} · ${r.yes.owned}`, 'summary');
		await at(tab, '/en/items/collection');
		await choose(tab, backup({ type: 'item', id: '1', owned: false, obtained: false }, { type: 'item', id: '999999', owned: true }));
		await says(tab, r.backup.conflicts(2), 'facts');
		await says(tab, r.backup.gone(1), 'facts');
		const legends = await tab.run<string[]>(`[...document.querySelectorAll('[data-part="conflicts"] legend')].map((e) => e.textContent)`);
		expect(legends).toEqual(Array(2).fill('Sample Reed'));
		expect(await tab.run(`document.querySelectorAll('[data-part="conflicts"] input:checked').length`)).toBe(0);
		expect(await layout(tab)).toEqual([]);
		await click(tab, '#conflict-0-file');
		await click(tab, '[data-part="apply"]');
		await says(tab, r.backup.open(1));
		expect(await focused(tab)).toBe('conflict-1-here');
		expect(await notes(tab)).toEqual([{ type: 'item', id: '1', owned: true, obtained: true }]);
		await click(tab, '#conflict-1-here');
		await click(tab, '[data-part="apply"]');
		await says(tab, r.backup.done);
		// The questions are in the order of the page, `obtained` before `owned`. What the present data does not have is kept too.
		expect(await notes(tab)).toEqual([{ type: 'item', id: '1', owned: true, obtained: false }, { type: 'item', id: '999999', owned: true }]);
	}, PATIENCE);

	it('are compared anew if another tab changes them before the file is restored', async () => {
		const [tab, other] = [await newTab(), await newTab()];
		await at(tab, '/en/items/collection');
		await choose(tab, backup({ type: 'item', id: '1', owned: false }));
		await says(tab, r.backup.added(1), 'facts');
		await at(other, '/en/items/1');
		await click(other, '#record-owned-yes');
		await says(other, r.saved);
		await click(tab, '[data-part="apply"]');
		await says(tab, r.problem.meanwhile);
		await says(tab, r.backup.conflicts(1), 'facts');
		expect(await notes(tab)).toEqual([{ type: 'item', id: '1', owned: true }]);
	}, PATIENCE);

	it('stay as they are after a file that is not one of this site, or damaged, or newer', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/1');
		await click(tab, '#record-owned-yes');
		await says(tab, r.saved);
		await at(tab, '/en/items/collection');
		for (const [text, words] of [
			['{', r.backup.problem.not_json],
			['{}', r.backup.problem.not_ours],
			[backup({ type: 'item', id: '1', owned: false }, { type: 'item', id: 'x', owned: false }), r.backup.problem.damaged],
			[backup().replace('"version":1', '"version":2'), r.backup.problem.newer]
		] as const) {
			await choose(tab, text);
			await says(tab, `${words} ${r.backup.unchanged}`);
			expect(await tab.run(`document.querySelector('[data-part="preview"]').hidden`)).toBe(true);
		}
		expect(await notes(tab)).toEqual([{ type: 'item', id: '1', owned: true }]);
	}, PATIENCE);

	it('can be read, and look the same on a device set to dark', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/1');
		const colours = async (value: string) => {
			await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] });
			return tab.run<{ low: string[]; page: string }>(`(() => {
				const parts = (c) => c.match(/[\\d.]+/g).map(Number);
				const light = (c) => { const [r, g, b] = parts(c).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
				const behind = (e) => { for (; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; const p = parts(c); if (p.length === 3 || p[3] === 1) return c; } return 'rgb(255, 255, 255)'; };
				const texts = [...document.querySelectorAll('.records, .records *')].filter((e) => e.checkVisibility() && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()));
				const low = texts.filter((e) => { const [a, b] = [getComputedStyle(e).color, behind(e)].map(light).sort((x, y) => y - x); return (a + 0.05) / (b + 0.05) < 4.5; }).map((e) => e.outerHTML.slice(0, 90));
				return { low: texts.length > 8 ? low : ['too few texts'], page: behind(document.querySelector('.records')) };
			})()`);
		};
		const [light, dark] = [await colours('light'), await colours('dark')];
		expect([light.low, dark.low]).toEqual([[], []]);
		expect(light.page).toBe(dark.page);
	}, PATIENCE);

	it('are not possible without JavaScript or without storage, and the page says why and works', async () => {
		const still = await newTab({ script: false });
		await still.open(`${origin}/en/items/1`);
		const { root } = (await still.send('DOM.getDocument', { depth: -1 })) as { root: { nodeId: number } };
		const { nodeId } = await still.send('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-records]' });
		const { outerHTML } = (await still.send('DOM.getOuterHTML', { nodeId })) as { outerHTML: string };
		expect(outerHTML).toContain(r.off);
		expect(outerHTML).toMatch(/<form[^>]* hidden/);
		await still.close();
		tabs.pop();

		const tab = await newTab();
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `IDBFactory.prototype.open = () => { throw new DOMException('no', 'SecurityError'); }` });
		await tab.open(`${origin}/en/items/1`);
		await tab.until(`document.querySelector('[data-records] [data-when="off"]').textContent === ${JSON.stringify(r.problem.unavailable)}`);
		expect(await tab.run(`document.querySelector('[data-records] [data-part="form"]').hidden`)).toBe(true);
	}, PATIENCE);

	it('are the same pages for everybody: what is noted is in no answer of the site', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/1');
		const page = () => tab.run<string>(`fetch(location.href).then((a) => a.text()).catch(() => '')`);
		await click(tab, '#record-owned-yes');
		await says(tab, r.saved);
		// The page may ask this site for a model or a song, and nobody else for anything.
		expect(await tab.run(`fetch('http://127.0.0.1:1/').then(() => 'asked', () => 'refused')`)).toBe('refused');
		expect(tab.complaints.splice(0).join()).toMatch(/connect-src/);
		const [one, two] = await Promise.all([1, 2].map(() => fetch(`${origin}/en/items/1`).then((a) => a.text())));
		expect(one).toBe(two);
		expect(await page()).toBe(one);
		expect(one).toMatch(/<input[^>]* id="record-owned-yes"/);
		expect(one).not.toMatch(/<input[^>]* checked/);
	}, PATIENCE);
});
