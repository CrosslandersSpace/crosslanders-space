/** A list of changes against a store: it needs the release it begins with, and touches nothing that is public. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createStoreReader } from '../../src/lib/server/read-model/reader.ts';
import type { Release } from '../../tools/importer/releases.ts';
import type { Pointer } from '../../tools/importer/store.ts';
import { command, done, killedAt } from '../fixtures/commands.ts';
import { as, asOwner, emptyDatabase, listen, loginFor, NATIVE, openDatabase, visitor, type TestDatabase } from '../fixtures/database.ts';
import { deltaOf, state, withPackages } from '../fixtures/delta.ts';
import { noFirst, withDetails } from '../fixtures/details.ts';
import type { Fixture } from '../fixtures/package.ts';
import { elements } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';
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
beforeEach(async () => {
	await emptyDatabase(db);
	await asOwner(db);
});
afterAll(async () => {
	await pooler?.close();
	await stop?.();
	await db.close();
});

const BASE = 'a'.repeat(64);
const DELTA = 'd'.repeat(64);
const list = () => done<{ channels: Record<'public' | 'preview', Pointer>; releases: Release[] }>(operator, 'list');
const digests = async () =>
	(await db.query<{ digest: string }>(`select content_digest::text as digest from ops.release where state = 'ready' order by id`)).rows.map((r) => r.digest);
/** Everything of a release that visitors could see. */
const shown = async () =>
	(await db.query(`select entity_id, field, locale, text from game.localized_text join ops.active_release using (release_id) where channel = 'public' order by 1, 2, 3`)).rows;
/** Release 2 has what the package has, entry by entry, although it was loaded from another one. */
async function expectContent(root: string) {
	const { code, out } = await command(importer, ['compare', '2', '--package', root, '--json']);
	expect(code).toBe(1);
	expect((JSON.parse(out) as { package: unknown }).package).toMatchObject({ equal: true, sameFingerprint: false });
}

const a = state(1, 'a');
const b = state(2, 'b', (f: Fixture) => {
	f.datasets.items![0]!.max_stack = 5;
	f.datasets.characters!.splice(1, 1);
	f.datasets['localization/en']!.find((r) => r.id === 11)!.text = 'Another pebble';
	f.datasets.items!.push({ ...f.datasets.items![0]!, id: 13, config_names: ['int_shell'] });
});

/** With the base loaded, approved and public. */
const withBase = (use: (base: string, delta: string, full: string) => Promise<void>, delta = deltaOf(a, b)) =>
	withPackages([a, delta, b], async (base, root, full) => {
		await done(importer, 'load', base!);
		await done(operator, 'approve', '1', '--key', BASE);
		await done(operator, 'publish', '1', '--channel', 'public', '--generation', '0', '--key', BASE);
		await use(base!, root!, full!);
	});
const unchanged = { public: { release: '1', generation: '1' }, preview: { release: '1', generation: '1' } };

