/** Removing what is not needed any more: the commands `unused` and `remove`, and what the store refuses. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Holding } from '../../tools/importer/releases.ts';
import { removeRelease } from '../../tools/importer/store.ts';
import { command, done, killedAt } from '../fixtures/commands.ts';
import { as, asOwner, emptyDatabase, listen, loginFor, NATIVE, openDatabase, type TestDatabase } from '../fixtures/database.ts';
import { withDialogues } from '../fixtures/dialogues.ts';
import { fixture, withPackage, withStates } from '../fixtures/package.ts';
import { openPooler, type Pooler } from '../fixtures/pooler.ts';

let db: TestDatabase;
let stop: (() => Promise<unknown>) | undefined;
let pooler: Pooler | undefined;
let importer: string;
let operator: string;

beforeAll(async () => {
	db = await openDatabase();
	if (NATIVE) {
		importer = await loginFor(db, 'space_importer');
		operator = await loginFor(db, 'space_operator');
	} else {
		const listening = await listen(db);
		stop = listening.stop;
		pooler = await openPooler(listening.url);
		importer = operator = pooler.url;
	}
}, 60_000);
beforeEach(() => emptyDatabase(db));
afterAll(async () => {
	await pooler?.close();
	await stop?.();
	await db.close();
});

const key = (letter: string) => letter.repeat(64);
function release(letter: string) {
	const f = fixture();
	withDialogues(f, withStates);
	f.manifest.release_key = key(letter);
	return f;
}
const load = (letter: string) =>
	withPackage(release(letter), async (root) => (await done<{ loaded: { release: string } }>(importer, 'load', root)).loaded.release);
async function publish(number: string, letter: string, generation: number) {
	await done(operator, 'approve', number, '--key', key(letter));
	await done(operator, 'publish', number, '--channel', 'public', '--generation', String(generation), '--key', key(letter));
}
const unused = () => done<{ releases: Holding[]; unused: string[] }>(operator, 'unused');
const needed = async () => Object.fromEntries((await unused()).releases.map((r) => [r.release, r.needed]));

/** Rows of each release in every table, as the owner sees them. */
async function rows(): Promise<Record<string, Record<string, number>>> {
	const { rows: tables } = await db.query<{ name: string }>(
		`select format('%I.%I', c.table_schema, c.table_name) as name from information_schema.columns c
		where c.table_schema in ('game', 'ops', 'staging') and c.column_name = 'release_id'
			and c.table_name not in ('active_release', 'import_event') order by 1`
	);
	const all: Record<string, Record<string, number>> = {};
	for (const { name } of tables) {
		const found = await db.query<{ id: string; n: number }>(`select release_id::text as id, count(*)::integer as n from ${name} group by 1`);
		for (const { id, n } of found.rows) (all[id] ??= {})[name] = n;
	}
	return all;
}
const events = async (number: string) =>
	(await db.query<{ event: string; detail: string | null }>('select event, detail from ops.import_event where release_id = $1 order by id', [number])).rows;
const refusal = async (number: string, attempt = 1) => {
	await as(db, 'space_operator');
	const code = await removeRelease(db, number, attempt).then(() => null, (e: { code: string }) => e.code);
	await asOwner(db);
	return code;
};

