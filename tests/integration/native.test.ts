/** What only a server can answer: PGlite has one connection, another planner and no logins. */
import pg from 'pg';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { EntityRef, Target, TextRow, WebEntity, WebItem, WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import { SEARCH_TYPES } from '../../src/lib/search-address.ts';
import { connectTo } from '../../src/lib/server/connect.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { readQuests } from '../../src/lib/server/read-model/quest-list.ts';
import { readPage } from '../../src/lib/server/read-model/read.ts';
import { createStoreReader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import type { PageSource, SourceUnavailable } from '../../src/lib/server/read-model/source.ts';
import type { ImportReport } from '../../tools/importer/import.ts';
import {
	approveRelease,
	loadRelease,
	publishRelease,
	readPointer,
	withdrawRelease,
	type Database
} from '../../tools/importer/store.ts';
import { openPooler, type Pooler } from '../fixtures/pooler.ts';
import { whole as record } from '../fixtures/withdrawn.ts';
import { liftWithdrawal, withdrawRecord } from '../../tools/importer/withdrawals.ts';
import { connectAs, emptyDatabase, loginFor, NATIVE, openDatabase, type Role, type TestDatabase } from '../fixtures/database.ts';

const connectAsClient = async (connectionString: string) => {
	const client = new pg.Client({ connectionString });
	await client.connect();
	return client;
};

let count = 0;
/** What a load takes. Each call is another release, also of the same projection. */
function input(projection: WebProjection) {
	const projectedRecords: Record<string, number> = {};
	for (const { type } of [...projection.entities, ...projection.shops])
		projectedRecords[type] = (projectedRecords[type] ?? 0) + 1;
	const sha256 = String(++count).padStart(64, '0');
	const report = {
		status: 'accepted',
		fingerprint: sha256,
		manifest: { sha256, releaseKey: null, legacy: false, schemaVersion: 1, datasetRevision: 1, gameVersion: null },
		projectedRecords
	} as unknown as ImportReport;
	return { report, projection };
}
/** Two releases that differ in every text. */
const version = (gameVersion: string): WebProjection => ({
	...sample,
	release: { gameVersion },
	texts: sample.texts.map((t) => ({ ...t, text: `${gameVersion} ${t.text}` }))
});

const view = (id: string) => VIEWS.find((v) => v.id === id)!;
const read = (source: PageSource) => readPage(source, view('G05'), '3', 'en');

describe.skipIf(!NATIVE)('with parallel connections (needs a server in TEST_POSTGRES)', () => {
	let db: TestDatabase;
	let visitor: string;
	const open: TestDatabase[] = [];
	const session = async (role: Role | null) => {
		const connection = await connectAs(db, role);
		open.push(connection);
		return connection;
	};
	beforeAll(async () => {
		db = await openDatabase();
		visitor = await loginFor(db, 'anon');
	}, 60_000);
	beforeEach(() => emptyDatabase(db));
	afterEach(async () => {
		// Also what a failed test left waiting for a lock.
		await db.exec(`select pg_terminate_backend(pid) from pg_stat_activity
			where datname = current_database() and pid <> pg_backend_pid()`);
		for (const connection of open.splice(0)) await connection.close().catch(() => {});
	});
	afterAll(() => db?.close());

	/** Until so many connections wait for a lock, so that the order of a test never depends on time. */
	async function waiting(wanted: number): Promise<void> {
		let n = 0;
		for (let tries = 0; tries < 200; tries++) {
			const { rows } = await db.query<{ n: number }>(
				`select count(*)::integer as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`
			);
			n = rows[0]!.n;
			if (n === wanted) return;
			await sleep(50);
		}
		throw new Error(`${n} connections wait for a lock, not ${wanted}`);
	}
	/** Loaded and approved, not published. */
	async function approved(...versions: string[]): Promise<string[]> {
		const importer = await session('space_importer');
		const operator = await session('space_operator');
		const releases: string[] = [];
		for (const v of versions) {
			const { release } = await loadRelease(importer, input(version(v)));
			await approveRelease(operator, release);
			releases.push(release);
		}
		return releases;
	}
	const outcome = async <T>(tasks: Promise<T>[]) => {
		const results = await Promise.allSettled(tasks);
		return {
			won: results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])),
			lost: results.flatMap((r) => (r.status === 'rejected' ? [r.reason.code ?? String(r.reason)] : []))
		};
	};
	/** A reader over the driver and the login of the website. `between` runs ahead of each statement. */
	const reader = (between: (sql: string) => void | Promise<void> = () => {}) =>
		createStoreReader(async () => {
			const connection = await connectTo(visitor)();
			return {
				close: connection.close,
				query: async <Row>(sql: string, parameters?: unknown[]) => {
					await between(sql);
					return connection.query<Row>(sql, parameters);
				}
			};
		});
	const page = async (between?: (sql: string) => void | Promise<void>) => {
		const own = reader(between);
		try {
			return await own.read(async (source) => ({ version: source.release!.gameVersion, page: await read(source) }));
		} catch (error) {
			return (error as SourceUnavailable).outage;
		} finally {
			await own.close();
		}
	};
	const expected = async (v: string) => ({ version: v, page: await read(createMemorySource(version(v))) });

	it('the server is of the major version of the hosted one, and the logins have no rights of their own', async () => {
		const { rows } = await db.query<{ version: string }>('select version()');
		expect(rows[0]!.version).toMatch(/^PostgreSQL 17\./);
		for (const role of ['anon', 'space_importer', 'space_operator'] as const) {
			const own = await session(role);
			expect(
				(
					await own.query(
						`select current_user::text as role, session_user::text as login, rolsuper, rolbypassrls
						from pg_roles where rolname = session_user`
					)
				).rows
			).toEqual([{ role, login: `login_${role}`, rolsuper: false, rolbypassrls: false }]);
			await own.exec('reset role');
			await expect(own.query('select from game.entity')).rejects.toMatchObject({ code: '42501' });
		}
	});

	describe('two loads', () => {
		it('of different releases: one wins, the other is refused and can be repeated', async () => {
			const importers = [await session('space_importer'), await session('space_importer')];
			const inputs = [input(version('1.0')), input(version('1.1'))];
			// Both are held where they move their rows. By then both have read the pointer.
			const holder = await session(null);
			await holder.exec('begin; lock table staging.row in share update exclusive mode');
			const loads = outcome(importers.map((importer, i) => loadRelease(importer, inputs[i]!)));
			await waiting(2);
			await holder.exec('commit');
			const { won, lost } = await loads;
			expect(lost).toEqual(['generation_conflict']);
			expect(won).toMatchObject([{ outcome: 'activated', generation: '1' }]);
			expect(await readPointer(db, 'preview')).toEqual({ release: won[0]!.release, generation: '1' });
			// Both were checked completely, and nothing is left behind.
			expect((await db.query('select state, attempt from ops.release')).rows).toEqual([
				{ state: 'ready', attempt: 1 },
				{ state: 'ready', attempt: 1 }
			]);
			expect((await db.query('select from staging.row')).rows).toEqual([]);
			const again = await Promise.all(inputs.map((i) => loadRelease(db, i).then((r) => r.outcome)));
			expect(again.sort()).toEqual(['activated', 'unchanged']);
		}, 60_000);

		it('of the same release: the second waits for the first to begin, and shuts it out', async () => {
			const [one, two] = [await session('space_importer'), await session('space_importer')];
			const same = input(version('1.0'));
			let second: ReturnType<typeof loadRelease> | undefined;
			const first: Database = {
				query: async <Row>(sql: string, parameters?: unknown[]) => {
					if (!sql.includes('begin_release')) return one.query<Row>(sql, parameters);
					await one.exec('begin');
					const begun = await one.query<Row>(sql, parameters);
					second = loadRelease(two, same);
					second.catch(() => {});
					await waiting(1);
					await one.exec('commit');
					await second;
					return begun;
				}
			};
			await expect(loadRelease(first, same)).rejects.toMatchObject({ code: 'attempt_is_over' });
			expect(await second).toMatchObject({ outcome: 'activated', generation: '1' });
			expect((await db.query('select state, attempt from ops.release')).rows).toEqual([{ state: 'ready', attempt: 2 }]);
		}, 60_000);
	});

	describe('two switches', () => {
		it('from the same generation: one wins, the other is refused', async () => {
			const releases = await approved('1.0', '1.1');
			const operators = [await session('space_operator'), await session('space_operator')];
			const holder = await session(null);
			await holder.exec(`begin; select from ops.active_release where channel = 'public' for update`);
			const switches = outcome(
				operators.map(async (operator, i) => ({ generation: await publishRelease(operator, releases[i]!, '0'), release: releases[i] }))
			);
			await waiting(2);
			await holder.exec('commit');
			const { won, lost } = await switches;
			expect(lost).toEqual(['generation_conflict']);
			expect(won).toEqual([{ generation: '1', release: expect.any(String) }]);
			expect(await readPointer(db, 'public')).toEqual({ release: won[0]!.release, generation: '1' });
			expect((await db.query(`select count(*)::integer as n from ops.release where published_at is not null`)).rows).toEqual([{ n: 1 }]);
		}, 60_000);

		it('a release that is being withdrawn cannot be published, and one that is being published can be withdrawn', async () => {
			const [old, next] = await approved('1.0', '1.1');
			const [one, two] = [await session('space_operator'), await session('space_operator')];
			await one.exec('begin');
			await withdrawRelease(one, old!, 'rights');
			const late = outcome([publishRelease(two, old!, '0')]);
			await waiting(1);
			await one.exec('commit');
			expect(await late).toEqual({ won: [], lost: ['release_withdrawn'] });
			expect(await readPointer(db, 'public')).toEqual({ release: null, generation: '0' });

			await one.exec('begin');
			await publishRelease(one, next!, '0');
			const withdrawn = outcome([withdrawRelease(two, next!, 'rights')]);
			await waiting(1);
			await one.exec('commit');
			expect(await withdrawn).toEqual({ won: [undefined], lost: [] });
			expect(await readPointer(db, 'public')).toEqual({ release: null, generation: '2' });
			expect(await page()).toBe('withdrawn');
		}, 60_000);
	});

	describe('a record that is withdrawn while a release is loaded', () => {
		const marked = async () =>
			(await db.query<{ release: string }>(`select release_id::text as release from game.entity where withdrawn order by release_id`)).rows.map((r) => r.release);

		it('is withdrawn in the new release too, whichever of the two is finished first', async () => {
			const [old] = await approved('1.0');
			const [importer, operator] = [await session('space_importer'), await session('space_operator')];
			await operator.exec('begin');
			const number = await withdrawRecord(operator, record('item', '1'), 'a test');
			const late = loadRelease(importer, input(version('1.1')));
			late.catch(() => {});
			await waiting(1);
			await operator.exec('commit');
			const second = (await late).release;
			expect(await marked()).toEqual([old, second]);
			await liftWithdrawal(operator, number, 'a test');
			expect(await marked()).toEqual([]);

			let withdrawal: Promise<string> | undefined;
			const loading: Database = {
				query: async <Row>(sql: string, parameters?: unknown[]) => {
					if (!sql.includes('promote_release')) return importer.query<Row>(sql, parameters);
					await importer.exec('begin');
					const done = await importer.query<Row>(sql, parameters);
					withdrawal = withdrawRecord(operator, record('item', '1'), 'a test');
					withdrawal.catch(() => {});
					await waiting(1);
					await importer.exec('commit');
					await withdrawal;
					return done;
				}
			};
			const third = (await loadRelease(loading, input(version('1.2')))).release;
			expect(await marked()).toEqual([old, second, third]);
		}, 60_000);
	});

	describe('a visitor', () => {
		it('gets a page of one release, wherever another connection publishes the next one', async () => {
			const [before, after] = [await expected('1.0'), await expected('1.1')];
			const seen = new Set<unknown>();
			let steps = 1;
			for (let step = 0; step <= steps; step++) {
				await emptyDatabase(db);
				const [old, next] = await approved('1.0', '1.1');
				const operator = await session('space_operator');
				await publishRelease(operator, old!, '0');
				let n = 0;
				const found = await page(async () => {
					if (n++ === step) await publishRelease(operator, next!, '1');
				});
				steps = Math.max(steps, n);
				expect(found).toEqual((found as typeof before).version === '1.0' ? before : after);
				seen.add((found as typeof before).version);
			}
			expect(steps).toBeGreaterThan(5);
			expect([...seen].sort()).toEqual(['1.0', '1.1']);
		}, 120_000);

		it('gets nothing of a release that another connection withdraws, at any moment of the request', async () => {
			for (let step = 0; ; step++) {
				await emptyDatabase(db);
				const [release] = await approved('1.0');
				const operator = await session('space_operator');
				await publishRelease(operator, release!, '0');
				let n = 0;
				const found = await page(async () => {
					if (n++ === step) await withdrawRelease(operator, release!, 'rights');
				});
				if (n <= step) {
					expect(step).toBeGreaterThan(5);
					expect(found).toEqual(await expected('1.0'));
					break;
				}
				expect(found, String(step)).toBe('withdrawn');
			}
		}, 120_000);

		it('does not wait for a switch or a withdrawal that is not finished, and does not see it', async () => {
			const [old, next] = await approved('1.0', '1.1');
			const operator = await session('space_operator');
			await publishRelease(operator, old!, '0');
			await operator.exec('begin');
			await publishRelease(operator, next!, '1');
			expect(await page()).toEqual(await expected('1.0'));
			await operator.exec('commit');
			expect(await page()).toEqual(await expected('1.1'));
			await operator.exec('begin');
			await withdrawRelease(operator, next!, 'rights');
			expect(await page()).toEqual(await expected('1.1'));
			await operator.exec('commit');
			expect(await page()).toBe('withdrawn');
		}, 60_000);

		it('sees one release in one statement, also when it is switched while the statement runs', async () => {
			const [old, next] = await approved('1.0', '1.1');
			const [operator, holder, anon] = [await session('space_operator'), await session(null), await session('anon')];
			await publishRelease(operator, old!, '0');
			const ask = () =>
				anon.query(`select game.visible_release()::text as before, pg_advisory_xact_lock(7)::text as lock,
					game.visible_release()::text as after, (select game_version from game.release) as version`);
			await holder.exec('select pg_advisory_lock(7)');
			const running = outcome([ask()]);
			await waiting(1);
			await publishRelease(operator, next!, '1');
			await holder.exec('select pg_advisory_unlock(7)');
			const { won, lost } = await running;
			expect(lost).toEqual([]);
			expect(won[0]!.rows).toMatchObject([{ before: old, after: old, version: '1.0' }]);
			expect((await ask()).rows).toMatchObject([{ before: next, after: next, version: '1.1' }]);
		}, 60_000);

		it('gets a failure when the server ends the connection', async () => {
			const [release] = await approved('1.0');
			await publishRelease(await session('space_operator'), release!, '0');
			let n = 0;
			expect(
				await page(async () => {
					if (n++ === 4)
						await db.exec(`select pg_terminate_backend(pid) from pg_stat_activity
							where datname = current_database() and usename = 'login_anon'`);
				})
			).toBe('failed');
			expect(n).toBeGreaterThan(4);
		}, 60_000);

		it('is held by row security to the published release, while others see more at the same time', async () => {
			const names = async (schemas: string) =>
				(
					await db.query<{ name: string }>(
						`select format('%I.%I', schemaname, tablename) as name from pg_tables where schemaname = any ($1) order by 1`,
						[schemas.split(' ')]
					)
				).rows.map((r) => r.name);
			const game = await names('game');
			const [old, next] = await approved('1.0', '1.1');
			const [anon, other, importer, operator] = [
				await session('anon'),
				await session('anon'),
				await session('space_importer'),
				await session('space_operator')
			];
			const releases = async (connection: TestDatabase, table: string) =>
				(
					await connection.query<{ id: string }>(`select distinct release_id::text as id from ${table} order by 1`)
				).rows.map((r) => r.id);
			const both = [old!, next!].sort();
			for (const table of game) {
				expect(await releases(anon, table), table).toEqual([]);
				expect(await releases(importer, table), table).toEqual(both);
			}
			await publishRelease(operator, old!, '0');
			// An open transaction has no older view either.
			await other.exec('begin transaction isolation level read committed read only');
			for (const table of game) {
				for (const visitor of [anon, other]) expect(await releases(visitor, table), table).toEqual([old]);
				expect((await anon.query(`select from ${table} where release_id = $1`, [next])).rows, table).toEqual([]);
				expect(await releases(operator, table), table).toEqual(both);
			}
			for (const sql of [
				...(await names('ops staging')).map((table) => `select from ${table}`),
				...game.flatMap((table) => [`delete from ${table}`, `insert into ${table} default values`, `truncate ${table}`]),
				`select ops.publish_release(${next}, 1)`,
				'set role space_operator',
				'set role space_importer',
				'set session authorization postgres'
			])
				await expect(anon.query(sql), sql).rejects.toMatchObject({ code: '42501' });
			await withdrawRelease(operator, old!, 'rights');
			for (const table of game) for (const visitor of [anon, other]) expect(await releases(visitor, table), table).toEqual([]);
		}, 60_000);
	});
});

