/**
 * The boards of a reader in a real browser, on the site as it is built with the sample data (`npm run build`).
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Board } from '../../src/lib/boards/model.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const m = MESSAGES.en.boards;
const STUDIO = '/en/items/studio?for=boards';
/** Other work on the same computer can make a browser slow. */
const PATIENCE = 120_000;
const TIME = '2030-01-07T10:00:00.000Z';

describe.skipIf(!process.env.TEST_BROWSER)('the boards of a reader in a browser (needs a build and TEST_BROWSER)', () => {
	let browser: Browser;
	let site: Awaited<ReturnType<typeof openPreview>>;
	let folder: string;
	const tabs: Tab[] = [];
	beforeAll(async () => {
		folder = await mkdtemp(join(tmpdir(), 'space-boards-'));
		site = await openPreview();
		browser = await openBrowser();
	}, 120_000);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
		if (folder) await rm(folder, { recursive: true, force: true });
	}, 60_000);
	/** Each test has a storage of its own. */
	const newTab = async (options: { script?: boolean } = {}) => {
		const tab = await browser.tab({ apart: true, ...options });
		tabs.push(tab);
		return tab;
	};
	afterEach(async () => {
		for (const tab of tabs.splice(0)) {
			// No request says anything about a board: the addresses are those that every reader asks for, without a query.
			for (const { url, method, body } of tab.sent.filter((s) => !/^(data|blob):/.test(s.url))) {
				expect([method, body]).toEqual(['GET', undefined]);
				expect(url.slice(site.origin.length)).toMatch(/^\/(en|ja)\/(items(\/\d+|\/studio\?for=boards)?|names|pieces|models\/\d+)$|^\/assets\/[\w./-]+$|^\/_app\/immutable\/[\w./-]+$|^\/favicon\.ico$/);
			}
			expect(tab.complaints).toEqual([]);
			await tab.close();
		}
	}, PATIENCE);
	const boards = (tab: Tab) =>
		tab.run<Board[]>(`new Promise((done) => { const r = indexedDB.open('crosslanders-space-boards'); r.onsuccess = () => { const q = r.result.transaction('boards').objectStore('boards').getAll(); q.onsuccess = () => { r.result.close(); done(q.result); }; }; })`);
	const part = (name: string) => `[data-part="${name}"]`;
	const says = (tab: Tab, words: string, name = 'status') => tab.until(`[...document.querySelectorAll('${part(name)}')].some((e) => e.textContent.includes(${JSON.stringify(words)}))`);
	const click = (tab: Tab, selector: string) => tab.run(`document.querySelector(${JSON.stringify(selector)}).click()`);
	const type = (tab: Tab, selector: string, text: string) => tab.run(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.focus(); e.value = ${JSON.stringify(text)}; })()`);
	const pick = (tab: Tab, selector: string, value: string) => tab.run(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.focus(); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
	const focused = (tab: Tab) => tab.run<string>(`document.activeElement.ariaLabel || document.activeElement.dataset.part || document.activeElement.id || document.activeElement.tagName`);
	const at = async (tab: Tab, path: string) => {
		await tab.open(site.origin + path);
		await tab.until(`document.querySelector('[data-boards] [data-when="on"]:not([hidden])')`);
		if (path.endsWith('/studio?for=boards')) await tab.until(`!document.querySelector('${part('find')}').disabled`);
	};
	const create = async (tab: Tab, name: string, mode = 'decoration') => {
		await tab.run(`document.querySelector('${part('new')}').open = true`);
		await type(tab, '#board-create-name', name);
		await pick(tab, '#board-create-mode', mode);
		await click(tab, `${part('create')} button`);
		await says(tab, name, 'title');
	};
	/** The things of the board as the page has them, by number. */
	const shown = (tab: Tab) => tab.run<string[]>(`[...document.querySelectorAll('.board > li')].map((li) => li.querySelector('a')?.getAttribute('href').split('/').at(-1) ?? li.querySelector('div + div').firstElementChild.textContent)`);
	const put = async (tab: Tab, ...ids: string[]) => {
		await tab.run(`document.querySelector('${part('adding')}').open = true`);
		await click(tab, `${part('search')} button`);
		await tab.until(`document.querySelector('#put-${ids[0]}')`);
		for (const id of ids) {
			const before = (await shown(tab)).length;
			await click(tab, `#put-${id}`);
			await tab.until(`document.querySelectorAll('.board > li').length === ${before + 1}`);
		}
	};
	/** No sideways scrolling, targets of 44 px, names for all fields, each ID once. */
	const layout = (tab: Tab) =>
		tab.run<string[]>(`(() => {
			const bad = [];
			if (document.documentElement.scrollWidth > innerWidth) bad.push('wide ' + document.documentElement.scrollWidth);
			const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
			if (new Set(ids).size < ids.length) bad.push('an ID twice');
			for (const e of document.querySelectorAll('.records :is(button, select, summary, textarea, input)')) {
				if (e.checkVisibility() && e.getBoundingClientRect().height < 43.5) bad.push('small ' + e.outerHTML.slice(0, 90));
				if (e.matches('input, select, textarea') && !e.labels.length && !e.ariaLabel) bad.push('no name ' + e.outerHTML);
			}
			return bad;
		})()`);

	it('I04V-T: are made and filled with the keyboard alone, and are there after a reload', async () => {
		const tab = await newTab();
		await at(tab, STUDIO);
		await says(tab, m.kept(0), 'kept');
		await tab.run(`document.querySelector('${part('new')} summary').focus()`);
		await tab.key('Enter');
		await tab.key('Tab');
		expect(await focused(tab)).toBe('create-name');
		await tab.send('Input.insertText', { text: 'Porch' });
		await tab.key('Enter');
		await says(tab, m.made('Porch'));
		expect(await focused(tab)).toBe('title');
		await says(tab, m.empty, 'facts');
		await tab.run(`document.querySelector('${part('adding')} summary').focus()`);
		await tab.key('Enter');
		await tab.key('Tab');
		await tab.key('Enter');
		await tab.until(`document.activeElement.dataset.part === 'found'`);
		await tab.run(`document.querySelector('#put-1').focus()`);
		await tab.key('Enter');
		await tab.until(`document.querySelectorAll('.board > li').length === 1`);
		// The button is still under the finger, for a second one.
		await tab.until(`document.activeElement.id === 'put-1'`);
		await tab.key('Enter');
		await tab.until(`document.querySelectorAll('.board > li').length === 2`);
		expect(await layout(tab)).toEqual([]);
		await at(tab, '/ja/items/studio?for=boards');
		await says(tab, 'Porch', 'title');
		expect(await shown(tab)).toEqual(['1', '1']);
		expect((await boards(tab))[0]).toMatchObject({ name: 'Porch', mode: 'decoration', pieces: [{ type: 'item', id: '1' }, { type: 'item', id: '1' }] });
	}, PATIENCE);

	it('I04V-T: are ordered with buttons, which keep the focus, and a thing that was removed comes back to its place', async () => {
		const tab = await newTab();
		await at(tab, STUDIO);
		await create(tab, 'Yard');
		await put(tab, '1', '2');
		await tab.run(`document.querySelectorAll('.board > li')[1].querySelector('button').focus()`);
		const button = await focused(tab);
		await tab.key('Enter');
		await tab.until(`document.querySelector('.board > li a').href.endsWith('/2')`);
		expect(await focused(tab)).toBe(button);
		await says(tab, 'place 1 of 2');
		// At the beginning it stays where it is.
		await tab.key('Enter');
		await says(tab, 'place 1 of 2');
		expect(await shown(tab)).toEqual(['2', '1']);
		await click(tab, `.board > li ${part('remove')}`);
		await tab.until(`document.querySelectorAll('.board > li').length === 1`);
		expect(await focused(tab)).toContain(m.remove);
		await click(tab, part('undo'));
		await tab.until(`document.querySelectorAll('.board > li').length === 2`);
		expect(await shown(tab)).toEqual(['2', '1']);
	}, PATIENCE);

	it('I04V-T: have groups, notes and dyes, and go back to how a thing comes', async () => {
		const tab = await newTab();
		await at(tab, STUDIO);
		await create(tab, 'Hall');
		await put(tab, '2', '1');
		await tab.run(`document.querySelector('${part('settings')}').open = true`);
		await type(tab, '#board-group', 'By the door');
		await click(tab, `${part('group-form')} button`);
		await says(tab, 'By the door', 'groups');
		await tab.run(`document.querySelector('.board > li details').open = true`);
		await tab.until(`document.querySelector('.board > li textarea')`);
		const fields = await tab.run<string[]>(`[...document.querySelectorAll('.board > li form label')].map((l) => l.textContent)`);
		expect(fields).toEqual([m.group, m.places.item, m.places.accent, m.part('3'), m.note]);
		const select = (n: number) => `.board > li form select:nth-of-type(${n})`;
		await pick(tab, select(2), '1');
		await says(tab, m.saved);
		await tab.until(`document.querySelector('.board > li p a')`);
		const [board] = await boards(tab);
		expect(board!.pieces[0]!.colours).toEqual({ item: '1' });
		await type(tab, '.board > li textarea', 'two of them');
		await click(tab, '.board > li form button');
		await tab.until(`document.querySelector('.board > li .template')?.textContent === 'two of them'`);
		await pick(tab, select(1), board!.groups[0]!.key);
		await tab.until(`document.querySelector('${part('sections')} h3')?.textContent === 'By the door (1)'`);
		await pick(tab, select(2), '');
		await tab.until(`!document.querySelector('.board > li p a')`);
		const [after] = await boards(tab);
		expect(after!.pieces[0]).toMatchObject({ id: '2', note: 'two of them', group: board!.groups[0]!.key });
		expect(after!.pieces[0]!.colours).toBeUndefined();
		expect(await layout(tab)).toEqual([]);
		// Item 1 takes no dye that the data names, and nobody says that it cannot be dyed.
		await tab.run(`document.querySelectorAll('.board')[1].querySelector('details').open = true`);
		await tab.until(`document.querySelectorAll('.board')[1].querySelector('form')?.textContent.includes(${JSON.stringify(m.noDyes)})`);
		await tab.run(`document.querySelector('${part('ways')}').open = true`);
		await tab.until(`document.querySelectorAll('${part('way-list')} > li').length === 2`);
		// Once for all of it, whatever was opened how often.
		expect(tab.sent.filter((s) => s.url.endsWith('/pieces'))).toHaveLength(1);
	}, PATIENCE);

	it('take things from the page of an item, and tell each other in two tabs', async () => {
		const tab = await newTab();
		await at(tab, '/en/items/2');
		await says(tab, m.panel.none, 'summary');
		// It lies in one of the tabs of the card.
		await tab.run(`document.querySelector('[data-tab="' + document.querySelector('[data-boards="panel"]').closest('[data-tab-body]').dataset.tabBody + '"]').click()`);
		await tab.run(`document.querySelector('[data-boards="panel"]').open = true`);
		await click(tab, '[data-boards="panel"] form button');
		await says(tab, m.noName);
		expect(await focused(tab)).toBe('name');
		await type(tab, '#board-name', 'From here');
		await click(tab, '[data-boards="panel"] form button');
		await says(tab, m.panel.on(1), 'summary');
		await click(tab, `${part('boards')} li button`);
		await says(tab, m.times(2), 'boards');
		await click(tab, `${part('boards')} li button + button`);
		await tab.until(`!document.querySelector('${part('boards')}').textContent.includes(${JSON.stringify(m.times(2))})`);
		expect((await boards(tab))[0]!.pieces.map((p) => p.id)).toEqual(['2']);
		expect(await layout(tab)).toEqual([]);
	}, PATIENCE);

	it('I04V-T: show what the game data does not have any more, and a dye that does not fit, with the reason', async () => {
		const tab = await newTab();
		await at(tab, STUDIO);
		const file = join(folder, 'old.json');
		const board = { key: 'b1', name: 'Old', mode: 'decoration', groups: [], created: TIME, changed: TIME, pieces: [{ key: 'p1', type: 'item', id: '999' }, { key: 'p2', type: 'item', id: '2', colours: { item: '2' } }] };
		await writeFile(file, JSON.stringify({ format: 'crosslanders-space-boards', version: 1, written: TIME, boards: [board] }));
		const restore = async (path: string) => {
			const { root } = (await tab.send('DOM.getDocument')) as { root: { nodeId: number } };
			const { nodeId } = await tab.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#record-file' });
			await tab.send('DOM.setFileInputFiles', { nodeId, files: [path] });
		};
		await restore(file);
		await says(tab, m.backup.added(1), 'facts');
		expect(await boards(tab)).toEqual([]);
		await click(tab, part('apply'));
		await says(tab, m.backup.done);
		await says(tab, m.gone(1), 'facts');
		await tab.until(`document.querySelector('.board > li').textContent.includes('999')`);
		expect(await tab.run(`document.querySelector('.board > li a')?.closest('li').textContent.includes('999')`)).toBe(false);
		await tab.run(`document.querySelectorAll('.board > li details')[1].open = true`);
		await tab.until(`document.querySelectorAll('.board > li')[1].textContent.includes(${JSON.stringify(m.notFitting)})`);
		// The same board with another name: nothing happens before a choice.
		const other = join(folder, 'other.json');
		await writeFile(other, (await readFile(file, 'utf8')).replace('"Old"', '"Other"'));
		await restore(other);
		await tab.until(`document.querySelector('${part('conflicts')} fieldset')`);
		await click(tab, part('apply'));
		await says(tab, m.backup.open(1));
		await click(tab, '#conflict-0-both');
		await click(tab, part('apply'));
		await says(tab, m.backup.done);
		expect((await boards(tab)).map((b) => b.name).sort()).toEqual(['Old', 'Other']);
		await writeFile(other, '{"format":"crosslanders-space-records","version":1}');
		await restore(other);
		await says(tab, m.backup.problem.not_ours);
	}, PATIENCE);

	it('can be copied, turned into an outfit and deleted, and a deleted one comes back', async () => {
		const tab = await newTab();
		await at(tab, STUDIO);
		await create(tab, 'Look', 'outfit');
		await put(tab, '1', '2');
		await says(tab, m.modes.outfit, 'facts');
		await tab.run(`document.querySelector('${part('settings')}').open = true`);
		expect(await tab.run(`document.querySelector('${part('grouping')}').checkVisibility()`)).toBe(false);
		await click(tab, part('copy'));
		await says(tab, m.copyName('Look'), 'title');
		expect(await shown(tab)).toHaveLength(2);
		await tab.run(`document.querySelector('${part('settings')}').open = true`);
		await click(tab, part('delete'));
		await says(tab, m.deleted(m.copyName('Look')));
		expect(await focused(tab)).toBe('undo');
		expect(await boards(tab)).toHaveLength(1);
		await tab.key('Enter');
		await says(tab, m.copyName('Look'), 'title');
		expect(await boards(tab)).toHaveLength(2);
	}, PATIENCE);

	it('I04V-T: are said to be impossible without a script, and nothing on the page pretends otherwise', async () => {
		const tab = await newTab({ script: false });
		await tab.open(site.origin + STUDIO);
		// The document is read from outside: the page itself runs nothing.
		const { root } = (await tab.send('DOM.getDocument', { depth: -1 })) as { root: { nodeId: number } };
		const { outerHTML } = (await tab.send('DOM.getOuterHTML', { nodeId: root.nodeId })) as { outerHTML: string };
		expect(outerHTML).toContain(m.off);
		expect(outerHTML).toMatch(/<div data-when="on" hidden/);
	}, PATIENCE);
});
