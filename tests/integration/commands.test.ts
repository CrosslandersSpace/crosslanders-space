/** The commands of tools/importer/cli.ts against a store, each in a process of its own. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { compare, contentOfRelease, differenceOfReleases, isEqual, type Difference } from '../../tools/importer/compare.ts';
import type { Release } from '../../tools/importer/releases.ts';
import type { Pointer } from '../../tools/importer/store.ts';
import { command, done, killedAt, KEY } from '../fixtures/commands.ts';
import { asOwner, emptyDatabase, listen, loginFor, NATIVE, openDatabase, type TestDatabase } from '../fixtures/database.ts';
import { fixture, withPackage, withStates, type Fixture } from '../fixtures/package.ts';
import { openPooler, type Pooler } from '../fixtures/pooler.ts';

let db: TestDatabase;
let stop: (() => Promise<unknown>) | undefined;
let pooler: Pooler | undefined;
/** On a server each login can take one role only. */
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
beforeEach(async () => {
	await emptyDatabase(db);
	await asOwner(db);
});
afterAll(async () => {
	await pooler?.close();
	await stop?.();
	await db.close();
});

type Listed = { channels: Record<'public' | 'preview', Pointer>; releases: Release[] };
const list = () => done<Listed>(operator, 'list');

/** `hash` makes it another package. */
function release(hash: string, change: (f: Fixture) => void = () => {}): Fixture {
	const f = fixture();
	withStates(f);
	f.manifest.release_key = hash.repeat(64);
	change(f);
	return f;
}
const rename = (f: Fixture) => (f.datasets['localization/en']![0]!.text = 'Another pebble');
const load = (f: Fixture) =>
	withPackage(f, async (root) => (await done<{ loaded: { release: string; outcome: string } }>(importer, 'load', root)).loaded);
async function publish(number: string, key: string, generation: string) {
	await done(operator, 'approve', number, '--key', key);
	await done(operator, 'publish', number, '--channel', 'public', '--generation', generation, '--key', key);
}
const events = async () => (await db.query<{ n: string }>('select count(*)::text as n from ops.import_event')).rows[0]!.n;
/** Of the public release, as the owner sees it. */
const name = async () =>
	(
		await db.query<{ text: string }>(
			`select text from game.localized_text join ops.active_release using (release_id)
			where channel = 'public' and entity_id = '11' and field = 'name' and locale = 'en'`
		)
	).rows.map((r) => r.text);