describe.skipIf(!NATIVE)('behind a pooler in transaction mode (needs a server in TEST_POSTGRES)', () => {
	let db: TestDatabase;
	let pooler: Pooler;
	let before: unknown;
	const page = async (between: (n: number) => void = () => {}) => {
		let n = 0;
		const reader = createStoreReader(async () => {
			const connection = await connectTo(pooler.url)();
			return {
				close: connection.close,
				query: async <Row>(sql: string, parameters?: unknown[]) => {
					between(n++);
					return connection.query<Row>(sql, parameters);
				}
			};
		});
		try {
			return await reader.read(read);
		} finally {
			await reader.close();
		}
	};
	/** What the next one finds on the connection of the server. */
	async function state(): Promise<unknown> {
		const next = await connectTo(pooler.url)();
		try {
			const { rows } = await next.query(
				`select pg_backend_pid() as pid, current_user::text as role, session_user::text as login,
					(select jsonb_object_agg(name, setting) from pg_settings) as settings,
					(select count(*)::integer from pg_prepared_statements) as prepared,
					(select count(*)::integer from pg_cursors where name <> '') as cursors,
					(select count(*)::integer from pg_locks where pid = pg_backend_pid() and locktype = 'advisory') as locks`
			);
			return rows[0];
		} finally {
			await next.close();
		}
	}
	const clean = async () => {
		expect(await state()).toEqual(before);
		expect(pooler).toMatchObject({ abandoned: 0, prepared: [] });
	};

	beforeAll(async () => {
		db = await openDatabase();
		const { release } = await loadRelease(db, input(version('1.0')));
		await approveRelease(db, release);
		await publishRelease(db, release, '0');
	}, 60_000);
	beforeEach(async () => {
		pooler = await openPooler(await loginFor(db, 'anon'));
		before = await state();
	});
	afterEach(() => pooler?.close());
	afterAll(() => db?.close());

	it('a request leaves no role, setting or prepared statement behind', async () => {
		expect(before).toMatchObject({ role: 'login_anon', login: 'login_anon', prepared: 0, settings: { statement_timeout: '0' } });
		expect(await page()).toEqual(await read(createMemorySource(version('1.0'))));
		await clean();
	}, 30_000);

	it('neither does one that ends in an error', async () => {
		for (const step of [1, 2, 4]) {
			const failing = page((n) => {
				if (n === step) throw new Error('given up');
			});
			await expect(failing, String(step)).rejects.toMatchObject({ outage: 'failed' });
			await clean();
		}
		// An error of the server leaves a transaction that only its end can clean up.
		const connection = await connectTo(pooler.url)();
		await connection.query('begin transaction isolation level read committed read only');
		await connection.query(`select set_config('role', 'anon', true), set_config('statement_timeout', '9000', true)`);
		await expect(connection.query('select 1 / 0')).rejects.toMatchObject({ code: '22012' });
		await connection.close();
		await clean();
	}, 30_000);

	it('requests at the same time take turns on one connection and get their own answers', async () => {
		const wanted = await read(createMemorySource(version('1.0')));
		const turns = pooler.turns;
		for (const found of await Promise.all(Array.from({ length: 4 }, () => page()))) expect(found).toEqual(wanted);
		expect(pooler.turns - turns).toBeGreaterThanOrEqual(4);
		await clean();
	}, 30_000);

	it('the pooler of this test notices what it is there for', async () => {
		const careless = await connectAsClient(pooler.url);
		await careless.query({ name: 'kept', text: 'select 1' });
		await careless.query(`set statement_timeout = '9s'`);
		expect(await state()).not.toEqual(before);
		expect(pooler.prepared).toEqual(['kept']);
		await careless.query('begin');
		await careless.end();
		await state();
		expect(pooler.abandoned).toBe(1);
	}, 30_000);
});

