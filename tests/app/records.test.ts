import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compare, conflictKey, MAX_BYTES, merged, readBackup, writeBackup } from '../../src/lib/records/backup.ts';
import { changed, givenIn, type OwnRecord } from '../../src/lib/records/model.ts';
import { answersOf, chosenOf, openOf, shareOf, thingsOf, thingsWith, type Choice } from '../../src/lib/records/overview.ts';
import { LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { readNames } from '../../src/lib/server/names.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { patchy } from '../fixtures/languages.ts';
import { DATABASE, openRecords, RecordError, STEPS, type RecordStore } from '../../src/lib/records/store.ts';

const [MONDAY, TUESDAY, FRIDAY] = ['2030-01-07', '2030-01-08', '2030-01-11'].map((day) => `${day}T10:00:00.000Z`) as [string, string, string];
const item = (id: string, notes: Partial<OwnRecord> = {}, at = MONDAY): OwnRecord => ({ type: 'item', id, ...notes, changed: at }) as OwnRecord;
const ref = (id: string) => ({ type: 'item' as const, id });

const open: RecordStore[] = [];
const opened = async (factory: IDBFactory, steps = STEPS) => {
	const store = await openRecords(factory, steps);
	open.push(store);
	return store;
};
afterEach(() => {
	vi.restoreAllMocks();
	for (const store of open.splice(0)) store.close();
});
const problem = (task: Promise<unknown>) =>
	task.then(
		() => null,
		(error: unknown) => (error instanceof RecordError ? error.problem : error)
	);

describe('a record', () => {
	it('I03V-T: tells nothing noted from no', () => {
		const no = changed(undefined, { ref: ref('1'), set: { owned: false } }, MONDAY)!;
		expect(no).toEqual({ type: 'item', id: '1', owned: false, changed: MONDAY });
		expect(no).not.toHaveProperty('obtained');
		expect(changed(no, { ref: ref('1'), set: { owned: undefined } }, TUESDAY)).toBeNull();
	});
	it('keeps each question for itself, and its time if nothing changes', () => {
		const first = changed(undefined, { ref: ref('1'), set: { obtained: true, favorite: true } }, MONDAY)!;
		const second = changed(first, { ref: ref('1'), set: { owned: false } }, TUESDAY)!;
		expect(second).toEqual({ type: 'item', id: '1', obtained: true, owned: false, favorite: true, changed: TUESDAY });
		expect(changed(second, { ref: ref('1'), set: { owned: false } }, FRIDAY)).toBe(second);
	});
});

describe('the records on the device', () => {
	it('are there again after the browser was closed, and each type has its own numbers', async () => {
		const factory = new IDBFactory();
		const store = await opened(factory);
		await store.change([{ ref: ref('7'), set: { owned: true } }, { ref: { type: 'recipe', id: '7' }, set: { learned: false } }], MONDAY);
		store.close();
		expect(await (await opened(factory)).all()).toEqual([item('7', { owned: true }), { type: 'recipe', id: '7', learned: false, changed: MONDAY }]);
	});
	it('are forgotten when nothing is noted any more', async () => {
		const store = await opened(new IDBFactory());
		await store.change([{ ref: ref('7'), set: { owned: true } }]);
		expect((await store.change([{ ref: ref('7'), set: { owned: undefined } }])).records).toEqual([]);
		expect(await store.all()).toEqual([]);
	});
	it.each([
		['QuotaExceededError', 'full'],
		['UnknownError', 'failed']
	])('stay as they were, all of them, if one of many cannot be written (%s)', async (name, expected) => {
		const factory = new IDBFactory();
		const store = await opened(factory);
		const { records: before } = await store.change([{ ref: ref('1'), set: { owned: true } }], MONDAY);
		const objects = await writesOf(factory);
		const put = objects.put;
		let writes = 0;
		const failing = vi.spyOn(objects, 'put').mockImplementation(function (this: IDBObjectStore, value: unknown) {
			if (++writes % 2 === 0) throw new DOMException('no', name);
			return put.call(this, value);
		});
		expect(await problem(store.change(['1', '2'].map((id) => ({ ref: ref(id), set: { owned: false } }))))).toBe(expected);
		expect(await problem(store.put([item('1', { owned: false }), item('2', { owned: true })], before))).toBe(expected);
		expect(writes).toBe(4);
		failing.mockRestore();
		expect(await store.all()).toEqual(before);
	});
	it('keep what two tabs write at the same time, and tell the other tab', async () => {
		const factory = new IDBFactory();
		const [one, two] = [await opened(factory), await opened(factory)];
		const told = new Promise<void>((resolve) => two.watch(resolve));
		await Promise.all([one.change([{ ref: ref('1'), set: { owned: true } }]), two.change([{ ref: ref('1'), set: { obtained: false } }])]);
		expect(await one.all()).toMatchObject([{ owned: true, obtained: false }]);
		await told;
	});
	it('are not overwritten from a comparison that is no longer true', async () => {
		const factory = new IDBFactory();
		const [one, two] = [await opened(factory), await opened(factory)];
		const { records: seen } = await one.change([{ ref: ref('1'), set: { owned: true } }]);
		const { records: after } = await two.change([{ ref: ref('2'), set: { owned: true } }]);
		expect(await problem(one.put([item('1', { owned: false })], seen))).toBe('meanwhile');
		expect(await one.all()).toEqual(after);
	});
	it('are taken back only where they are still as they were left, also after another tab', async () => {
		const factory = new IDBFactory();
		const [one, two] = [await opened(factory), await opened(factory)];
		await one.change([{ ref: ref('1'), set: { owned: false, favorite: true } }]);
		const { steps } = await one.change(['1', '2', '3', '4'].map((id) => ({ ref: ref(id), set: { owned: true } })));
		expect(steps).toHaveLength(4);
		await two.change([{ ref: ref('2'), set: { owned: false } }, { ref: ref('3'), set: { owned: undefined } }, { ref: ref('4'), set: { obtained: true } }]);
		const { records, left } = await one.undo(steps);
		expect(left).toBe(2);
		// The first has its answer from before, the second that of the other tab, and of the last only the other question is left.
		expect(records).toMatchObject([
			{ type: 'item', id: '1', owned: false, favorite: true },
			{ type: 'item', id: '2', owned: false },
			{ type: 'item', id: '4', obtained: true }
		]);
		expect(records[2]).not.toHaveProperty('owned');
	});
	it('say what a step changed, and nothing about what was so already', async () => {
		const store = await opened(new IDBFactory());
		await store.change([{ ref: ref('1'), set: { owned: true } }]);
		const { steps } = await store.change([{ ref: ref('1'), set: { owned: true } }, { ref: ref('2'), set: { owned: true } }]);
		expect(steps).toEqual([{ ref: ref('2'), field: 'owned', from: undefined, to: true }]);
	});
	it('of an older version of the site are kept by the next one, which a tab with the older one does not hold up', async () => {
		const factory = new IDBFactory();
		const old = await opened(factory);
		const { records: before } = await old.change([{ ref: ref('1'), set: { owned: true } }]);
		const next = await opened(factory, [...STEPS, (db) => db.createObjectStore('more')]);
		expect(await next.all()).toEqual(before);
		// The older tab can no longer write, and says so.
		expect(await problem(old.change([{ ref: ref('1'), set: { owned: false } }]))).toBe('failed');
		expect(await problem(openRecords(factory))).toBe('newer');
		expect(await next.all()).toEqual(before);
	});
	it('are said to be impossible where the browser has no place for them', async () => {
		expect(await problem(openRecords(undefined))).toBe('unavailable');
		const forbidden = { open: () => { throw new DOMException('no', 'SecurityError'); } } as unknown as IDBFactory;
		expect(await problem(openRecords(forbidden))).toBe('unavailable');
	});
});
/** What every object store of this imitation writes with. */
async function writesOf(factory: IDBFactory): Promise<IDBObjectStore> {
	const db = await new Promise<IDBDatabase>((resolve) => {
		const request = factory.open(DATABASE);
		request.onsuccess = () => resolve(request.result);
	});
	const store = db.transaction('records').objectStore('records');
	db.close();
	return Object.getPrototypeOf(store) as IDBObjectStore;
}

describe('a backup', () => {
	const mine = [item('12', { owned: false, favorite: true }), item('3', { obtained: true }), { type: 'recipe' as const, id: '3', learned: true, changed: TUESDAY }];
	it('has typed IDs and what was noted, and brings back the same', () => {
		const text = writeBackup(mine, FRIDAY);
		expect(JSON.parse(text)).toEqual({
			format: 'crosslanders-space-records',
			version: 1,
			written: FRIDAY,
			records: [
				{ type: 'item', id: '3', obtained: true, changed: MONDAY },
				{ type: 'item', id: '12', owned: false, favorite: true, changed: MONDAY },
				{ type: 'recipe', id: '3', learned: true, changed: TUESDAY }
			]
		});
		const read = readBackup(text);
		expect(read).toMatchObject({ written: FRIDAY });
		expect('records' in read && merged([], read.records, new Map())).toHaveLength(3);
	});
	const file = (change: Record<string, unknown>) => JSON.stringify({ ...JSON.parse(writeBackup(mine, FRIDAY)), ...change });
	const record = (change: Record<string, unknown>) => file({ records: [{ type: 'item', id: '1', owned: true, changed: MONDAY }, { type: 'item', id: '3', owned: true, changed: MONDAY, ...change }] });
	it.each([
		['empty', ''],
		['not_json', '{"format":'],
		['not_ours', '[]'],
		['not_ours', '{"format":"something-else","version":1}'],
		['newer', file({ version: 2 })],
		['damaged', file({ version: 0 })],
		['damaged', file({ written: 'yesterday' })],
		['damaged', file({ records: {} })],
		['damaged', file({ more: 1 })],
		['damaged', record({ id: 3 })],
		['damaged', record({ id: '03' })],
		['damaged', record({ id: '1' })],
		['damaged', record({ type: 'constructor' })],
		['damaged', record({ owned: 'yes' })],
		['damaged', record({ owned: null })],
		['damaged', record({ owned: undefined })],
		['damaged', record({ favorite: false })],
		['damaged', record({ given3: false })],
		['damaged', record({ changed: '2030-01-07' })],
		['damaged', record({ name: 'x' })],
		['too_large', ' '.repeat(MAX_BYTES) + file({})]
	])('is refused as a whole if it is %s', (expected, text) => expect(readBackup(text)).toEqual({ problem: expected }));
	it('keeps an answer to a question that its type does not have (any more)', () => {
		const old = [item('3', { learned: true, unlocked: false })];
		const read = readBackup(writeBackup(old, FRIDAY));
		expect(read).toEqual({ records: old, written: FRIDAY });
		expect(merged([item('3', { owned: true })], old, new Map())).toEqual([item('3', { owned: true, learned: true, unlocked: false })]);
	});
	it('keeps which grades the library was given', () => {
		const given = [item('3', { given0: true, givenLunker: true })];
		expect(readBackup(writeBackup(given, FRIDAY))).toEqual({ records: given, written: FRIDAY });
		expect(merged([item('3', { given1: true })], given, new Map())).toEqual([item('3', { given0: true, given1: true, givenLunker: true })]);
		expect(givenIn(given[0])).toBe(2);
	});
	it('of an older version is read, step by step', () => {
		const older = JSON.stringify({ format: 'crosslanders-space-records', version: 1, saved: FRIDAY, have: ['1'] });
		const steps = {
			1: ({ format, saved, have }: Record<string, unknown>) => ({ format, saved, items: have }),
			2: ({ format, saved, items }: Record<string, unknown>) => ({ format, written: saved, records: (items as string[]).map((id) => item(id, { owned: true })) })
		};
		expect(readBackup(older, { version: 3, steps })).toEqual({ records: [item('1', { owned: true })], written: FRIDAY });
		expect(readBackup(older, { version: 3, steps: { 1: steps[1], 2: () => { throw new Error(); } } })).toEqual({ problem: 'damaged' });
	});
	it('says what it would change, answer by answer', () => {
		const here = [item('1', { owned: true, obtained: true }), item('2', { owned: false }), item('4', { favorite: true })];
		const theirs = [item('1', { owned: true, favorite: true }), item('2', { owned: true }, FRIDAY), item('3', { owned: false })];
		expect(compare(here, theirs)).toEqual({
			added: [{ ref: ref('1'), field: 'favorite', value: true }, { ref: ref('3'), field: 'owned', value: false }],
			same: 1,
			conflicts: [{ ref: ref('2'), field: 'owned', here: false, file: true, hereChanged: MONDAY, fileChanged: FRIDAY }],
			onlyHere: 2
		});
	});
	it('I03V-T: is not used while a difference has no choice, and then takes the chosen answers', () => {
		const here = [item('1', { owned: true, obtained: true }), item('2', { owned: false })];
		const theirs = [item('1', { owned: false }, FRIDAY), item('2', { owned: true }, FRIDAY)];
		const [first, second] = compare(here, theirs).conflicts.map(conflictKey) as [string, string];
		expect(merged(here, theirs, new Map())).toBeNull();
		expect(merged(here, theirs, new Map([[first, 'file']]))).toBeNull();
		expect(merged(here, theirs, new Map([[first, 'file'], [second, 'here']]))).toEqual([item('1', { owned: false, obtained: true }, FRIDAY)]);
	});
});

describe('what a reader has noted, among everything', () => {
	const things = thingsOf({
		language: 'en',
		categories: [{ kind: 'rarity', name: 'Plain' }, { kind: 'food', name: 'Soup' }],
		names: { item: [['1', [0], 'Reed'], ['2', [0, 1], 'Olda', 'ja'], ['3', []], ['4', [1], 'Bow']], recipe: [['1', [], 'Recipe: Reed']] },
		withheld: { item: ['5'], recipe: [] },
		emotes: ['4']
	});
	const mine = [
		item('1', { owned: true, favorite: true }),
		item('2', { owned: false, favorite: true }),
		item('4', { obtained: true, favorite: true }),
		item('99', { owned: true }),
		{ type: 'recipe' as const, id: '1', learned: true, changed: MONDAY }
	];
	const free: Choice = { type: null, category: null, state: null, favorite: false };
	const ids = (choice: Partial<Choice>, known: typeof things | null = things) => chosenOf(mine, known, { ...free, ...choice }).map((r) => `${r.type}:${r.id}`);

	it('I03V-T: nothing noted is counted apart and never found as no', () => {
		expect(answersOf(mine, 'owned', thingsWith(things, 'owned', free))).toEqual({ yes: 1, no: 1, none: 2 });
		expect(ids({ state: { axis: 'owned', answer: 'no' } })).toEqual(['item:2']);
		expect(ids({ state: { axis: 'owned', answer: 'none' } })).toEqual(['item:4']);
	});
	it('has the favourites that are owned, not owned, or not known to be either', () => {
		const answers = (['yes', 'no', 'none'] as const).map((answer) => ids({ favorite: true, state: { axis: 'owned', answer } }));
		expect(answers).toEqual([['item:1'], ['item:2'], ['item:4']]);
	});
	it('has a question only for things that it makes sense for', () => {
		expect(thingsWith(things, 'unlocked', free)).toEqual([ref('4')]);
		expect(ids({ state: { axis: 'unlocked', answer: 'none' } })).toEqual(['item:4']);
		expect(ids({ state: { axis: 'learned', answer: 'none' } })).toEqual([]);
	});
	it('can be narrowed by type and category, for the share as for the list', () => {
		expect(ids({ type: 'recipe' })).toEqual(['recipe:1']);
		expect(ids({ category: 0 })).toEqual(['item:1', 'item:2']);
		expect(answersOf(mine, 'owned', thingsWith(things, 'owned', { type: null, category: 1 }))).toEqual({ yes: 0, no: 1, none: 1 });
		expect(thingsWith(things, 'owned', { type: 'recipe', category: null })).toEqual([]);
	});
	it('I03V-T: has things that are gone, but not in the share, and does not guess without the names', () => {
		expect(ids({ state: 'gone' })).toEqual(['item:99']);
		expect(ids({ state: 'gone' }, null)).toEqual([]);
		expect(ids({}, null)).toHaveLength(5);
	});
	it('I03V-T: has what was said no to and what nothing is noted about in two lists, each thing in at most one', () => {
		const asked = [ref('3'), ref('1'), ref('2'), ref('4'), ref('2')];
		expect(openOf(mine, 'owned', asked)).toEqual({ no: [ref('2')], none: [ref('3'), ref('4')] });
		expect(openOf([], 'owned', asked)).toEqual({ no: [], none: [ref('3'), ref('1'), ref('2'), ref('4')] });
	});
	it('has things whose name is not shown, which are not gone, and in no share', () => {
		const five = item('5', { owned: true });
		expect(chosenOf([...mine, five], things, free)).toContain(five);
		expect(chosenOf([...mine, five], things, { ...free, state: 'gone' })).toEqual([item('99', { owned: true })]);
		expect(thingsWith(things, 'owned', free)).not.toContainEqual(ref('5'));
	});
	it('never has a share that is more than it is, nor one of nothing', () => {
		expect(shareOf({ yes: 1999, no: 0, none: 1 })).toBe(999);
		expect(shareOf({ yes: 1, no: 0, none: 4000 })).toBe(0);
		expect(shareOf({ yes: 0, no: 0, none: 0 })).toBeNull();
		// The same thing twice in a collection is one thing.
		expect(answersOf(mine, 'owned', [ref('1'), ref('1'), ref('3')])).toEqual({ yes: 1, no: 0, none: 1 });
	});
});

describe('the names of everything', () => {
	const names = (locale: Locale) => readNames(createMemorySource(patchy), locale);
	it('are in the language of the reader, else in English, else in the first that has one', async () => {
		const rowOf = async (locale: Locale) => (await names(locale)).names.item.find(([id]) => id === '2')!.slice(2);
		expect(await rowOf('de')).toEqual(['Flickenlaterne']);
		expect(await rowOf('ja')).toEqual(['Patchy Lantern', 'en']);
		expect(await rowOf('en')).toEqual(['Patchy Lantern']);
		// A recipe is called by what it makes.
		expect((await names('fr')).names.recipe.find(([id]) => id === '7')!.slice(2)).toEqual(['Patchy Lantern', 'en']);
	});
	it('have what has none in any language, with its categories', async () => {
		const { names: { item }, categories } = await names('en');
		const [, places, ...name] = item.find(([id]) => id === '1')!;
		expect(name).toEqual([]);
		expect(places.map((i) => categories[i])).toEqual([{ kind: 'series', label: 8 }, { kind: 'series', label: 9 }]);
	});
	it.each(LOCALES)('have only the number of what has a withheld name, or makes such a thing (%s)', async (locale) => {
		const withNames = {
			...patchy,
			entities: patchy.entities.map((e) => (e.id === '40' ? { ...sample.entities.find((s) => s.type === 'item' && s.id === '1')!, id: '40', nameWithheld: true as const } : e))
		} as WebProjection;
		const index = await readNames(createMemorySource(withNames), locale);
		expect(index.withheld).toEqual({ item: ['40'], recipe: ['43'] });
		expect(JSON.stringify({ ...index, withheld: null })).not.toMatch(/"4[03]"/);
	});
});
