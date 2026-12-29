import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { compareBoards, isTooMuch, MAX_BYTES, mergedBoards, readBoards, writeBoards } from '../../src/lib/boards/file.ts';
import * as model from '../../src/lib/boards/model.ts';
import type { Board } from '../../src/lib/boards/model.ts';
import { DATABASE, openBoards, STEPS, type BoardStore } from '../../src/lib/boards/store.ts';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { DATABASE as RECORDS, openRecords } from '../../src/lib/records/store.ts';
import { meets, readPieces } from '../../src/lib/server/pieces.ts';
import { noAssets } from '../../src/lib/server/assets/source.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { sampleReader } from '../../src/lib/server/read-model/reader.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const [MONDAY, FRIDAY] = ['2030-01-07T10:00:00.000Z', '2030-01-11T10:00:00.000Z'] as const;
const after = (board: Board, ...steps: model.Change[]) => steps.reduce((b, step) => step(b), board);
const empty = (key = 'b1', name = 'Porch') => model.newBoard(key, name, 'decoration', MONDAY);
const porch = after(empty(), model.addGroup('g1', 'Left'), model.addGroup('g2', 'Right'), model.add('p1', '11', 'g1'), model.add('p2', '12'), model.add('p3', '11', 'g1'));
const order = (b: Board) => b.pieces.map((p) => p.key).join();

describe('a board', () => {
	it('I04V-T: has things, also one twice, and gives them out by the groups of the reader', () => {
		expect(model.inGroups(porch).map((s) => [s.name, s.pieces.map((p) => p.key)])).toEqual([['Left', ['p1', 'p3']], ['Right', []], [null, ['p2']]]);
		expect(model.inGroups(empty())).toEqual([{ key: null, name: null, pieces: [] }]);
	});
	it('is ordered in steps, past what stands in other groups', () => {
		expect(order(model.move('p3', 'p1')(porch))).toBe('p3,p1,p2');
		expect(order(model.move('p1', 'p3')(porch))).toBe('p2,p3,p1');
		// At the end, and beside something that is not there any more, nothing changes.
		for (const beside of ['p1', undefined, 'gone']) expect(model.move('p1', beside)(porch)).toBe(porch);
		expect(model.moveGroup('g2', 'g1')(porch).groups.map((g) => g.key)).toEqual(['g2', 'g1']);
	});
	it('keeps the things of a group that is removed, and puts a thing back where it was', () => {
		const without = model.removeGroup('g1')(porch);
		expect(without.pieces.map((p) => p.group)).toEqual([undefined, undefined, undefined]);
		const [taken] = porch.pieces;
		expect(model.putBack(taken!, 0)(model.remove('p1')(porch))).toEqual(porch);
		expect(model.putBack(taken!, 0)(after(porch, model.remove('p1'), model.removeGroup('g1'))).pieces[0]).toEqual({ key: 'p1', type: 'item', id: '11' });
		expect(model.putBack(taken!, 0)(porch)).toBe(porch);
	});
	it('I04V-T: has a dye for each place, and goes back to how a thing comes', () => {
		const dyed = after(porch, model.setColour('p1', 'item', '21'), model.setColour('p1', 'part-2', '22'));
		expect(dyed.pieces[0]!.colours).toEqual({ item: '21', 'part-2': '22' });
		expect(after(dyed, model.setColour('p1', 'item', null), model.setColour('p1', 'part-2', null))).toEqual(porch);
		expect(model.setColour('p1', 'item', null)(porch)).toBe(porch);
	});
	it('changes nothing for a step that says nothing new, and takes no empty name', () => {
		const steps = [model.rename('  '), model.rename(' Porch '), model.setMode('decoration'), model.setNote(' \n'), model.setPieceNote('p1', ''), model.setGroup('p1', 'g1'), model.setGroup('p1', 'gone'), model.remove('gone'), model.addGroup('g3', ' '), model.renameGroup('g1', 'Left'), model.removeGroup('gone')];
		for (const step of steps) expect(step(porch)).toBe(porch);
		expect(model.cleanName(`a\n\u0000 b${'𠮷'.repeat(200)}`)).toBe(`a b${'𠮷'.repeat(97)}`);
		expect(model.cleanNote(' a\r\nb\u0007 ')).toBe('a\nb');
	});
	it('for an outfit is ordered by the parts of the game, with what has none after them', () => {
		const parts = new Map([['11', 5]]);
		const sections = model.inParts(porch, [4, 5], (id) => parts.get(id) ?? null);
		expect(sections.map((s) => [s.name, s.pieces.length])).toEqual([[5, 2], [null, 1]]);
	});
});