describe('a release', () => {
	it('is loaded without being published, and compared with its package', async () => {
		await withPackage(release('a'), async (root) => {
			const first = await command(importer, ['load', root]);
			expect(first.code, first.err).toBe(0);
			expect(first.out).toContain('Visitors are not affected: public is empty.');
			const { channels, releases } = await list();
			expect(channels).toEqual({ public: { release: null, generation: '0' }, preview: { release: '1', generation: '1' } });
			expect(releases).toMatchObject([{ release: '1', state: 'ready', key: KEY, approvedAt: null, publishedAt: null, channels: ['preview'] }]);

			const same = await done<{ package: { equal: boolean; difference: Record<string, Difference> } }>(importer, 'compare', '1', '--package', root);
			expect(same.package.equal).toBe(true);
			expect(same.package.difference.item!.after).toBeGreaterThan(0);
			expect(same.package.difference.reference!.after).toBeGreaterThan(0);

			const before = await events();
			expect((await command(importer, ['load', root])).out).toContain('Nothing was written.');
			expect(await events()).toBe(before);
			// Somebody changed a row behind the back of the store.
			await db.exec(`update game.localized_text set text = 'Changed' where entity_id = '11' and locale = 'en' and field = 'name'`);
			const other = await command(importer, ['compare', '1', '--package', root, '--ids']);
			expect(other.code).toBe(1);
			expect(other.out).toContain('  item changed: 11\n');
			// As a release from before the references were stored: its records are the same.
			await db.exec('delete from game.reference');
			const old = await command(importer, ['compare', '1', '--package', root, '--ids']);
			expect(old.code).toBe(1);
			// And nothing else.
			expect(old.out).toMatch(/\n(?! {2}\w+ (added|changed|removed)).*\n {2}item changed: 11\n {2}reference removed: (\w+:\w+\/\d+>\w+\/\d+ ?)+\n(?! {2}\w+ (added|changed|removed))/);
			expect(other.out).toContain('DIFFERS');
		});
	}, 120_000);

	it('is approved, published and withdrawn only with its key, and shows before what changes', async () => {
		await load(release('a'));
		const before = await events();
		const publishing = ['publish', '1', '--channel', 'public'];
		const early = await command(operator, publishing);
		expect(early.code).toBe(1);
		expect(early.out).toContain('Not possible: release_not_approved.');
		const looked = await command(operator, ['approve', '1']);
		expect(looked).toMatchObject({ code: 0, out: expect.stringContaining('Nothing was changed.') });
		const wrong = await command(operator, ['approve', '1', '--key', 'b'.repeat(64)]);
		expect(wrong).toMatchObject({ code: 1, err: expect.stringContaining('key_differs') });
		expect(await events()).toBe(before);

		await done(operator, 'approve', '1', '--key', KEY);
		const shown = await command(operator, publishing);
		expect(shown.code).toBe(0);
		expect(shown.out).toContain('public shows nothing now, generation 0.');
		expect(shown.out).toMatch(/^ {2}item +0 +(\d+) +\1 +0 +0$/m);
		expect(shown.out).toContain('Nothing was changed.');
		expect(await name()).toEqual([]);
		const late = await command(operator, [...publishing, '--generation', '5', '--key', KEY]);
		expect(late).toMatchObject({ code: 1, out: expect.stringContaining('generation_conflict') });
		expect(await name()).toEqual([]);
		await done(operator, ...publishing, '--generation', '0', '--key', KEY);
		expect(await name()).toHaveLength(1);

		const withdrawing = ['withdraw', '1', '--reason', 'a test'];
		expect((await command(operator, withdrawing)).out).toContain('until another release is chosen: preview, public.');
		expect(await name()).toHaveLength(1);
		await done(operator, ...withdrawing, '--key', KEY);
		expect(await list()).toMatchObject({ channels: { public: { release: null, generation: '2' } }, releases: [{ state: 'withdrawn' }] });
		expect(await command(operator, ['compare', '1'])).toMatchObject({ code: 1, err: expect.stringContaining('release_withdrawn') });
	}, 120_000);

	it('is compared with the public one, and replaced and brought back on purpose', async () => {
		await load(release('a'));
		await publish('1', KEY, '0');
		await load(release('b', rename));
		const { difference } = await done<{ difference: Record<string, Difference> }>(operator, 'compare', '2');
		expect(difference.item).toMatchObject({ added: [], changed: ['11'], removed: [] });
		expect(Object.entries(difference).filter(([type, d]) => type !== 'item' && d.added.length + d.changed.length + d.removed.length > 0)).toEqual([]);

		await publish('2', 'b'.repeat(64), '1');
		expect(await name()).toEqual(['Another pebble']);
		const back = ['1', '--channel', 'public', '--generation', '2', '--key', KEY];
		expect((await command(operator, ['publish', ...back])).out).toContain('release_was_replaced');
		// Shown before the key is typed; with the key it goes back without comparing again.
		const shown = await command(operator, ['rollback', ...back.slice(0, 3)]);
		expect(shown.code, shown.err).toBe(0);
		expect(shown.out).toContain('It would show release 1 instead');
		expect(shown.out).toContain('Nothing was changed.');
		expect((await list()).channels.public).toEqual({ release: '2', generation: '2' });
		expect(await done(operator, 'rollback', ...back)).not.toHaveProperty('difference');
		expect(await name()).not.toEqual(['Another pebble']);
		expect((await list()).channels).toEqual({ public: { release: '1', generation: '3' }, preview: { release: '2', generation: '2' } });
	}, 120_000);

	it('differs from another by a single text, template or label, also if the database digests the texts', async () => {
		await load(release('a'));
		await load(release('b'));
		const inOne = async <T>(change: string | null, task: () => Promise<T>) => {
			await db.exec('begin');
			try {
				if (change) expect((await db.query<{ id: string }>(change)).rows, change).toHaveLength(1);
				return await task();
			} finally {
				await db.exec('rollback');
			}
		};
		const both = async () => {
			const fast = await differenceOfReleases(db, '1', '2');
			expect(fast).toEqual(compare(await contentOfRelease(db, '1'), await contentOfRelease(db, '2')));
			return fast;
		};
		const one = (table: string, where = '') => `ctid = (select ctid from game.${table} where release_id = 2 ${where} limit 1)`;
		expect(isEqual(await inOne(null, both))).toBe(true);
		for (const change of [
			`update game.localized_text set text = text || '!' where ${one('localized_text', "and part_kind is null and locale = 'ja'")} returning entity_id as id`,
			`update game.localized_text set part_kind = 'objective', part_position = 90 where ${one('localized_text', 'and part_kind is null')} returning entity_id as id`,
			`insert into game.text_template (release_id, entity_type, entity_id, field, locale, segments)
				select release_id, entity_type, entity_id, field, locale, '["Gathers ", null]' from game.localized_text where ${one('localized_text', 'and part_kind is null')} returning entity_id as id`,
			`delete from game.localized_text where ${one('localized_text')} returning entity_id as id`,
			`update game.label set text = text || '!' where ${one('label')} returning label::text as id`
		])
			expect(isEqual(await inOne(change, both)), change).toBe(false);
		expect(await inOne(null, () => differenceOfReleases(db, null, '2'))).toMatchObject({ item: { before: 0, changed: [], removed: [] } });
	}, 120_000);

	it('loses one record or text, and gets it back, only with the record as the key', async () => {
		await load(release('a'));
		await publish('1', KEY, '0');
		const marks = async () =>
			(await db.query<{ entity: number; texts: number }>(`select (select count(*)::integer from game.entity where withdrawn) as entity,
				(select count(*)::integer from game.localized_text where withdrawn) as texts`)).rows[0]!;
		const asking = ['withdraw-record', 'item/11', '--reason', 'a test'];
		const looked = await command(operator, asking);
		expect(looked.code, looked.err).toBe(0);
		expect(looked.out).toMatch(/release 1 \(preview, public\): \d+ texts; named by [1-9]\d* other records and shops/);
		expect(looked.out).toContain('Nothing was changed. To do it, repeat the command with --reason and --key item/11.');
		// Counts, and no words of the game.
		const [word] = await name();
		expect(looked.out).not.toContain(word);
		expect(await command(operator, [...asking, '--key', 'item/12'])).toMatchObject({ code: 1, err: expect.stringContaining('key_differs') });
		expect((await command(operator, ['withdraw-record', 'item/11', '--key', 'item/11'])).code).toBe(64);
		expect(await marks()).toEqual({ entity: 0, texts: 0 });

		expect(await done(operator, ...asking, '--key', 'item/11')).toMatchObject({ done: true, withdrawal: '1' });
		expect((await marks()).entity).toBe(1);
		expect(await command(operator, asking)).toMatchObject({ code: 1, out: expect.stringContaining('already_withdrawn') });
		await done(operator, 'withdraw-record', 'item/11', '--text', 'name', '--reason', 'its name', '--key', 'item/11');
		const listed = await command(operator, ['withdrawn']);
		expect(listed.out).toContain('Withdrawal 2: item/11, only its name, in every language\n');
		expect(listed.out).toMatch(/Withdrawal 1: item\/11\n {2}.* UTC: a test\n/);

		const back = ['restore-record', '1', '--reason', 'it may be shown', '--key', 'item/11'];
		expect((await command(operator, back.slice(0, 2))).out).toContain('These still hold for the same record:');
		await done(operator, ...back);
		expect(await marks()).toEqual({ entity: 0, texts: expect.any(Number) });
		expect((await marks()).texts).toBeGreaterThan(0);
		expect(await command(operator, back)).toMatchObject({ code: 1, out: expect.stringContaining('not_withdrawn') });
		await done(operator, 'restore-record', '2', '--reason', 'it may be shown', '--key', 'item/11');
		expect(await marks()).toEqual({ entity: 0, texts: 0 });
		expect((await command(operator, ['withdrawn'])).out.match(/LIFTED/g)).toHaveLength(2);

		expect(await command(operator, ['withdraw-record', 'item/999'])).toMatchObject({ code: 1, out: expect.stringContaining('unknown_record') });
		expect(await command(operator, ['withdraw-record', 'item/11', '--text', 'bio'])).toMatchObject({ code: 1, out: expect.stringContaining('unknown_text') });
		for (const wrong of [['item'], ['thing/11'], ['item/011'], ['item/11', '--text', 'nothing'], ['item/11', '--part', 'objective:1'], ['item/11', '--text', 'hint', '--part', 'objective'], ['item/11', '--generation', '1']])
			expect((await command(operator, ['withdraw-record', ...wrong])).code, wrong.join(' ')).toBe(64);
	}, 180_000);

	it.runIf(NATIVE)('needs the login for the task', async () => {
		await load(release('a'));
		const publishing = await command(importer, ['approve', '1', '--key', KEY]);
		expect(publishing).toMatchObject({ code: 1, err: expect.stringContaining('database_42501') });
		await withPackage(release('b'), async (root) => {
			const loading = await command(operator, ['load', root]);
			expect(loading).toMatchObject({ code: 1, err: expect.stringContaining('database_42501') });
		});
		const visitor = await command(await loginFor(db, 'anon'), ['list']);
		expect(visitor).toMatchObject({ code: 1, err: expect.stringContaining('login_without_role') });
	}, 60_000);
});