describe('removing', () => {
	it('is only a list by default, and takes only the one that is named, with its key', async () => {
		for (const [i, letter] of ['a', 'b', 'c'].entries()) await publish(await load(letter), letter, i);
		const before = await rows();
		const said = await unused();
		expect(said.unused).toEqual(['1']);
		expect(await needed()).toEqual({ 1: null, 2: 'to_return_to', 3: 'shown' });
		// The count is that of the tables: one that is added later must be counted and removed too.
		for (const r of said.releases)
			expect(r.stored).toBe(Object.entries(before[r.release]!).reduce((n, [name, own]) => n + (name === 'game.release' ? 0 : own), 0));
		expect((await command(operator, ['unused'])).out).toContain('Not needed any more: 1. This is only a list');

		const looked = await command(operator, ['remove', '1']);
		expect(looked).toMatchObject({ code: 0, out: expect.stringContaining('Nothing was changed.') });
		expect(await command(operator, ['remove', '1', '--key', key('b')])).toMatchObject({ code: 1, err: expect.stringContaining('key_differs') });
		expect(await rows()).toEqual(before);

		await done(operator, 'remove', '1', '--key', key('a'));
		expect(await rows()).toEqual({ 2: before[2], 3: before[3] });
		expect((await events('1')).at(-1)).toEqual({ event: 'removed', detail: 'ready' });
		expect((await unused()).unused).toEqual([]);
		expect(await command(operator, ['remove', '1', '--key', key('a')])).toMatchObject({ code: 1, out: expect.stringContaining('nothing_to_remove') });
		expect(await command(operator, ['rollback', '1', '--channel', 'public'])).toMatchObject({ code: 1, out: expect.stringContaining('release_not_ready') });
	}, 120_000);

	it('never takes the public one, the one in the preview or the one to go back to', async () => {
		for (const [i, letter] of ['a', 'b'].entries()) await publish(await load(letter), letter, i);
		await load('c');
		expect(await needed()).toEqual({ 1: 'to_return_to', 2: 'shown', 3: 'shown' });
		const before = await rows();
		for (const [number, letter, code] of [['1', 'a', 'release_is_to_return_to'], ['2', 'b', 'release_is_active'], ['3', 'c', 'release_is_active']] as const) {
			expect(await command(operator, ['remove', number, '--key', key(letter)])).toMatchObject({ code: 1, out: expect.stringContaining(code) });
			// The store itself, without the command.
			expect(await refusal(number)).toBe(code);
		}
		expect(await rows()).toEqual(before);
		// After a rollback it is the other one.
		await done(operator, 'rollback', '1', '--channel', 'public', '--generation', '2', '--key', key('a'));
		expect(await needed()).toEqual({ 1: 'shown', 2: 'to_return_to', 3: 'shown' });
		// Without a public one the last that can still be shown.
		await done(operator, 'withdraw', '1', '--reason', 'test', '--key', key('a'));
		expect(await needed()).toEqual({ 1: null, 2: 'to_return_to', 3: 'shown' });
	}, 120_000);

	it('leaves a withdrawn release withdrawn, without its content', async () => {
		await publish(await load('a'), 'a', 0);
		await done(operator, 'withdraw', '1', '--reason', 'test', '--key', key('a'));
		expect((await unused()).unused).toEqual(['1']);
		await done(operator, 'remove', '1', '--key', key('a'));
		expect(await rows()).toEqual({});
		await withPackage(release('a'), async (root) => {
			expect(await command(importer, ['load', root])).toMatchObject({ code: 1, err: expect.stringContaining('release_withdrawn') });
		});
		expect((await unused()).releases).toMatchObject([{ state: 'withdrawn', stored: 0, staged: 0 }]);
	}, 60_000);

	it('lets the same package be loaded again, which has to be approved again', async () => {
		for (const [i, letter] of ['a', 'b', 'c'].entries()) await publish(await load(letter), letter, i);
		const before = await rows();
		await done(operator, 'remove', '1', '--key', key('a'));
		expect(await load('a')).toBe('1');
		expect(await rows()).toEqual(before);
		expect(await command(operator, ['rollback', '1', '--channel', 'public'])).toMatchObject({ code: 1, out: expect.stringContaining('release_not_approved') });
		// It was public once, but not since it is back.
		expect(await needed()).toEqual({ 1: 'shown', 2: 'to_return_to', 3: 'shown' });
		await publish('1', 'a', 3);
		expect(await needed()).toEqual({ 1: 'shown', 2: null, 3: 'to_return_to' });
	}, 120_000);

	it('takes the rows of an interrupted load, and stops one that still runs', async () => {
		await withPackage(release('a'), async (root) => {
			await killedAt(importer, ['load', root], 'ops.promote_release');
			const [held] = (await unused()).releases;
			expect(held).toMatchObject({ state: 'staging', needed: null, stored: 0 });
			expect(held!.staged).toBeGreaterThan(0);
			// The load has begun again since somebody looked.
			expect(await refusal('1', 2)).toBe('attempt_is_over');
			await done(operator, 'remove', '1', '--key', key('a'));
			expect(await rows()).toEqual({});
			// The one that was running cannot go on.
			await as(db, 'space_importer');
			const late = await db.query(`select ops.stage_rows(1, 1, 'entity', 0, '[{}]'::jsonb)`).then(() => null, (e: Error) => e.message);
			await asOwner(db);
			expect(late).toBe('attempt_is_over');
			expect((await done<{ loaded: { release: string } }>(importer, 'load', root)).loaded.release).toBe('1');
		});
	}, 60_000);

	it('has nothing to take from a failed load, whose line stays', async () => {
		await db.exec(`insert into ops.release (fingerprint, content_digest, manifest_sha256, projection_version, counts, state, failure)
			values ('${key('d')}', '${key('d')}', 'x', 1, '{}', 'failed', 'count_mismatch')`);
		expect((await unused()).unused).toEqual([]);
		expect(await refusal('1')).toBe('nothing_to_remove');
		expect(await refusal('2')).toBe('unknown_release');
	}, 60_000);

	it('is not for the importer or a visitor', async () => {
		await load('a');
		for (const role of ['space_importer', 'anon'] as const) {
			await as(db, role);
			const code = await db.query('select ops.remove_release(1, 1)').then(() => null, (e: { code: string }) => e.code);
			await asOwner(db);
			expect(code, role).toBe('42501');
		}
	}, 60_000);
});