const stores: BoardStore[] = [];
const opened = async (factory: IDBFactory, steps = STEPS) => {
	const store = await openBoards(factory, steps);
	stores.push(store);
	return store;
};
const problem = (task: Promise<unknown>) => task.then(() => null, (e: { problem?: string }) => e.problem);
afterEach(() => stores.splice(0).forEach((s) => s.close()));

describe('the boards on the device', () => {
	it('are there again after the browser was closed, in a database apart from the records', async () => {
		const factory = new IDBFactory();
		const store = await opened(factory);
		await store.create(porch);
		store.close();
		expect(await (await opened(factory)).all()).toEqual([porch]);
		const records = await openRecords(factory);
		expect(await records.all()).toEqual([]);
		records.close();
		expect(DATABASE).not.toBe(RECORDS);
	});
	it('keep what two tabs write at the same time', async () => {
		const factory = new IDBFactory();
		const [one, two] = [await opened(factory), await opened(factory)];
		await one.create(porch);
		await Promise.all([one.change('b1', model.setPieceNote('p1', 'by the door'), FRIDAY), two.change('b1', model.remove('p2'), FRIDAY)]);
		const [board] = await one.all();
		expect(order(board!)).toBe('p1,p3');
		expect(board!.pieces[0]!.note).toBe('by the door');
		expect(board!.changed).toBe(FRIDAY);
	});
	it('say that another tab has deleted a board, and do not bring it back', async () => {
		const store = await opened(new IDBFactory());
		await store.create(porch);
		await store.remove('b1');
		expect(await problem(store.change('b1', model.rename('Yard')))).toBe('gone');
		expect(await store.all()).toEqual([]);
	});
	it('are not overwritten from a comparison that is no longer true', async () => {
		const store = await opened(new IDBFactory());
		const seen = await store.create(porch);
		await store.change('b1', model.rename('Yard'));
		expect(await problem(store.put([empty('b2')], seen))).toBe('meanwhile');
		expect((await store.all()).map((b) => b.name)).toEqual(['Yard']);
	});
	it('never become more than a file of them can hold', async () => {
		const large = (key: string): Board => ({ ...empty(key), pieces: Array.from({ length: 2500 }, (_, i) => ({ key: `p${i}`, type: 'item' as const, id: '1', note: 'x'.repeat(1000) })) });
		expect(isTooMuch([large('b1')])).toBe(false);
		const store = await opened(new IDBFactory());
		await store.create(large('b1'));
		expect(await problem(store.create(large('b2')))).toBe('too_much');
		const kept = await store.all();
		expect(kept).toHaveLength(1);
		expect(readBoards(writeBoards(kept, MONDAY))).toMatchObject({ written: MONDAY });
	});
	it('are said to be impossible where the browser has no place for them, or written by a later version', async () => {
		expect(await problem(openBoards(undefined))).toBe('unavailable');
		const factory = new IDBFactory();
		(await opened(factory, [...STEPS, () => {}])).close();
		expect(await problem(openBoards(factory))).toBe('newer');
	});
});