describe('a load whose process is killed', () => {
	it.each([
		['between two parts', 'ops.stage_rows', { nth: 3 }, 'staging', '2'],
		['while the store checks it', 'ops.promote_release', { arrives: true }, 'staging', '2'],
		['before the preview is switched', 'ops.activate_preview', {}, 'ready', '1']
	])('%s leaves the public release alone and can be repeated', async (_name, statement, how, state, attempt) => {
		await load(release('a'));
		await publish('1', KEY, '0');
		const [shown] = await name();
		await withPackage(release('b', rename), async (root) => {
			await killedAt(importer, ['load', root], statement, how);
			const after = await list();
			expect(after.releases[0]).toMatchObject({ release: '2', state, channels: [] });
			expect(after.channels).toEqual({ public: { release: '1', generation: '1' }, preview: { release: '1', generation: '1' } });
			expect(await name()).toEqual([shown]);

			await done(importer, 'load', root);
			await done(importer, 'compare', '2', '--package', root);
			const again = await list();
			expect(again.releases[0]).toMatchObject({ release: '2', state: 'ready', attempt: Number(attempt), channels: ['preview'] });
			expect(again.channels.public).toEqual({ release: '1', generation: '1' });
			expect((await db.query('select from staging.row')).rows).toEqual([]);
		});
	}, 120_000);
});