describe('a list of changes', () => {
	it('becomes a release that has what the full package has, and is approved and published like any other', async () => {
		await withBase(async (base, delta, full) => {
			const before = await shown();
			const args = [delta, '--onto', base, '--control', full];
			const loaded = await command(importer, ['load', ...args]);
			expect(loaded.code, loaded.err).toBe(0);
			expect(loaded.out).toContain('The result equals the full package.');
			expect((await list()).channels).toEqual({ public: unchanged.public, preview: { release: '2', generation: '2' } });
			expect(await shown()).toEqual(before);

			await expectContent(full);
			expect((await done<{ package: { equal: boolean } }>(importer, 'compare', '2', '--package', delta, '--onto', base, '--control', full)).package.equal).toBe(true);
			expect((await command(importer, ['load', ...args])).out).toContain('Nothing was written.');
			// The full package is another release with the same content.
			await done(importer, 'load', full);
			const [first, second, third] = await digests();
			expect(second).toBe(third);
			expect(second).not.toBe(first);

			expect((await command(operator, ['publish', '2', '--channel', 'public', '--generation', '1', '--key', DELTA])).code).toBe(1);
			await done(operator, 'approve', '2', '--key', DELTA);
			await done(operator, 'publish', '2', '--channel', 'public', '--generation', '1', '--key', DELTA);
			expect(await shown()).not.toEqual(before);
			await done(operator, 'rollback', '1', '--channel', 'public', '--generation', '2', '--key', BASE);
			expect(await shown()).toEqual(before);
		});
	}, 120_000);

	it('is refused without the approved release it begins with, and nothing is written', async () => {
		await withPackages([a, deltaOf(a, b), b], async (base, delta, full) => {
			const refused = async (code: string) => {
				const events = () => db.query('select count(*)::text as n from ops.import_event').then((r) => r.rows);
				const before = [await events(), await list()];
				const answer = await command(importer, ['load', delta!, '--onto', base!, '--control', full!]);
				expect(answer).toMatchObject({ code: 1, err: expect.stringMatching(new RegExp(`^Refused: ${code}\\. \\w`)) });
				expect([await events(), await list()]).toEqual(before);
			};
			await refused('base_not_in_store');
			await done(importer, 'load', base!);
			await refused('base_not_approved');
			await done(operator, 'approve', '1', '--key', BASE);
			await done(operator, 'withdraw', '1', '--reason', 'test', '--key', BASE);
			await refused('base_withdrawn');
		});
	}, 120_000);

	it('that is wrong leaves the public release alone', async () => {
		const wrong: [string, (f: Fixture) => void][] = [
			['delta_gap', (f) => (f.manifest.base_revision = 2)],
			['delta_rules_differ', (f) => (f.validation.publication_rules_sha256 = 'e'.repeat(64))],
			['delta_differs_from_full', (f) => (f.datasets.items![0]!.max_stack = 6)]
		];
		await withBase(async (base, _delta, full) => {
			const before = await shown();
			for (const [code, spoil] of wrong) {
				const delta = deltaOf(a, b);
				spoil(delta);
				await withPackages([delta], async (root) => {
					const { code: exit, out } = await command(importer, ['load', root!, '--onto', base, '--control', full]);
					expect(exit).not.toBe(0);
					expect(out).toContain(code);
				});
			}
			const after = await list();
			expect(after.channels).toEqual(unchanged);
			expect(after.releases).toHaveLength(1);
			expect(await shown()).toEqual(before);
		});
	}, 120_000);

	it('does not bring back what is withdrawn, in the preview, in public and after going back', async () => {
		const item = `entity_type = 'item' and entity_id = '11'`;
		const words = async (channel: string) =>
			(await db.query<{ field: string; text: string; withdrawn: boolean }>(
				`select field, text, withdrawn from game.localized_text join ops.active_release using (release_id) where channel = $1 and ${item} and locale = 'en' order by 1`, [channel]
			)).rows;
		const records = async () =>
			(await db.query<{ release: string; withdrawn: boolean }>(`select release_id::text as release, withdrawn from game.entity where ${item} order by release_id`)).rows;
		/** As a visitor of the site. */
		const visible = async () => {
			await as(db, 'anon');
			try {
				return (await db.query(`select from game.entity where ${item}`)).rows.length;
			} finally {
				await asOwner(db);
			}
		};
		await withBase(async (base, delta, full) => {
			const args = [delta, '--onto', base, '--control', full];
			expect(await visible()).toBe(1);
			await done(operator, 'withdraw-record', 'item/11', '--reason', 'test', '--key', 'item/11');
			expect(await visible()).toBe(0);
			// The list of changes brings another name of this record.
			await done(importer, 'load', ...args);
			expect(await records()).toEqual([{ release: '1', withdrawn: true }, { release: '2', withdrawn: true }]);
			expect(await words('preview')).toContainEqual({ field: 'name', text: 'Another pebble', withdrawn: true });
			expect((await words('preview')).every((t) => t.withdrawn)).toBe(true);
			// The store still has all that the package has.
			await expectContent(full);

			await done(operator, 'approve', '2', '--key', DELTA);
			await done(operator, 'publish', '2', '--channel', 'public', '--generation', '1', '--key', DELTA);
			expect(await visible()).toBe(0);
			await done(operator, 'rollback', '1', '--channel', 'public', '--generation', '2', '--key', BASE);
			expect(await visible()).toBe(0);
			await done(operator, 'rollback', '2', '--channel', 'public', '--generation', '3', '--key', DELTA);

			const [{ withdrawal }] = (await db.query<{ withdrawal: string }>('select id::text as withdrawal from ops.withdrawal')).rows as [{ withdrawal: string }];
			await done(operator, 'restore-record', withdrawal, '--reason', 'test', '--key', 'item/11');
			expect(await visible()).toBe(1);
			expect(await words('public')).toContainEqual({ field: 'name', text: 'Another pebble', withdrawn: false });
		});
	}, 120_000);

	it('brings other links of a dye and of a recipe, and none to or from what is withdrawn', async () => {
		const [from, to] = [state(1, 'a', withDetails), state(2, 'b', (f) => {
			withDetails(f);
			const dyeOf = (id: number) => f.datasets.items!.find((r) => r.id === id)!.dye[0];
			dyeOf(13).default_dye = dyeOf(12).default_dye;
			// The part of the lamp keeps no dye either.
			dyeOf(12).default_dye = noFirst();
			f.datasets.quests!.find((r) => r.id === 31)!.recipe_unlock.entries[0].item_id = 13;
		})];
		/** As a visitor of the site. */
		const links = async () => {
			await as(db, 'anon');
			try {
				return (await db.query<{ link: string }>(`select concat_ws(' ', kind, from_id, to_id) as link from game.reference where kind in ('default_dye', 'recipe_unlock') order by 1`)).rows.map((r) => r.link);
			} finally {
				await asOwner(db);
			}
		};
		/** Where the pages of all of them lead to. */
		const pages = { 'item/11': '/en/items/11', 'item/13': '/en/items/13', 'quest/31': '/en/guide/tasks/31' };
		const leadTo = async (record: keyof typeof pages) => {
			const found: string[] = [];
			for (const [other, path] of Object.entries(pages)) {
				if (other === record) continue;
				// One for each request. An open one would leave its role on the only connection.
				const reader = createStoreReader(async () => visitor(db));
				const { body, status } = await openPage(path, reader).finally(() => reader.close());
				expect(status, path).toBe(200);
				if (elements(body, 'main').flatMap((e) => elements(e, 'a')).some((a) => a.attributes.href === pages[record])) found.push(other);
			}
			return found;
		};
		await withPackages([from, deltaOf(from, to), to], async (base, delta, full) => {
			await done(importer, 'load', base!);
			await done(operator, 'approve', '1', '--key', BASE);
			await done(operator, 'publish', '1', '--channel', 'public', '--generation', '0', '--key', BASE);
			expect(await links()).toEqual(['default_dye 12 11', 'recipe_unlock 31 12']);
			await done(importer, 'load', delta!, '--onto', base!, '--control', full!);
			await expectContent(full!);
			await done(operator, 'approve', '2', '--key', DELTA);
			await done(operator, 'publish', '2', '--channel', 'public', '--generation', '1', '--key', DELTA);
			const all = ['default_dye 13 11', 'recipe_unlock 31 13'];
			expect(await links()).toEqual(all);
			await done(operator, 'rollback', '1', '--channel', 'public', '--generation', '2', '--key', BASE);

			let withdrawal = 0;
			for (const [record, left, by] of [['item/11', [all[1]], ['item/13', 'quest/31']], ['item/13', [], ['item/11', 'quest/31']], ['quest/31', [all[0]], ['item/13']]] as const) {
				// Withdrawn while the old release is public, and still so in the new one.
				await done(operator, 'withdraw-record', record, '--reason', 'test', '--key', record);
				const { generation } = (await list()).channels.public;
				await done(operator, 'rollback', '2', '--channel', 'public', '--generation', generation, '--key', DELTA);
				expect(await links(), record).toEqual(left);
				expect(await leadTo(record), record).toEqual([]);
				await done(operator, 'restore-record', String(++withdrawal), '--reason', 'test', '--key', record);
				expect(await links(), record).toEqual(all);
				expect(await leadTo(record), record).toEqual(by);
				await done(operator, 'rollback', '1', '--channel', 'public', '--generation', String(Number(generation) + 1), '--key', BASE);
			}
		});
	}, 120_000);

	it('brings no mark of a withdrawal that was lifted before it', async () => {
		await withBase(async (base, delta, full) => {
			await done(operator, 'withdraw-record', 'item/11', '--text', 'name', '--reason', 'test', '--key', 'item/11');
			const [{ withdrawal }] = (await db.query<{ withdrawal: string }>('select id::text as withdrawal from ops.withdrawal')).rows as [{ withdrawal: string }];
			await done(operator, 'restore-record', withdrawal, '--reason', 'test', '--key', 'item/11');
			await done(importer, 'load', delta, '--onto', base, '--control', full);
			expect((await db.query('select from game.localized_text where withdrawn')).rows).toEqual([]);
		});
	}, 60_000);

	it('without a full package to compare with is not loaded', async () => {
		await withBase(async (base, delta) => {
			const { code, out } = await command(importer, ['load', delta, '--onto', base]);
			expect(code).toBe(2);
			expect(out).toContain('delta_without_control');
			expect((await list()).releases).toHaveLength(1);
		});
	}, 60_000);

	it.each([
		['between two parts', 'ops.stage_rows', { nth: 3 }, 'staging'],
		['while the store checks it', 'ops.promote_release', { arrives: true }, 'staging'],
		['before the preview is switched', 'ops.activate_preview', {}, 'ready']
	])('whose load is killed %s leaves nothing half done and can be repeated', async (_name, statement, how, left) => {
		await withBase(async (base, delta, full) => {
			const before = await shown();
			const args = ['load', delta, '--onto', base, '--control', full];
			await killedAt(importer, args, statement, how);
			const after = await list();
			expect(after.releases[0]).toMatchObject({ release: '2', state: left, channels: [] });
			expect(after.channels).toEqual(unchanged);
			expect(await shown()).toEqual(before);

			await done(importer, ...(args as [string]));
			await expectContent(full);
			expect((await list()).channels.public).toEqual(unchanged.public);
			expect((await db.query('select from staging.row')).rows).toEqual([]);
		});
	}, 120_000);
});
