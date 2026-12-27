import { readdir, readFile } from 'node:fs/promises';
import { zstdCompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { EXPLAINED, WITHHELD } from '../../tools/importer/explain.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { DEFAULT_LIMITS } from '../../tools/importer/package.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

async function run(change: (f: Fixture) => void, options = {}) {
	const f = fixture();
	change(f);
	const { report, projection } = await withPackage(f, (root) => importPackage(root, options));
	if (report.status !== 'accepted') expect(projection).toBeNull();
	return { status: report.status, codes: report.issues.map((i) => i.code), report, projection };
}

describe('a valid package', () => {
	it('is accepted, counted and never eligible for release', async () => {
		const { status, report } = await run(() => {});
		expect(status).toBe('accepted');
		expect(report.releaseEligible).toBe(false);
		expect(report.sourceRecords).toMatchObject({ items: 2, collections: 3, 'localization/ja': 8 });
		expect(report.projectedRecords).toEqual({
			item: 2,
			character: 2,
			quest: 2,
			recipe: 1,
			progression: 1,
			collection: 3,
			shop: 1
		});
	});

	it('brings its game version to the pages', async () => {
		expect((await run(() => {})).projection!.release).toEqual({ gameVersion: '0.0' });
	});
	it.each(['int_build 3', '1.2-secret', null])('does not bring %s as a game version', async (wrong) => {
		const { status, codes, projection } = await run((f) => (f.manifest.game_version = wrong));
		expect(status).toBe('accepted');
		expect(codes).toContain('game_version_not_shown');
		expect(projection!.release).toEqual({ gameVersion: null });
	});

	it('has the same fingerprint every time and another one for another release', async () => {
		const [a, b, c] = [
			await run(() => {}),
			await run(() => {}),
			await run((f) => (f.manifest.release_key = 'd'.repeat(64)))
		];
		expect(a.report.fingerprint).toMatch(/^[0-9a-f]{64}$/);
		expect(b.report.fingerprint).toBe(a.report.fingerprint);
		expect(c.report.fingerprint).not.toBe(a.report.fingerprint);
		// Three packages, on a machine that may be busy.
	}, 20_000);

	it('is accepted under the former format name', async () => {
		const { status, report } = await run((f) => {
			f.manifest.format = 'gdb-export';
			f.manifest.gdb_version = f.manifest.cdb_version;
			delete f.manifest.cdb_version;
		});
		expect(status).toBe('accepted');
		expect(report.manifest?.legacy).toBe(true);
	});

	it('of an older schema is complete without collections and shows no progressions without IDs', async () => {
		const { status, report } = await run((f) => {
			f.manifest.schema_version = 46;
			delete f.datasets.collections;
			for (const p of f.datasets.progressions!) {
				delete p.id;
				delete p.states;
				for (const l of p.levels) {
					delete l.unlock_refs;
					delete l.quest_refs;
				}
			}
		});
		expect(status).toBe('accepted');
		expect(report.projectedRecords.progression).toBeUndefined();
		expect(report.withheldRecords.progressions).toBe(1);
	});
});

describe('a wrong package is rejected', () => {
	const items = 'data/items.jsonl.zst';
	const flip = (data: Buffer) => {
		const copy = Buffer.from(data);
		copy[copy.length >> 1]! ^= 0xff;
		return copy;
	};
	const cases: [string, string, (f: Fixture) => void][] = [
		['a damaged file', 'hash_mismatch', (f) => (f.tamper = (m) => m.set(items, flip(m.get(items)!)))],
		['a cut-off file', 'size_mismatch', (f) => (f.tamper = (m) => m.set(items, m.get(items)!.subarray(0, -3)))],
		['a missing file', 'missing_file', (f) => (f.tamper = (m) => m.delete(items))],
		['an unlisted file', 'unlisted_file', (f) => (f.tamper = (m) => m.set('data/extra.jsonl.zst', zstdCompressSync(Buffer.from('{}\n'))))],
		['a database snapshot', 'unlisted_file', (f) => (f.tamper = (m) => m.set('snapshot.sqlite3', Buffer.from('x')))],
		['a path outside the package', 'unexpected_file', (f) => (f.seal = (m) => (m.files[0].path = '../items.jsonl.zst'))],
		['a file listed twice', 'duplicate_file', (f) => (f.seal = (m) => m.files.push(m.files[0]))],
		['a dataset under another name', 'dataset_path_mismatch', (f) => (f.seal = (m) => (m.files[0].dataset = 'quests'))],
		['a wrong record count', 'record_count_mismatch', (f) => (f.seal = (m) => (m.files[0].records += 1))],
		['a wrong total', 'record_count_mismatch', (f) => (f.seal = (m) => (m.records += 1))],
		['counts that differ from the source validation', 'record_count_mismatch', (f) => (f.validation.records = { items: 2 })],
		['a failed source validation', 'source_validation_failed', (f) => (f.validation.foreign_key_violations = 1)],
		['a missing required dataset', 'missing_dataset', (f) => delete f.datasets.quests],
		['missing collections in schema 47', 'missing_dataset', (f) => delete f.datasets.collections],
		['no language at all', 'missing_dataset', (f) => { delete f.datasets['localization/en']; delete f.datasets['localization/ja']; }],
		['contradicting format keys', 'contradicting_format_keys', (f) => (f.manifest.gdb_version = '0.0.1')],
		['a duplicate record', 'duplicate_record', (f) => f.datasets.quests!.push(f.datasets.quests![0]!)],
		['one ID for two entities', 'id_used_twice', (f) => (f.datasets.recipes![0]!.id = 11)],
		['a missing field', 'invalid_field', (f) => delete f.datasets.recipes![0]!.output_id],
		['an ID beyond exact numbers', 'invalid_field', (f) => (f.datasets.recipes![0]!.id = 2 ** 53)],
		['a quantity beyond exact numbers', 'invalid_field', (f) => (f.datasets.collections![0]!.rewards[0].quantity = 2 ** 53)],
		['a quantity with a fraction', 'invalid_field', (f) => (f.datasets.collections![0]!.rewards[0].quantity = 1.5)],
		['an ID given as text', 'invalid_field', (f) => (f.datasets.recipes![0]!.id = '41')]
	];
	it.each(cases)('%s', async (_name, code, change) => {
		const { status, codes } = await run(change);
		expect(codes).toContain(code);
		expect(status).toBe('rejected');
	});

	it('a manifest other than the approved one', async () => {
		const { status, codes } = await run(() => {}, { expectedManifestSha256: '0'.repeat(64) });
		expect(status).toBe('rejected');
		expect(codes).toContain('manifest_hash_mismatch');
	});

	it('compressed data that does not decompress, even with a matching hash', async () => {
		const { createHash } = await import('node:crypto');
		const junk = Buffer.from('this is not zstd');
		const { codes } = await run((f) => {
			f.seal = (m) => {
				m.files[0].bytes = junk.length;
				m.files[0].sha256 = createHash('sha256').update(junk).digest('hex');
			};
			f.tamper = (m) => m.set(items, junk);
		});
		expect(codes).toContain('damaged_compression');
	});
});

describe('every code', () => {
	it('that holds a package, warns or leaves something out has a sentence, and no sentence is left over', async () => {
		const directory = new URL('../../tools/importer/', import.meta.url);
		const sources = await Promise.all((await readdir(directory)).map((name) => readFile(new URL(name, directory), 'utf8')));
		const used = (word: RegExp) => new Set(sources.flatMap((s) => [...s.matchAll(word)].map((m) => m[1]!)));
		expect([...used(/\b(?:hold|warn)\(\s*'([a-z_]+)'/g)].sort()).toEqual(Object.keys(EXPLAINED).sort());
		for (const reason of used(/\bwithhold\('([a-z_]+)'/g)) expect(WITHHELD).toHaveProperty(reason);
	});
});

describe('what the importer does not know is held, not guessed', () => {
	const cases: [string, string, (f: Fixture) => void][] = [
		['a dataset', 'unknown_dataset', (f) => (f.datasets.weather = [{ name: 'int_rain' }])],
		['a format', 'unknown_format', (f) => (f.manifest.format = 'other-export')],
		['a format version', 'unknown_format_version', (f) => (f.manifest.format_version = 2)],
		['a compression', 'unknown_compression', (f) => (f.manifest.compression = 'xz')],
		['a delta without what it is applied to', 'delta_without_base', (f) => (f.manifest.mode = 'delta')],
		['a language', 'unknown_locale', (f) => (f.datasets['localization/xx'] = [])],
		['a value of a closed list', 'unknown_value', (f) => (f.datasets.collections![0]!.kind = 'shelf')],
		['a new grant condition', 'unknown_value', (f) => (f.datasets.collections![0]!.states.grant_condition = 'given')],
		['a kind of text', 'unknown_text_field', (f) => (f.datasets['localization/en']![0]!.field = 'rumour')],
		['an empty dataset', 'empty_dataset', (f) => (f.datasets.glossary = [])]
	];
	it.each(cases)('%s', async (_name, code, change) => {
		const { status, codes } = await run(change);
		expect(codes).toContain(code);
		expect(status).toBe('held');
	});

	it('a package over a limit', async () => {
		const { status, codes } = await run(() => {}, { limits: { ...DEFAULT_LIMITS, expandedBytes: 200 } });
		expect(codes).toContain('limit_exceeded');
		expect(status).toBe('held');
	});

	it.each<[string, (f: Fixture) => void, string, string]>([
		['a field that no record has', (f) => f.datasets.quests!.forEach((q) => q.objectives.forEach((o: Record<string, unknown>) => delete o.value_targets)), 'field_in_no_record', 'quests.objectives[].value_targets'],
		['a dataset that the schema does not have yet', (f) => (f.manifest.schema_version = 50), 'dataset_not_in_this_schema', 'landmarks'],
		['texts of records that are not there', (f) => f.datasets['localization/en']!.push({ ...f.datasets['localization/en']![0]!, id: 999 }), 'text_without_record', 'localization/en: items']
	])('and %s is reported, because the pages would only have a gap', async (_name, change, code, where) => {
		const { status, report } = await run(change);
		expect(status).toBe('accepted');
		expect(report.issues).toContainEqual({ level: 'warning', code, where, count: 1 });
	});

	it('but a new field is only reported and dropped', async () => {
		const { status, report, projection } = await run((f) => (f.datasets.items![0]!.secret_field = 'int_secret'));
		expect(status).toBe('accepted');
		expect(report.issues).toContainEqual(
			expect.objectContaining({ code: 'unknown_field', where: 'items.secret_field' })
		);
		expect(JSON.stringify(projection)).not.toContain('secret');
	});
});
