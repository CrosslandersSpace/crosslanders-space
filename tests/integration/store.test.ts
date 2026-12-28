import { readdir, readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import * as web from '../../src/lib/contracts/web.ts';
import { sampleGuidance } from '../../src/lib/server/read-model/sample-guidance.ts';
import { REFERENCE_KINDS, referencesOf } from '../../src/lib/contracts/references.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { searchKey } from '../../tools/importer/search-key.ts';
import {
	approveRelease,
	loadRelease,
	publishRelease,
	readPointer,
	rollbackRelease,
	searchRows,
	withdrawRelease,
	type Database
} from '../../tools/importer/store.ts';
import { as, asOwner, createRole, emptyDatabase, openDatabase, type Role, type TestDatabase } from '../fixtures/database.ts';
import { withDialogues } from '../fixtures/dialogues.ts';
import { fixture, withPackage, withStates } from '../fixtures/package.ts';

let db: TestDatabase;
beforeAll(async () => {
	db = await openDatabase();
}, 60_000);
beforeEach(async () => {
	await emptyDatabase(db);
	await as(db, 'space_importer');
});
afterAll(() => db.close());

/** Packages that differ in one name. */
async function imported(name = 'Pebble') {
	const f = fixture();
	withDialogues(f, withStates);
	f.datasets['localization/en']![0]!.text = name;
	f.datasets['localization/en']![1]!.text = '[TEMP] int_lamp';
	const result = await withPackage(f, (root) => importPackage(root));
	expect(result.report.status).toBe('accepted');
	return { report: result.report, projection: result.projection! };
}

const rows = async <Row>(sql: string, parameters: unknown[] = []) => (await db.query<Row>(sql, parameters)).rows;
/** Name of the first item, as this role sees it. */
const pebble = async () =>
	(await rows<{ text: string }>(
		`select text from game.localized_text where entity_id = '11' and field = 'name' and locale = 'en' order by release_id`
	)).map((r) => r.text);
async function publish(release: string) {
	await as(db, 'space_operator');
	await approveRelease(db, release);
	await publishRelease(db, release, (await readPointer(db, 'public')).generation);
	await as(db, 'space_importer');
}
const asked = async <T>(role: Role, question: () => Promise<T>) => {
	await as(db, role);
	const answer = await question();
	await as(db, 'space_importer');
	return answer;
};
/** Everything in the store, with the transaction that wrote each row. */
async function everything() {
	await asOwner(db);
	const tables = await rows<{ name: string }>(
		`select format('%I.%I', schemaname, tablename) as name from pg_tables
		where schemaname in ('ops', 'staging', 'game') order by 1`
	);
	const content: Record<string, unknown> = {};
	for (const { name } of tables) content[name] = await rows(`select xmin::text, xmax::text, t.* from ${name} t order by t::text`);
	await as(db, 'space_importer');
	return content;
}
/** Runs `before` ahead of each query. */
const watched = (before: (sql: string) => void | Promise<void>): Database => ({
	query: async <Row>(sql: string, parameters?: unknown[]) => {
		await before(sql);
		return db.query<Row>(sql, parameters);
	}
});

describe('a load', () => {
	it('stores every row of the projection in its order and switches the preview', async () => {
		const { report, projection } = await imported();
		const result = await loadRelease(db, { report, projection });
		expect(result).toMatchObject({ outcome: 'activated', generation: '1', active: true });
		expect(result.concealed).toBeGreaterThan(0);
		expect(await readPointer(db, 'preview')).toEqual({ release: result.release, generation: '1' });
		expect(await readPointer(db, 'public')).toEqual({ release: null, generation: '0' });

		const payloads = async (table: string) =>
			(await rows<{ payload: unknown }>(`select payload from game.${table} order by position`)).map((r) => r.payload);
		const open = (value: unknown) => JSON.parse(JSON.stringify(value).replaceAll('"unavailable"', '"unresolved"'));
		expect(await payloads('entity')).toEqual(open(projection.entities));
		expect(await payloads('shop')).toEqual(open(projection.shops));
		for (const [table, expected] of [
			['game.localized_text', projection.texts],
			['game.text_template', projection.templates],
			['game.label', projection.labels],
			['game.quest_kind', projection.kinds],
			['game.search_entry', searchRows(projection.texts)],
			['ops.text_state', projection.textStates],
			['game.reference', referencesOf(projection.entities)]
		] as const)
			expect(await rows(`select from ${table}`), table).toHaveLength(expected.length);
		expect(
			await rows(`select kind, from_type || ' ' || from_id as "from", to_type || ' ' || to_id as "to" from game.reference order by position`)
		).toEqual(referencesOf(projection.entities).map((r) => ({ kind: r.kind, from: `${r.from.type} ${r.from.id}`, to: `${r.to.type} ${r.to.id}` })));
		expect(await rows('select from game.reference')).not.toEqual([]);
		expect(projection.textStates).not.toEqual([]);
		expect(projection.templates).not.toEqual([]);
		expect(await rows('select game_version from game.release')).toEqual([{ game_version: '0.0' }]);
		await asOwner(db);
		expect(await rows('select from staging.row')).toEqual([]);
	});

	it('writes nothing when the same release comes again', async () => {
		const first = await loadRelease(db, await imported());
		const before = await everything();
		expect(await loadRelease(db, await imported())).toMatchObject({
			outcome: 'unchanged',
			release: first.release,
			generation: '1',
			active: true
		});
		expect(await everything()).toEqual(before);
	});

	it('does not bring a replaced release back', async () => {
		const old = await loadRelease(db, await imported());
		await loadRelease(db, await imported('Stone'));
		const before = await everything();
		expect(await loadRelease(db, await imported())).toMatchObject({
			outcome: 'unchanged',
			release: old.release,
			active: false,
			generation: '2'
		});
		expect(await everything()).toEqual(before);
	});

	it('is refused when one fingerprint comes with two contents', async () => {
		const first = await imported();
		await loadRelease(db, first);
		const other = await imported('Stone');
		other.report.fingerprint = first.report.fingerprint;
		await expect(loadRelease(db, other)).rejects.toMatchObject({ code: 'fingerprint_has_other_content' });
	});

	it('takes only accepted packages that match their report', async () => {
		const good = await imported();
		const held = { ...good.report, status: 'held' as const };
		await expect(loadRelease(db, { ...good, report: held })).rejects.toMatchObject({ code: 'package_not_accepted' });
		good.projection.entities.pop();
		await expect(loadRelease(db, good)).rejects.toMatchObject({ code: 'projection_differs_from_report' });
		const leaking = await imported();
		Object.assign(leaking.projection.entities[0]!, { note: 'int_pebble' });
		await expect(loadRelease(db, leaking)).rejects.toThrow('internal_text_in_projection');
		expect(await rows('select from ops.release')).toEqual([]);
	});
});

describe('a broken load', () => {
	const item = (p: web.WebProjection) => p.entities.find((e) => e.type === 'item')!;
	it.each<[string, string, (p: web.WebProjection) => void]>([
		['a link to nothing', 'reference_without_target', (p) => {
			item(p).uses = [
				{
					use: 'quest',
					match: 'item',
					target: { state: 'resolved', ref: { type: 'quest', id: '999' } },
					merchant: { state: 'not_given' },
					quantity: { state: 'not_given' },
					purchaseQuantity: { state: 'not_given' },
					preference: 'not_given'
				}
			];
		}],
		['a text of nothing', 'database_23503', (p) => (p.texts[0]!.ref = { type: 'item', id: '999' })],
		['a text of a missing goal', 'text_without_part', (p) =>
			p.texts.push({ ref: { type: 'quest', id: '31' }, part: { kind: 'objective', position: 99 }, field: 'hint', locale: 'en', text: 'x' })],
		['a blank text', 'database_23514', (p) => (p.texts.find((t) => t.field !== 'name')!.text = ' ')],
		['a text twice', 'database_23505', (p) => p.texts.push(p.texts.find((t) => t.field !== 'name')!)],
		['a label without use', 'label_without_use', (p) => p.labels.push({ label: 77, locale: 'en', text: 'x' })],
		['an ID twice', 'database_23505', (p) => {
			const items = p.entities.filter((e) => e.type === 'item');
			items[1]!.id = items[0]!.id;
		}],
		['no texts', 'empty_release', (p) => (p.texts = [])]
	])('with %s leaves the old release active', async (_name, code, damage) => {
		const old = await loadRelease(db, await imported());
		await publish(old.release);
		const next = await imported('Stone');
		damage(next.projection);
		await expect(loadRelease(db, next)).rejects.toMatchObject({ code });
		expect(await readPointer(db, 'preview')).toEqual({ release: old.release, generation: '1' });
		expect(await pebble()).toEqual(['Pebble']);
		expect(await asked('anon', pebble)).toEqual(['Pebble']);
		expect(await rows(`select state, failure from ops.release where id <> ${old.release}`)).toEqual([
			{ state: 'failed', failure: code }
		]);
		await asOwner(db);
		expect(await rows('select from staging.row')).toEqual([]);
		await as(db, 'space_importer');
		// The repaired projection has the same fingerprint and can be loaded.
		expect(await loadRelease(db, await imported('Stone'))).toMatchObject({ outcome: 'activated', generation: '2' });
		expect(await pebble()).toEqual(['Pebble', 'Stone']);
	});

	it('is found when a text names a message that its tutorial does not have', async () => {
		const load = async (positions: number[]) => {
			const { report, projection } = await imported();
			projection!.entities.push(...sampleGuidance.filter((e) => e.type === 'tutorial'));
			report.projectedRecords.tutorial = 1;
			for (const position of positions)
				projection!.texts.push({ ref: { type: 'tutorial', id: '18' }, part: { kind: 'message', position }, field: 'message_default', locale: 'en', text: 'x' });
			return loadRelease(db, { report, projection });
		};
		// The messages are counted across the steps: the second one is in another step.
		await expect(load([0, 1, 2])).rejects.toMatchObject({ code: 'text_without_part' });
		expect(await load([0, 1])).toMatchObject({ outcome: 'activated' });
	});

	it('is found when rows are lost on the way', async () => {
		const lossy: Database = {
			query: (sql, parameters) =>
				db.query(sql, sql.includes('stage_rows') && parameters?.[2] === 'shop' ? [...parameters.slice(0, 4), '[]'] : parameters)
		};
		await expect(loadRelease(lossy, await imported())).rejects.toMatchObject({ code: 'count_mismatch' });
		expect(await rows('select from game.release')).toEqual([]);
	});

	it('is found when a reference is not in the record that it is said to be from', async () => {
		const forged: Database = {
			query: (sql, parameters) => {
				if (!sql.includes('stage_rows') || parameters?.[2] !== 'reference') return db.query(sql, parameters);
				const [first, ...others] = JSON.parse(parameters[4] as string) as { to: unknown; from: unknown }[];
				return db.query(sql, [...parameters.slice(0, 4), JSON.stringify([{ ...first, to: first!.from }, ...others])]);
			}
		};
		await expect(loadRelease(forged, await imported())).rejects.toMatchObject({ code: 'reference_not_in_record' });
		expect(await rows('select from game.reference')).toEqual([]);
	});

	it.each(['ops.begin_release', 'ops.stage_rows', 'ops.promote_release', 'ops.activate_preview'])(
		'that loses the connection at %s can start again',
		async (step) => {
			const old = await loadRelease(db, await imported());
			let gone = false;
			const failing = watched((sql) => {
				gone ||= sql.includes(step);
				if (gone) throw new Error('connection lost');
			});
			const next = await imported('Stone');
			await expect(loadRelease(failing, next)).rejects.toMatchObject({ code: 'database_not_available' });
			expect(await readPointer(db, 'preview')).toEqual({ release: old.release, generation: '1' });
			expect(await loadRelease(db, next)).toMatchObject({ outcome: 'activated', generation: '2' });
		}
	);
});

describe('the statistics of a new release', () => {
	/** Nothing else makes them here: the tests run without autovacuum. -1 is a table that was never analyzed. */
	const missing = async (store: TestDatabase) =>
		(
			await store.query<{ relname: string }>(
				`select relname from pg_class where relnamespace = 'game'::regnamespace and relkind = 'r'
					and reltuples < 0 and relname <> 'release' order by relname`
			)
		).rows.map((r) => r.relname);

	it('are made by the load, with an owner that is no superuser', async () => {
		const store = await openDatabase('plain_owner');
		const { rows } = await store.query(
			`select r.rolname, r.rolsuper from pg_proc p join pg_roles r on r.oid = p.proowner
				where p.oid = 'ops.promote_release(bigint, integer)'::regprocedure`
		);
		expect(rows).toEqual([{ rolname: 'plain_owner', rolsuper: false }]);
		expect(await missing(store)).toContain('search_entry');
		await as(store, 'space_importer');
		await loadRelease(store, await imported());
		await asOwner(store);
		expect(await missing(store)).toEqual([]);
		await store.close();
	}, 60_000);

	it('are skipped without the right to make them, and the load still succeeds', async () => {
		const store = await openDatabase();
		// All other rights, but neither owner nor allowed to maintain the tables.
		await store.exec(`${createRole('other_owner', 'bypassrls')}
			grant usage, create on schema ops, staging, game to other_owner;
			grant execute on all functions in schema ops to other_owner;
			grant execute on all functions in schema game to other_owner;
			grant select, insert, update, delete on all tables in schema ops, staging, game to other_owner;
			alter function ops.promote_release(bigint, integer) owner to other_owner`);
		await as(store, 'space_importer');
		const loaded = await loadRelease(store, await imported());
		await asOwner(store);
		expect((await store.query('select state from ops.release where id = $1', [loaded.release])).rows).toEqual([{ state: 'ready' }]);
		expect(await missing(store)).toContain('search_entry');
		await store.close();
	}, 60_000);
});

describe('two loads at once', () => {
	it('of different releases: one wins, the other is refused', async () => {
		const inputs = [await imported(), await imported('Stone')];
		const results = await Promise.allSettled(inputs.map((input) => loadRelease(db, input)));
		const won = results.filter((r) => r.status === 'fulfilled');
		const lost = results.filter((r) => r.status === 'rejected');
		expect(won).toHaveLength(1);
		expect(lost.map((r) => r.reason.code)).toEqual(['generation_conflict']);
		expect(await readPointer(db, 'preview')).toEqual({ release: won[0]!.value.release, generation: '1' });
	});

	it('of the same release: the older attempt is shut out', async () => {
		const input = await imported();
		let started = false;
		const overtaken = watched(async (sql) => {
			if (started || !sql.includes('stage_rows')) return;
			started = true;
			await loadRelease(db, input);
		});
		await expect(loadRelease(overtaken, input)).rejects.toMatchObject({ code: 'attempt_is_over' });
		expect(await rows('select state, attempt from ops.release')).toEqual([{ state: 'ready', attempt: 2 }]);
		expect(await readPointer(db, 'preview')).toMatchObject({ generation: '1' });
	});
});

describe('the operator', () => {
	async function two() {
		const old = (await loadRelease(db, await imported())).release;
		await publish(old);
		const next = (await loadRelease(db, await imported('Stone'))).release;
		await as(db, 'space_operator');
		return { old, next };
	}

	it('publishes only an approved release, and visitors see no other', async () => {
		const { old, next } = await two();
		await expect(publishRelease(db, next, '1')).rejects.toMatchObject({ code: 'release_not_approved' });
		expect(await asked('anon', pebble)).toEqual(['Pebble']);
		await as(db, 'space_operator');
		await approveRelease(db, next);
		await expect(publishRelease(db, next, '0')).rejects.toMatchObject({ code: 'generation_conflict' });
		expect(await publishRelease(db, next, '1')).toBe('2');
		expect(await asked('anon', pebble)).toEqual(['Stone']);
		expect(await asked('anon', () => rows('select release_id::text from game.release'))).toEqual([{ release_id: next }]);
		expect(old).not.toBe(next);
	});

	it('goes back to a kept release only on purpose', async () => {
		const { old, next } = await two();
		await expect(rollbackRelease(db, 'public', next, '1')).rejects.toMatchObject({ code: 'release_not_approved' });
		await approveRelease(db, next);
		await expect(rollbackRelease(db, 'public', next, '1')).rejects.toMatchObject({ code: 'release_was_never_active' });
		await publishRelease(db, next, '1');
		await expect(publishRelease(db, old, '2')).rejects.toMatchObject({ code: 'release_was_replaced' });
		expect(await rollbackRelease(db, 'public', old, '2')).toBe('3');
		expect(await rollbackRelease(db, 'preview', old, '2')).toBe('3');
		expect(await asked('anon', pebble)).toEqual(['Pebble']);
		expect(await rows('select detail from ops.import_event where event = $1 order by id', ['rolled_back'])).toEqual([
			{ detail: 'public' },
			{ detail: 'preview' }
		]);
	});

	it('withdraws a release: nobody can read it or activate it again', async () => {
		const { old, next } = await two();
		await approveRelease(db, next);
		await publishRelease(db, next, '1');
		await withdrawRelease(db, next, 'rights');
		for (const channel of ['preview', 'public'] as const)
			expect(await readPointer(db, channel)).toEqual({ release: null, generation: '3' });
		expect(await asked('anon', pebble)).toEqual([]);
		expect(await asked('space_importer', pebble)).toEqual(['Pebble']);
		await as(db, 'space_operator');
		expect(await pebble()).toEqual(['Pebble']);
		expect(await rows(`select from ops.text_state where release_id = ${next}`)).toEqual([]);
		for (const attempt of [
			() => publishRelease(db, next, '3'),
			() => rollbackRelease(db, 'public', next, '3'),
			() => rollbackRelease(db, 'preview', next, '3')
		])
			await expect(attempt()).rejects.toMatchObject({ code: 'release_withdrawn' });
		await expect(approveRelease(db, next)).rejects.toMatchObject({ code: 'release_not_ready' });
		await as(db, 'space_importer');
		await expect(loadRelease(db, await imported('Stone'))).rejects.toMatchObject({ code: 'release_withdrawn' });
		await as(db, 'space_operator');
		expect(await rollbackRelease(db, 'public', old, '3')).toBe('4');
		expect(await asked('anon', pebble)).toEqual(['Pebble']);
	});

	it('can withdraw an old release without touching the active one', async () => {
		const { old, next } = await two();
		await approveRelease(db, next);
		await publishRelease(db, next, '1');
		await withdrawRelease(db, old, 'rights');
		expect(await readPointer(db, 'public')).toEqual({ release: next, generation: '2' });
		await expect(rollbackRelease(db, 'public', old, '2')).rejects.toMatchObject({ code: 'release_withdrawn' });
	});
});

describe('access', () => {
	const GAME = ['dialogue', 'dialogue_text', 'entity', 'label', 'localized_text', 'quest_kind', 'reference', 'release', 'search_entry', 'shop', 'text_template'].map((t) => `game.${t}`);
	const OPS = ['active_release', 'import_event', 'release', 'text_state'].map((t) => `ops.${t}`);
	const MATRIX: Record<Role, { read: string[]; execute: string[] }> = {
		anon: { read: GAME, execute: ['game.has_withdrawals', 'game.is_dialogue_not_shown', 'game.is_not_shown', 'game.not_shown_in', 'game.release_mark', 'game.release_state', 'game.rights_generation', 'game.texts_not_shown', 'game.visible_release'] },
		space_importer: {
			read: [...GAME, ...OPS],
			execute: [
				'ops.activate_preview', 'ops.begin_release', 'ops.fail_release', 'ops.held_rows', 'ops.promote_release',
				'ops.release_to_return_to', 'ops.stage_rows'
			]
		},
		space_operator: {
			read: [...GAME, ...OPS, 'ops.withdrawal'],
			execute: [
				'ops.approve_release', 'ops.held_rows', 'ops.lift_withdrawal', 'ops.publish_release', 'ops.release_to_return_to', 'ops.remove_release',
				'ops.rollback_release', 'ops.withdraw_record', 'ops.withdraw_release'
			]
		}
	};
	const OURS = `n.nspname in ('ops', 'staging', 'game')`;

	it.each(Object.keys(MATRIX) as Role[])('of %s is what the matrix says, and no table can be written', async (role) => {
		await asOwner(db);
		const granted = (privileges: string) =>
			rows<{ name: string }>(
				`select n.nspname || '.' || c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
				where ${OURS} and c.relkind in ('r', 'v', 'm', 'p', 'f')
					and has_schema_privilege($1, n.oid, 'usage') and has_table_privilege($1, c.oid, $2) order by 1`,
				[role, privileges]
			);
		expect((await granted('select')).map((r) => r.name)).toEqual(MATRIX[role].read);
		expect(await granted('insert, update, delete, truncate, references, trigger')).toEqual([]);
		const functions = await rows<{ name: string }>(
			`select n.nspname || '.' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
			where ${OURS} and has_function_privilege($1, p.oid, 'execute') order by 1`,
			[role]
		);
		expect(functions.map((r) => r.name)).toEqual(MATRIX[role].execute);
		expect(await rows(`select from pg_namespace n where ${OURS} and has_schema_privilege($1, n.oid, 'create')`, [role])).toEqual([]);
	});

	it('is limited by row security on every table', async () => {
		await asOwner(db);
		expect(
			await rows(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
				where ${OURS} and c.relkind = 'r' and not c.relrowsecurity`)
		).toEqual([]);
	});

	it('of visitors ends at the published release and has no internal name', async () => {
		const { release } = await loadRelease(db, await imported());
		await as(db, 'anon');
		for (const table of GAME) expect(await rows(`select from ${table}`), table).toEqual([]);
		await publish(release);
		const hidden = await loadRelease(db, await imported('Stone'));
		await as(db, 'anon');
		const seen: Record<string, unknown[]> = {};
		for (const table of GAME) seen[table] = await rows(`select * from ${table}`);
		for (const table of ['game.entity', 'game.dialogue', 'game.dialogue_text']) expect(seen[table], table).not.toEqual([]);
		const all = JSON.stringify(seen, (_, v) => (typeof v === 'bigint' ? String(v) : v));
		expect(all).not.toMatch(/int_|Int[A-Z]|unlock_secret|TEMP|unavailable|Stone/);
		for (const word of ['a'.repeat(64), 'unfinished']) expect(all).not.toContain(word);
		expect(await rows('select from game.entity where release_id = $1', [hidden.release])).toEqual([]);

		for (const sql of [
			...[...OPS, 'ops.withdrawal', 'staging.row'].map((t) => `select from ${t}`),
			...GAME.flatMap((t) => [`delete from ${t}`, `insert into ${t} default values`, `update ${t} set release_id = 1`]),
			`select ops.withdraw_release(${release}, 'x')`,
			`select ops.withdraw_record('item', '11', null, null, null, 'a reason')`,
			`select ops.activate_preview(${hidden.release}, 1)`,
			`select ops.publish_release(${hidden.release}, 1)`
		])
			await expect(db.query(sql), sql).rejects.toMatchObject({ code: '42501' });
	});

	it('of the importer does not include publishing, and of the operator not loading', async () => {
		const { release } = await loadRelease(db, await imported());
		await expect(approveRelease(db, release)).rejects.toMatchObject({ code: 'database_42501' });
		await expect(publishRelease(db, release, '0')).rejects.toMatchObject({ code: 'database_42501' });
		await expect(rollbackRelease(db, 'preview', release, '1')).rejects.toMatchObject({ code: 'database_42501' });
		await as(db, 'space_operator');
		await expect(loadRelease(db, await imported('Stone'))).rejects.toMatchObject({ code: 'database_42501' });
	});
});

describe('the schema', () => {
	it('knows the closed lists of the contract', async () => {
		await asOwner(db);
		for (const [domain, words] of [
			['locale', LOCALES],
			['entity_type', web.ENTITY_TYPES],
			['text_field', web.TEXT_FIELDS]
		] as const) {
			for (const word of words) await db.query(`select $1::text::game.${domain}`, [word]);
			await expect(db.query(`select 'other'::game.${domain}`)).rejects.toMatchObject({ code: '23514' });
		}
		const lists = await rows<{ definition: string }>(
			`select pg_get_constraintdef(oid) as definition from pg_constraint where contype = 'c'`
		);
		for (const all of [web.QUEST_KINDS, web.TEXT_PARTS, web.TEXT_STATES, web.DISPLAY_STATES, REFERENCE_KINDS]) {
			const words = all;
			expect(
				lists.some(({ definition }) => {
					const found = [...definition.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
					return found.length === words.length && words.every((w) => found.includes(w));
				}),
				words.join()
			).toBe(true);
		}
	});

	it('stays out of the website', async () => {
		const src = new URL('../../src/', import.meta.url);
		const files = (await readdir(src, { recursive: true })).filter((file) => /\.(ts|js|svelte)$/.test(file));
		expect(files.length).toBeGreaterThan(100);
		await Promise.all(files.map(async (file) => expect(await readFile(new URL(file.replaceAll('\\', '/'), src), 'utf8'), file).not.toMatch(/pglite|tools\/importer/)));
	});
});

describe('search', () => {
	it('has an entry in every language, and says when the name is in another one', async () => {
		const f = fixture();
		f.datasets['localization/ja']![0]!.text = 'ＡＢ　石';
		const result = await withPackage(f, (root) => importPackage(root));
		await loadRelease(db, result);
		const found = await rows<{ locale: string }>(
			`select locale, name, written_in, search_key from game.search_entry where entity_id = '11' order by locale`
		);
		expect(found.map((r) => r.locale)).toEqual([...LOCALES].sort());
		expect(found.find((r) => r.locale === 'ja')).toMatchObject({ name: 'ＡＢ　石', written_in: 'ja', search_key: 'ab 石' });
		expect(found.find((r) => r.locale === 'de')).toMatchObject({ name: 'Pebble', written_in: 'en', search_key: 'pebble' });
	});

	it('levels width, case and spacing only', () => {
		expect(searchKey('  Ｍｏｓｓ  ﾗﾝﾌﾟ ')).toBe('moss ランプ');
		expect(searchKey('ÉTÉ')).toBe('ete');
		expect(searchKey('らんぷ')).toBe(searchKey('ランプ'));
		// As Unicode folds case; Turkish keeps its two letters i apart.
		expect(searchKey('Straße')).toBe('strasse');
		expect(searchKey('IĞDIR İli')).toBe('igdir ili');
		expect(searchKey(searchKey('İstanbul'))).toBe(searchKey('İstanbul'));
	});
});
