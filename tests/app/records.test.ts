import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compare, conflictKey, MAX_BYTES, merged, readBackup, writeBackup } from '../../src/lib/records/backup.ts';
import { changed, type OwnRecord } from '../../src/lib/records/model.ts';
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
		expect(await store.change([{ ref: ref('7'), set: { owned: undefined } }])).toEqual([]);
		expect(await store.all()).toEqual([]);
	});
	it.each([
		['QuotaExceededError', 'full'],
		['UnknownError', 'failed']
	])('stay as they were, all of them, if one of many cannot be written (%s)', async (name, expected) => {
		const factory = new IDBFactory();
		const store = await opened(factory);
		const before = await store.change([{ ref: ref('1'), set: { owned: true } }], MONDAY);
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
		const seen = await one.change([{ ref: ref('1'), set: { owned: true } }]);
		const after = await two.change([{ ref: ref('2'), set: { owned: true } }]);
		expect(await problem(one.put([item('1', { owned: false })], seen))).toBe('meanwhile');
		expect(await one.all()).toEqual(after);
	});
	it('of an older version of the site are kept by the next one, which a tab with the older one does not hold up', async () => {
		const factory = new IDBFactory();
		const old = await opened(factory);
		const before = await old.change([{ ref: ref('1'), set: { owned: true } }]);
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
		['damaged', record({ learned: true })],
		['damaged', record({ favorite: false })],
		['damaged', record({ changed: '2030-01-07' })],
		['damaged', record({ name: 'x' })],
		['too_large', ' '.repeat(MAX_BYTES) + file({})]
	])('is refused as a whole if it is %s', (expected, text) => expect(readBackup(text)).toEqual({ problem: expected }));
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
