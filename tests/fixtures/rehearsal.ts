/**
 * Takes in a release from start to end, on stores that exist only for it: with the commands that an operator uses,
 * and the pages as the site makes them. tests/integration/rehearsal.test.ts runs it with invented packages, and
 * `npm run rehearse` with real ones. What it says are codes and counts, never words or IDs of a package.
 */
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';
import type { Difference } from '../../tools/importer/compare.ts';
import type { ImportReport } from '../../tools/importer/import.ts';
import { importPackage } from '../../tools/importer/import.ts';
import type { Release } from '../../tools/importer/releases.ts';
import type { Pointer } from '../../tools/importer/store.ts';
import { entityPath } from '../../src/lib/contracts/links.ts';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import type { EntityType, WebProjection } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { readHealth } from '../../src/lib/server/health.ts';
import { createStoreReader } from '../../src/lib/server/read-model/reader.ts';
import { command, done, killedAt } from './commands.ts';
import { listen, loginFor, NATIVE, openDatabase, visitor, type TestDatabase } from './database.ts';
import { openPooler } from './pooler.ts';
import { visit } from './visit.ts';

export type Rehearsed = {
	/** Full packages: the one that is public now, and the one that is to follow. */
	previous: string;
	next: string;
	/** A list of changes from the first to the second. Without it the second is loaded as it is. */
	list?: string | undefined;
	/** A file or folder for `npm run articles:review`. */
	articles?: string | undefined;
	say?: (line: string) => void;
};
/** What a person has to read or decide before the real thing. Empty: nothing. */
export type Outcome = { forAPerson: string[]; pages: number; /** Of the pages that both releases have. */ otherPages: number; difference: Record<string, Difference> };

type Listed = { channels: Record<'public' | 'preview', Pointer>; releases: Release[] };
type Loaded = { loaded: { release: string; outcome: string }; release: Release };
type Compared = { difference: Record<string, Difference>; package: { equal: boolean; sameFingerprint: boolean } };
const LANGUAGES = ['ja', 'en'] as const;
const ROOT = fileURLToPath(new URL('../../', import.meta.url));

async function openStore() {
	const db = await openDatabase();
	if (NATIVE) return { db, importer: await loginFor(db, 'space_importer'), operator: await loginFor(db, 'space_operator'), close: () => db.close() };
	const { url, stop } = await listen(db);
	const pooler = await openPooler(url);
	return {
		db,
		importer: pooler.url,
		operator: pooler.url,
		close: async () => {
			await pooler.close();
			await stop();
			await db.close();
		}
	};
}

/** The addresses to look at: every view, and of each type a record that stays, one that is new and one that changed. */
function addressesFor(before: WebProjection, after: WebProjection, difference: Record<string, Difference>) {
	const known = (p: WebProjection) => new Map(p.entities.map((e) => [`${e.type}/${e.id}`, e]));
	const [old, now] = [known(before), known(after)];
	const pathOf = (key: string) => {
		const entity = now.get(key) ?? old.get(key);
		return entity && entityPath({ type: entity.type, id: entity.id }, 'ja', entity.type === 'quest' && entity.errandGroup !== null)?.slice(3);
	};
	const paths = new Set(['', ...VIEWS.filter((v) => v.entityId !== 'required').map((v) => `/${v.path}`)]);
	for (const type of new Set(after.entities.map((e): EntityType => e.type))) {
		const { added = [], changed = [] } = difference[type] ?? {};
		const stays = after.entities.find((e) => e.type === type && old.has(`${type}/${e.id}`) && !changed.includes(e.id))?.id;
		for (const id of [stays, ...added.slice(0, 2), ...changed.slice(0, 3)]) {
			const path = id === undefined ? null : pathOf(`${type}/${id}`);
			if (path) paths.add(path);
		}
	}
	const gone = Object.entries(difference).flatMap(([type, d]) => d.removed.slice(0, 2).flatMap((id) => pathOf(`${type}/${id}`) ?? []));
	const named = after.texts.find((t) => t.ref.type === 'item' && t.field === 'name' && t.part === null && t.locale === 'en' && t.text.length < 60);
	if (named) paths.add(`/search?q=${encodeURIComponent(named.text)}`);
	return { paths: [...paths], gone, isIn: (path: string, release: 'before' | 'after') => [...(release === 'before' ? old : now).keys()].some((key) => pathOf(key) === path) };
}