describe('a file of boards', () => {
	const full = after(porch, model.setNote('for\nautumn'), model.setColour('p1', 'accent', '21'), model.setPieceNote('p2', 'two?'));
	it('brings back the same', () => {
		expect(readBoards(writeBoards([full, empty('b0')], FRIDAY))).toEqual({ boards: [empty('b0'), full], written: FRIDAY });
	});
	const file = (change: object) => JSON.stringify({ ...JSON.parse(writeBoards([full], FRIDAY)), ...change });
	const board = (change: object) => file({ boards: [{ ...full, ...change }] });
	const piece = (change: object) => board({ pieces: [{ ...full.pieces[0], ...change }] });
	it.each([
		['empty', ' '],
		['not_json', '{'],
		['not_ours', '{"format":"crosslanders-space-records","version":1}'],
		['newer', file({ version: 2 })],
		['damaged', file({ version: 0 })],
		['damaged', file({ more: 1 })],
		['damaged', file({ boards: [full, full] })],
		['damaged', board({ name: ' Porch' })],
		['damaged', board({ name: '' })],
		['damaged', board({ mode: 'garden' })],
		['damaged', board({ mode: 'constructor' })],
		['damaged', board({ changed: 'today' })],
		['damaged', board({ picture: 'x' })],
		['damaged', board({ groups: [] })],
		['damaged', board({ pieces: [full.pieces[0], full.pieces[0]] })],
		['damaged', piece({ id: 11 })],
		['damaged', piece({ type: 'recipe' })],
		['damaged', piece({ note: '' })],
		['damaged', piece({ colours: {} })],
		['damaged', piece({ colours: { item: 'red' } })],
		['damaged', piece({ colours: { roof: '21' } })],
		['damaged', piece({ image: 'https://example.com/a.png' })],
		['too_large', ' '.repeat(MAX_BYTES) + file({})]
	])('is refused as a whole if it is %s', (expected, text) => expect(readBoards(text)).toEqual({ problem: expected }));
	it('of an older version is read, step by step', () => {
		const older = JSON.stringify({ format: 'crosslanders-space-boards', version: 1, written: FRIDAY, list: [porch] });
		const steps = { 1: ({ list, ...rest }: Record<string, unknown>) => ({ ...rest, boards: list }) };
		expect(readBoards(older, { version: 2, steps })).toEqual({ boards: [porch], written: FRIDAY });
	});
	it('I04V-T: says what it would change, and is not used while a difference has no choice', () => {
		const theirs = model.rename('Yard')(porch);
		const here = [porch, empty('b2')];
		const found = compareBoards(here, [theirs, empty('b2'), empty('b3')]);
		expect([found.added.map((b) => b.key), found.same, found.conflicts.length, found.onlyHere]).toEqual([['b3'], 1, 1, 0]);
		const merged = (choice?: 'here' | 'file' | 'both') => mergedBoards(here, [theirs], new Map(choice ? [['b1', choice]] : []), () => 'new');
		expect(merged()).toBeNull();
		expect(merged('here')).toEqual([]);
		expect(merged('file')).toEqual([theirs]);
		expect(merged('both')).toEqual([{ ...theirs, key: 'new' }]);
	});
	it('tells no difference that is only one of the time or of the order of the places', () => {
		const [a, b] = [after(porch, model.setColour('p1', 'item', '1'), model.setColour('p1', 'accent', '2')), after(porch, model.setColour('p1', 'accent', '2'), model.setColour('p1', 'item', '1'))];
		expect(compareBoards([a], [{ ...b, changed: FRIDAY }]).same).toBe(1);
	});
});

describe('what is known about all items for the boards', () => {
	const pieces = (change: (copy: WebProjection) => void = () => {}) => {
		const copy = structuredClone(sample);
		change(copy);
		return readPieces(createMemorySource(copy), 'en');
	};
	it('has the ways, the recipe and the dyes for each place of a thing', async () => {
		const { items, dyes, methods } = await pieces();
		expect(items['1']!.dyed).toBeUndefined();
		expect(items['2']!.dyed!.map(([place]) => place)).toEqual(['item', 'accent', 'part-3']);
		for (const [, any] of items['2']!.dyed!) expect(any.flatMap((i) => dyes[i]!)).toEqual(['1']);
		for (const e of sample.entities)
			if (e.type === 'item') expect(new Set(items[e.id]!.ways.map((i) => methods[i]))).toEqual(new Set(e.acquisition.map((a) => a.method)));
		const recipe = sample.entities.find((e) => e.type === 'recipe' && e.output.state === 'resolved');
		expect(recipe).toBeDefined();
		if (recipe?.type === 'recipe' && recipe.output.state === 'resolved') expect(items[recipe.output.ref.id]!.recipe).toBe(recipe.id);
	});
	it('says nothing of a thing whose name is not for readers', async () => {
		const { items, dyes } = await pieces((copy) => {
			const one = copy.entities.find((e) => e.type === 'item' && e.id === '1')!;
			Object.assign(one, { nameWithheld: true });
			copy.texts = copy.texts.filter((t) => !(t.ref.type === 'item' && t.ref.id === '1' && t.field === 'name'));
		});
		expect(items['1']).toBeUndefined();
		expect(dyes.flat()).toEqual([]);
	});
	it('takes a condition as it is written, and guesses nothing about one that is not known', () => {
		const tag = (role: 'all' | 'any' | 'no', label?: number) => ({ role, ...(label === undefined ? { state: 'unknown' as const } : { state: 'resolved' as const, label }) });
		const has = new Set([1, 2]);
		expect(meets({ things: [], tags: [tag('all', 1), tag('any', 3), tag('any', 2)] }, has)).toBe(true);
		expect(meets({ things: [], tags: [tag('all', 1), tag('all', 3)] }, has)).toBe(false);
		expect(meets({ things: [], tags: [tag('any', 3), tag('any', 4)] }, has)).toBe(false);
		expect(meets({ things: [], tags: [tag('all', 1), tag('no', 2)] }, has)).toBe(false);
		expect(meets({ things: [], tags: [tag('all', 1), tag('any')] }, has)).toBeNull();
		expect(meets({ things: [], tags: [] }, has)).toBeNull();
	});
});

