/** What a page asks of the store, and what a reader gets when the store has no time for it. */
import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { entityPath } from '../../src/lib/contracts/links.ts';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import type { WebEntity, WebItem, WebProjection } from '../../src/lib/contracts/web.ts';
import { connectTo } from '../../src/lib/server/connect.ts';
import { readHealth } from '../../src/lib/server/health.ts';
import { createStoreReader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import type { ImportReport } from '../../tools/importer/import.ts';
import { approveRelease, loadRelease, publishRelease } from '../../tools/importer/store.ts';
import { listen, NATIVE, openDatabase, visitor, type TestDatabase } from '../fixtures/database.ts';
import { openPooler, type Pooler } from '../fixtures/pooler.ts';
import { memoryPages, visit } from '../fixtures/visit.ts';

let db: TestDatabase;
const THIRD = '900';
beforeAll(async () => {
	db = await openDatabase();
	/** One item more, so that three can stand beside each other. */
	const third = { ...sample.entities.find((e) => e.type === 'item' && e.id === '2')!, id: THIRD };
	const named = sample.texts.flatMap((t) => (t.ref.type === 'item' && t.ref.id === '2' && t.part === null ? [{ ...t, ref: { ...t.ref, id: THIRD } }] : []));
	const thing = (id: string) => ({ state: 'resolved' as const, ref: { type: 'item' as const, id } });
	// The first item is a plant that likes the second one.
	const plant: Partial<WebItem> = { plant: { highest: 3, likes: [{ tags: [{ role: 'all', state: 'resolved', label: 1 }], examples: [thing('2')] }] } };
	const entities = sample.entities.map((e): WebEntity => (e.type !== 'item' ? e : e.id === '1' ? { ...e, ...plant } : e));
	const projection: WebProjection = { ...sample, release: { gameVersion: '1.0' }, entities: [...entities, third], texts: [...sample.texts, ...named] };
	const projectedRecords: Record<string, number> = {};
	for (const { type } of [...projection.entities, ...projection.shops]) projectedRecords[type] = (projectedRecords[type] ?? 0) + 1;
	const sha256 = '1'.padStart(64, '0');
	const report = {
		status: 'accepted',
		fingerprint: sha256,
		manifest: { sha256, releaseKey: null, legacy: false, schemaVersion: 1, datasetRevision: 1, gameVersion: null },
		projectedRecords
	} as unknown as ImportReport;
	const { release } = await loadRelease(db, { report, projection });
	await approveRelease(db, release);
	await publishRelease(db, release, '0');
}, 60_000);
afterAll(() => db?.close());

/** The first quest of the sample is an errand. */
const page = (type: 'item' | 'quest' | 'character') => entityPath({ type, id: sample.entities.find((e) => e.type === type)!.id }, 'en', type === 'quest')!;
const ADDRESSES = [
	'/en',
	'/health',
	'/en/search?q=a',
	'/en/search?q=zzzzqq',
	'/en/items?q=a',
	'/en/items?q=zzzzqq',
	'/en/guide/quests?linked=quest',
	'/en/guide/crafting?q=zzzzqq',
	'/en/guide/people?q=a&by=liked',
	'/en/items/999999',
	`/en/items?compare=1,2,${THIRD}`,
	'/en/found',
	'/en/found?q=a&method=craft',
	'/en/found?category=rarity%3Asample-grade',
	'/en/names',
	// The first item, quest and person, and the item that has the most beside it.
	'/en/items/2',
	...(['item', 'quest', 'character'] as const).map(page),
	...VIEWS.filter((v) => v.entityId !== 'required').map((v) => `/en/${v.path}`)
];

/** Answers for the script, which has words of its own for a failure. */
const SCRIPTED = /\/(found|names)(\?|$)/;

/** One visit of a new server process. `stop`: the number of the statement that gets no answer, and all after it. */
async function count(address: string, stop = Infinity, pages = memoryPages().pages) {
	let connections = 0;
	let statements = 0;
	const reader = createStoreReader(async () => {
		connections++;
		const connection = visitor(db);
		return {
			close: connection.close,
			query: async <Row>(sql: string, parameters?: unknown[]) => {
				if (++statements >= stop) throw new Error('Query read timeout');
				return connection.query<Row>(sql, parameters);
			}
		};
	});
	const make = address === '/health' ? async () => Response.json(await readHealth(reader), { status: reader.failure ? 503 : 200 }) : undefined;
	const answer = await visit(address, reader, { pages, make });
	return { ...answer, connections, statements };
}

describe('a page', () => {
	it('uses one connection and few statements', async () => {
		const found: Record<string, number> = {};
		for (const address of ADDRESSES) {
			const { connections, statements } = await count(address);
			expect(connections, address).toBe(1);
			found[address] = statements;
		}
		expect(Object.entries(found).filter(([, statements]) => statements > 16)).toEqual([]);
	}, 60_000);

	it('says so when any of its statements gets no answer, and never that there is nothing', async () => {
		for (const address of ADDRESSES) {
			const { statements } = await count(address);
			for (let stop = 1; stop <= statements; stop++) {
				const { pages, kept } = memoryPages();
				const { status, html, tag, records } = await count(address, stop, pages);
				const at = `${address}, statement ${stop}`;
				expect(records, at).toMatchObject([{ failure: 'store_timeout' }]);
				expect([tag, kept.size], at).toEqual([null, 0]);
				// The home page has no data of its own. It is there, with a note.
				expect(status, at).toBe(address === '/en' ? 200 : 503);
				if (SCRIPTED.test(address)) expect(JSON.parse(html), at).toMatchObject({ message: 'no data', outage: 'failed' });
				else if (address !== '/health') expect(html, at).toContain('The game data cannot be reached right now.');
			}
		}
	}, 120_000);
});

describe.skipIf(NATIVE)('a pooler that has no connection left', () => {
	const limits = { turn: 400, all: 1_000 };
	let stop: () => Promise<unknown>;
	let pooler: Pooler;
	beforeAll(async () => {
		const listening = await listen(db);
		stop = listening.stop;
		pooler = await openPooler(listening.url);
	});
	afterAll(async () => {
		await pooler?.close();
		await stop?.();
	});
	// The limits are held against a clock that only the tests move. How fast this computer is does not matter.
	beforeEach(() => void vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] }));
	afterEach(() => void vi.useRealTimers());
	const pass = (milliseconds: number) => void vi.advanceTimersByTime(milliseconds);
	/** Until so many readers have sent a statement and wait for the connection. */
	async function waiting(wanted: number): Promise<void> {
		while (pooler.waiting() < wanted) await new Promise((resolve) => setImmediate(resolve));
	}
	const ask = (address: string) => visit(address, createStoreReader(connectTo(pooler.url, limits)));
	/** Somebody has the only one. */
	async function occupy() {
		const client = new pg.Client({ connectionString: pooler.url });
		await client.connect();
		await client.query('begin');
		return async () => {
			await client.query('rollback');
			await client.end();
		};
	}

	it('gets an answer to every reader in time, and serves the next ones', async () => {
		const free = await occupy();
		const start = Date.now();
		const all = Promise.all(Array.from({ length: 20 }, (_, i) => ask(['/en/items?q=a', page('item'), '/en/found'][i % 3]!)));
		await waiting(20);
		// All are told at the end of the first limit. Whoever needed more time would never get an answer here.
		pass(limits.turn);
		const answers = await all;
		expect(Date.now() - start).toBeLessThan(4_000);
		for (const { status, html, records } of answers) {
			expect(status).toBe(503);
			expect(html).toMatch(/The game data cannot be reached right now\.|"message":"no data"/);
			expect(records).toMatchObject([{ failure: 'store_timeout' }]);
		}
		await free();
		expect((await ask(page('item'))).status).toBe(200);
		// Every connection was ended before its answer. The pooler may still have to read that.
		await pooler.released();
		expect(pooler.clients()).toBe(0);
	}, 30_000);

	it('has them wait if it is free again soon', async () => {
		const free = await occupy();
		const answer = ask(page('item'));
		await waiting(1);
		pass(100);
		await free();
		expect((await answer).status).toBe(200);
	}, 30_000);

	it('has no more time for many slow statements than for one', async () => {
		const connection = await connectTo(pooler.url, limits)();
		const start = Date.now();
		await connection.query('begin');
		await expect(
			(async () => {
				for (let i = 0; i < 40; i++) {
					await connection.query('select 1');
					pass(100);
				}
			})()
		).rejects.toThrow('Query read timeout');
		expect(Date.now() - start).toBeLessThan(3_000);
		await connection.close();
	}, 30_000);

	it('sends nothing once the time is up, however fast the answer would be, and still ends the transaction', async () => {
		await pooler.released();
		const { abandoned } = pooler;
		const connection = await connectTo(pooler.url, limits)();
		await connection.query('begin');
		pass(limits.all + 50);
		for (let i = 0; i < 200; i++) await expect(connection.query('select 1')).rejects.toThrow('Query read timeout');
		await connection.close();
		await pooler.released();
		expect(pooler.abandoned).toBe(abandoned);
		expect((await ask(page('item'))).status).toBe(200);
	}, 30_000);
});