const none = { state: 'not_given' } as const;
const to = (type: EntityRef['type'], id: number): Target => ({ state: 'resolved', ref: { type, id: String(id) } });
const many = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
const ITEMS = 4000;
const QUESTS = 1500;
const RECIPES = 1000;
const PEOPLE = 300;
/** So many quests aim at the first person, and none of them is given by that person. */
const AIMED = 400;
const aim = (i: number): WebQuest['objectives'][number] => ({
	...sample.entities.find((e): e is WebQuest => e.type === 'quest' && e.objectives.length > 0)!.objectives[0]!,
	target: to('character', 20_000 + (i % PEOPLE && i < AIMED + 2 ? 0 : 1 + (i % (PEOPLE - 1)))),
	targetTags: null,
	targetMatches: null,
	hintArgs: null,
	things: null,
	numbers: null
});

/** An invented release of the size of a whole game. The first item is used by every quest. */
function whole(gameVersion: string): WebProjection {
	const uses = many(QUESTS, (i): WebItem['uses'][number] => ({
		use: 'quest',
		match: 'item',
		target: to('quest', 10_000 + i),
		merchant: none,
		quantity: none,
		purchaseQuantity: none,
		preference: 'not_given'
	}));
	const entities: WebEntity[] = [
		...many(ITEMS, (i): WebItem => ({
			type: 'item',
			id: String(1 + i),
			maxStack: none,
			classification: [{ kind: 'rarity', label: { state: 'resolved', label: 1 + (i % 5) } }],
			acquisition: [],
			sell: [],
			uses: i === 0 ? uses : [uses[i % QUESTS]!]
		})),
		...many(QUESTS, (i): WebQuest => ({
			type: 'quest',
			id: String(10_000 + i),
			questKind: i % 3 ? 'errand' : 'campaign',
			giver: to('character', 20_000 + (i % PEOPLE)),
			acceptCondition: 'unknown',
			repeatRule: 'unknown',
			errandGroup: null,
			objectives: [aim(i)],
			completionRequires: null,
			progressions: [],
			rewards: []
		})),
		...many(PEOPLE, (i): WebEntity => ({ type: 'character', id: String(20_000 + i), giftAccept: null, gifts: null, progressions: [] })),
		...many(RECIPES, (i): WebEntity => ({ type: 'recipe', id: String(30_000 + i), output: to('item', 1 + i), outputQuantity: none, options: [] }))
	];
	const WORDS = ['Moss', 'Lamp', 'Reed', 'Straw', 'Oak', 'Clay', 'Bell'];
	const texts = entities.flatMap(({ type, id }, i): TextRow[] => {
		if (type === 'recipe') return [];
		const ref = { type, id };
		const name = `${WORDS[i % 7]} ${WORDS[(i >> 3) % 7]} ${i}`;
		return [
			...(['en', 'ja', 'de', 'fr'] as const).map((locale) => ({ ref, part: null, field: 'name' as const, locale, text: `${name} ${locale}` })),
			{ ref, part: null, field: 'description' as const, locale: 'en' as const, text: 'Invented words about it. '.repeat(4) }
		];
	});
	return {
		release: { gameVersion },
		entities,
		shops: [],
		texts,
		templates: [],
		labels: many(5, (i) => ({ label: 1 + i, locale: 'en' as const, text: `Rarity ${1 + i}` })),
		kinds: [],
		textStates: []
	};
}