export async function rehearse({ previous, next, list, articles, say = () => {} }: Rehearsed): Promise<Outcome> {
	const forAPerson: string[] = [];
	let begun = performance.now();
	const step = (line: string) => {
		say(`${line} (${((performance.now() - begun) / 1000).toFixed(1)} s)`);
		begun = performance.now();
	};

	// 1. The packages.
	const reports: ImportReport[] = [];
	for (const root of [previous, next]) reports.push(await done<ImportReport>(null, 'check', root));
	const [first, second] = reports as [ImportReport, ImportReport];
	// What the check says of the present package too was accepted with it. Else a person would hear the same each time.
	const known = new Set(first.issues.map((i) => `${i.code} ${i.where}`));
	const warnings = [...new Set(second.issues.filter((i) => !known.has(`${i.code} ${i.where}`)).map((i) => (i.where ? `${i.code} (${i.where})` : i.code)))];
	if (warnings.length > 0) forAPerson.push(`the check has ${warnings.length} warnings that the present package does not have: ${warnings.slice(0, 12).join(', ')}${warnings.length > 12 ? ' and more' : ''}`);
	const how = list ? [list, '--onto', previous, '--control', next] : [next];
	if (list) await done(null, 'check', ...how);
	step(`1. Both packages are accepted${list ? ', and the list of changes leads from one to the other' : ''}`);

	// 2. The articles, before anything is public.
	if (articles) {
		const { code, out } = await new Promise<{ code: number; out: string }>((resolve) =>
			execFile(process.execPath, ['tools/editorial/review.ts', next, articles], { cwd: ROOT, maxBuffer: 1 << 26 }, (error, out) => resolve({ code: Number(error?.code ?? 0), out }))
		);
		expect([0, 1], 'articles:review').toContain(code);
		const last = out.trimEnd().split('\n').at(-1)!;
		if (code === 1) forAPerson.push(`articles: ${last}`);
		step(`2. The articles were compared with the new package: ${last}`);
	} else step('2. No articles were given, so none was compared with the new package');

	const { projection: before } = await importPackage(previous);
	const { projection: after } = await importPackage(next);
	const store = await openStore();
	let empty: Awaited<ReturnType<typeof openStore>> | undefined;
	const copy = await mkdtemp(join(tmpdir(), 'space-rehearsal-'));
	let looked = 0;
	/** Every page as a visitor gets it, in both languages. Each has to be there, whole and without a failure. */
	const look = async (db: TestDatabase, paths: string[], missing: string[]): Promise<Map<string, string>> => {
		const pages = new Map<string, string>();
		for (const language of LANGUAGES)
			for (const [status, some] of [[200, paths], [404, [...missing, '/items/999999999', '/nowhere']]] as const)
				for (const path of some) {
					const { status: got, html, records } = await visit(`/${language}${path}`, createStoreReader(async () => visitor(db)));
					// The place in the list names the page without an ID.
					const place = `page ${some.indexOf(path) + 1} of ${some.length} with status ${status}`;
					expect(got, place).toBe(status);
					expect(records, place).toEqual([]);
					expect(/undefined|\[object |\bNaN\b/.test(html), place).toBe(false);
					if (status === 404) expect(html.includes(MESSAGES[language].notFound), place).toBe(true);
					// Its number is in the links between the pages of a list, and in nothing else that a reader sees.
					pages.set(`/${language}${path}`, html.replace(/release=\d+/g, 'release='));
					looked++;
				}
		return pages;
	};
	const health = async (db: TestDatabase) => {
		const reader = createStoreReader(async () => visitor(db));
		return readHealth(reader).finally(() => reader.close());
	};
	const same = (a: Map<string, string>, b: Map<string, string>) => [...a].filter(([path, html]) => b.get(path) !== html).length;
	try {
		const { db, importer, operator } = store;
		const state = () => done<Listed>(operator, 'list');
		expect(await health(db)).toEqual({ state: 'no_published_release', release: null });

		// 3. The release that is public today.
		const one = await done<Loaded>(importer, 'load', previous);
		expect(one.loaded).toMatchObject({ release: '1', outcome: 'activated' });
		expect((await done<Compared>(importer, 'compare', '1', '--package', previous)).package).toMatchObject({ equal: true, sameFingerprint: true });
		await done(operator, 'approve', '1', '--key', one.release.key);
		await done(operator, 'publish', '1', '--channel', 'public', '--generation', '0', '--key', one.release.key);
		expect(await health(db)).toEqual({ state: 'fine', release: '1' });
		step('3. The previous package is loaded into an empty store, compared with it, approved and public');

		// What changes is known only after the load. For the pages of today the records of today are enough.
		const today = addressesFor(before!, before!, {});
		const shown = await look(db, today.paths, []);
		step(`4. ${shown.size} pages of it were looked at`);

		// 5. What can go wrong.
		const broken = join(copy, 'package');
		await cp(next, broken, { recursive: true });
		const data = join(broken, 'data');
		const file = join(data, (await readdir(data)).sort()[0]!);
		const bytes = await readFile(file);
		bytes[bytes.length >> 1]! ^= 0xff;
		await writeFile(file, bytes);
		const refused = await command(importer, ['load', broken]);
		expect(refused.code).toBe(1);
		expect((await state()).releases).toHaveLength(1);
		await killedAt(importer, ['load', ...how], 'ops.stage_rows', { nth: 2 });
		await killedAt(importer, ['load', ...how], 'ops.promote_release', { arrives: true });
		const halfway = await state();
		expect(halfway.releases[0]).toMatchObject({ release: '2', state: 'staging', channels: [] });
		expect(halfway.channels.public).toEqual({ release: '1', generation: '1' });
		expect(same(shown, await look(db, today.paths, []))).toBe(0);
		step('5. A damaged package is refused, a load is killed while it writes and again while the store checks it, and no page changed');

		// 6. The same command again.
		const two = await done<Loaded>(importer, 'load', ...how);
		expect(two.loaded).toMatchObject({ release: '2', outcome: 'activated' });
		expect(two.release.attempt).toBe(3);
		const { code, out, err } = await command(importer, ['compare', '2', '--package', next, '--json']);
		expect(err).toBe('');
		const compared = JSON.parse(out) as Compared;
		// A release from a list has everything of the full package, but its fingerprint is that of the list.
		expect([code, compared.package.equal, compared.package.sameFingerprint]).toEqual(list ? [1, true, false] : [0, true, true]);
		expect(same(shown, await look(db, today.paths, []))).toBe(0);
		step(`6. The same command completes it${list ? ' from the list of changes' : ''}, it has what the new package has, and the pages are still the old ones`);

		const { difference } = compared;
		for (const [type, d] of Object.entries(difference)) {
			if (d.added.length + d.changed.length + d.removed.length > 0) say(`   ${type}: ${d.before} before, ${d.after} after; ${d.added.length} new, ${d.changed.length} changed, ${d.removed.length} gone`);
			if (type !== 'reference' && d.removed.length > 0) forAPerson.push(`${d.removed.length} records of the type ${type} are gone`);
		}

		// 7. Public.
		await done(operator, 'approve', '2', '--key', two.release.key);
		const late = await command(operator, ['publish', '2', '--channel', 'public', '--generation', '0', '--key', two.release.key]);
		expect(late).toMatchObject({ code: 1, out: expect.stringContaining('generation_conflict') });
		await done(operator, 'publish', '2', '--channel', 'public', '--generation', '1', '--key', two.release.key);
		expect(await health(db)).toEqual({ state: 'fine', release: '2' });
		const then = addressesFor(before!, after!, difference);
		const gone = then.gone.filter((path) => !then.isIn(path, 'after'));
		const renewed = await look(db, then.paths, gone);
		const otherPages = [...renewed].filter(([path, html]) => shown.has(path) && shown.get(path) !== html).length;
		step(`7. It is approved and public, and ${renewed.size} pages of it were looked at. Of those that were looked at before, ${otherPages} are different`);

		// 8. Back, and forward again.
		await done(operator, 'rollback', '1', '--channel', 'public', '--generation', '2', '--key', one.release.key);
		expect(await health(db)).toEqual({ state: 'fine', release: '1' });
		expect(same(shown, await look(db, today.paths, []))).toBe(0);
		await done(operator, 'rollback', '2', '--channel', 'public', '--generation', '3', '--key', two.release.key);
		expect(same(renewed, await look(db, then.paths, gone))).toBe(0);
		step('8. Back to the previous release, where every page is as it was, and forward again');

		// 9. The new package alone, as after the loss of a store.
		empty = await openStore();
		const alone = await done<Loaded>(empty.importer, 'load', next);
		await done(empty.operator, 'approve', '1', '--key', alone.release.key);
		await done(empty.operator, 'publish', '1', '--channel', 'public', '--generation', '0', '--key', alone.release.key);
		expect(same(renewed, await look(empty.db, then.paths, gone))).toBe(0);
		step('9. The new package loaded alone into an empty store gives the same pages');
		expect([first.status, second.status]).toEqual(['accepted', 'accepted']);
		return { forAPerson, pages: looked, otherPages, difference };
	} finally {
		await empty?.close();
		await store.close();
		await rm(copy, { recursive: true, force: true });
	}
}