describe('I04V mood board and outfits', () => {
	it.each(['en', 'ja'] as const)('I04V-T: says without a script why there is no board, and leads to the items (%s)', async (locale) => {
		const { body } = await openPage(`/${locale}/items/studio?for=boards`);
		const t = MESSAGES[locale].boards;
		const main = elements(body, 'main')[0]!;
		expect(textOf(main)).toContain(t.off);
		expect(textOf(main)).toContain(t.intro);
		expect(elements(main, 'a').map((a) => a.attributes.href)).toContain(`/${locale}/items`);
		// Everything that needs the script is hidden until it runs.
		for (const part of elements(main, 'section').flatMap((s) => elements(s, 'div')).filter((d) => d.attributes['data-when'] === 'on')) expect(part.attributes.hidden).toBeDefined();
	});
	it('without a word for what leads to the outfits, and the own boards keep their place', async () => {
		await expect(openPage('/en/items/studio')).rejects.toMatchObject({ status: 307, location: '/en/items/studio?for=outfit' });
		await expect(openPage('/ja/items/studio?for=outfit')).resolves.toMatchObject({ status: 200 });
		// Where no figure can be shown there are no outfits to lead to.
		await expect(openPage('/en/items/studio', sampleReader, undefined, noAssets)).resolves.toMatchObject({ status: 200 });
		for (const path of ['items/1', 'items/studio?for=outfit']) {
			const { body } = await openPage(`/en/${path}`);
			expect(elements(body, 'a').map((l) => l.attributes.href), path).toContain('/en/items/studio?for=boards');
		}
	});
	it('I04V-T: has no picture and no address of one, and calls nothing a state of the game', async () => {
		const { body } = await openPage('/en/items/studio?for=boards');
		for (const name of ['img', 'picture', 'video']) expect(elements(body, name)).toEqual([]);
		// The one place where the reader can ask for a figure. It is hidden until the script has something to show.
		const places = elements(body, 'section').filter((s) => elements(s, 'canvas').length > 0);
		expect(places.map((p) => p.attributes['data-outfit'])).toEqual(['/en/models']);
		expect(places[0]!.attributes.hidden).toBeDefined();
		expect(textOf(body)).toContain(MESSAGES.en.boards.pictureNote);
		expect(textOf(body)).toContain('changes nothing in the game');
	});
	it.each(LOCALES)('is reached from the items, their pages and the page about homes, and back (%s)', async (locale) => {
		const links = async (path: string) => elements(elements((await openPage(`/${locale}/${path}`)).body, 'main')[0]!, 'a').map((a) => a.attributes.href);
		for (const path of ['items', 'items/collection']) expect(await links(path)).toContain(`/${locale}/items/studio`);
		expect(await links('items/1')).toContain(`/${locale}/items/studio?for=boards`);
		expect(await links('items/studio?for=boards')).toContain(`/${locale}/guide/living`);
	});
	it('can be noted on the page of an item, and of nothing else', async () => {
		const panels = async (path: string) => elements((await openPage(path)).body, 'details').filter((d) => d.attributes['data-boards'] === 'panel').map((d) => d.attributes['data-id']);
		expect(await panels('/en/items/1')).toEqual(['1']);
		expect(await panels('/en/guide/people/3')).toEqual([]);
	});
});