type Plan = { 'Node Type': string; 'Relation Name'?: string; 'Index Name'?: string; Plans?: Plan[] };
const nodes = (plan: Plan): Plan[] => [plan, ...(plan.Plans ?? []).flatMap(nodes)];

describe.skipIf(!NATIVE)('a large release (needs a server in TEST_POSTGRES)', () => {
	let db: TestDatabase;
	beforeAll(async () => {
		db = await openDatabase('plain_owner');
		const importer = await connectAs(db, 'space_importer');
		const operator = await connectAs(db, 'space_operator');
		// Kept releases lie beside the one that is read.
		for (const v of ['1.0', '1.1', '1.2']) {
			const { release } = await loadRelease(importer, input(whole(v)));
			await approveRelease(operator, release);
			await publishRelease(operator, release, (await readPointer(operator, 'public')).generation);
		}
		await importer.close();
		await operator.close();
	}, 300_000);
	afterAll(() => db?.close());

	it('has statistics from its load, made by an owner that is no superuser for a login that is not the owner', async () => {
		const { rows: owners } = await db.query(
			`select distinct r.rolname, r.rolsuper from pg_class c join pg_roles r on r.oid = c.relowner
			where c.relnamespace = 'game'::regnamespace and c.relkind = 'r'`
		);
		expect(owners).toEqual([{ rolname: 'plain_owner', rolsuper: false }]);
		for (const table of ['entity', 'localized_text', 'search_entry', 'label', 'reference']) {
			const { rows } = await db.query<{ known: number; there: number; columns: number }>(
				`select (select reltuples::integer from pg_class where oid = 'game.${table}'::regclass) as known,
					(select count(*)::integer from game.${table}) as there,
					(select count(*)::integer from pg_stats where schemaname = 'game' and tablename = '${table}') as columns`
			);
			const [{ known, there, columns }] = rows as [{ known: number; there: number; columns: number }];
			expect(there, table).toBeGreaterThan(0);
			expect(Math.abs(known - there) / there, table).toBeLessThan(0.05);
			expect(columns, table).toBeGreaterThan(3);
		}
	});

	/** The plans of all statements of a request, as the login of the website gets them. */
	async function plans(use: (source: PageSource) => Promise<unknown>): Promise<Plan[]> {
		const url = await loginFor(db, 'anon');
		const found: Plan[] = [];
		const reader = createStoreReader(async () => {
			const connection = await connectTo(url)();
			return {
				close: connection.close,
				query: async <Row>(sql: string, parameters?: unknown[]) => {
					if (/\bgame\.(entity|search_entry|localized_text|reference)\b/.test(sql)) {
						const { rows } = await connection.query<{ 'QUERY PLAN': [{ Plan: Plan }] }>(`explain (format json) ${sql}`, parameters);
						found.push(...nodes(rows[0]!['QUERY PLAN'][0].Plan));
					}
					return connection.query<Row>(sql, parameters);
				}
			};
		});
		try {
			await reader.read(use);
		} finally {
			await reader.close();
		}
		return found;
	}
	const LARGE = ['entity', 'search_entry', 'localized_text', 'reference'];
	const wholeTables = (found: Plan[]) =>
		found.filter((n) => n['Node Type'].includes('Seq Scan') && LARGE.includes(n['Relation Name']!)).map((n) => n['Relation Name']);
	/** For the log of a failure: nobody can ask the server afterwards. */
	const outline = (found: Plan[]) =>
		found.flatMap((n) => (n['Relation Name'] || n['Index Name'] ? [`${n['Node Type']} ${n['Relation Name'] ?? ''} ${n['Index Name'] ?? ''}`] : [])).join('; ');
	const indexes = (found: Plan[]) => new Set(found.flatMap((n) => n['Index Name'] ?? []));

	it('is searched through indexes', async () => {
		for (const locale of ['de', 'ko'] as const) {
			const found = await plans(async ({ search }) => {
				const query = { types: SEARCH_TYPES, text: 'lamp', categories: [], method: null, locale, offset: 0, limit: 50 };
				expect((await search.find(query)).total).toBeGreaterThan(1000);
			});
			expect(wholeTables(found), outline(found)).toEqual([]);
			// In the order of the entities, with all that is compared.
			expect(indexes(found)).toContain('search_entry_by_entity');
		}
	}, 60_000);

	it('finds what names a thing through an index, for the most named one too', async () => {
		const found = await plans(async (source) => {
			const page = await readPage(source, view('G05'), '20000', 'de');
			expect(page).toMatchObject({ entity: { backlinks: [{ kind: 'quest', total: AIMED }] } });
			await readPage(source, view('I02V'), '1', 'de');
			await readPage(source, view('G03'), '10001', 'de');
		});
		expect(wholeTables(found), outline(found)).toEqual([]);
		expect(indexes(found)).toContain('reference_target');
	}, 60_000);

	it('gives its largest pages through indexes', async () => {
		const pages = [
			['I02V', (source: PageSource) => readPage(source, view('I02V'), '1', 'de')],
			['G02', (source: PageSource) => readQuests(source, { kind: null, giver: null, linked: null, ignored: false }, 'de', 1)]
		] as const;
		for (const [id, read] of pages) {
			const found = await plans(async (source) => expect(await read(source)).toBeTruthy());
			expect(found.length, id).toBeGreaterThan(0);
			expect(wholeTables(found), outline(found)).toEqual([]);
			expect([...indexes(found)].filter((name) => /^(entity|localized_text)_/.test(name)), id).not.toEqual([]);
		}
	}, 60_000);

	it('is read through indexes too while something is withdrawn', async () => {
		const operator = await connectAs(db, 'space_operator');
		const numbers = [await withdrawRecord(operator, record('item', '2'), 'a test'), await withdrawRecord(operator, record('character', '20001'), 'a test')];
		numbers.push(await withdrawRecord(operator, { ref: { type: 'quest', id: '10003' }, field: 'name', part: null }, 'a test'));
		try {
			const reads: [string, (source: PageSource) => Promise<unknown>][] = [
				['item', (source) => readPage(source, view('I02V'), '1', 'de')],
				['person', (source) => readPage(source, view('G05'), '20000', 'de')],
				['quests', (source) => readQuests(source, { kind: null, giver: null, linked: null, ignored: false }, 'de', 1)],
				['search', ({ search }) => search.find({ types: SEARCH_TYPES, text: 'lamp', categories: [], method: null, locale: 'de', offset: 0, limit: 50 })],
				['withdrawn', (source) => source.notShown({ type: 'item', id: '2' })]
			];
			for (const [id, read] of reads) {
				const found = await plans(async (source) => expect(await read(source)).toBeTruthy());
				expect(wholeTables(found), `${id}: ${outline(found)}`).toEqual([]);
			}
		} finally {
			for (const number of numbers) await liftWithdrawal(operator, number, 'a test');
			await operator.close();
		}
	}, 60_000);
});
