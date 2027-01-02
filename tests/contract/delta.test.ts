/** A list of changes on a full package has to end as the full package of the same state. */
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { REFUSED_DELTA } from '../../tools/importer/explain.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { deltaOf, state, withPackages } from '../fixtures/delta.ts';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import { noFirst, withDetails } from '../fixtures/details.ts';
import type { Fixture } from '../fixtures/package.ts';

type Change = (f: Fixture) => void;
const without = (dataset: string, id: number | string): Change => (f) => {
	const rows = f.datasets[dataset]!;
	rows.splice(rows.findIndex((r) => r.id === id || r.key === id), 1);
};
const text = (f: Fixture, locale: string, id: number | string) => f.datasets[`localization/${locale}`]!.find((r) => r.id === id)!;
const all = (...changes: Change[]): Change => (f) => changes.forEach((change) => change(f));

const newItem: Change = (f) => {
	f.datasets.items!.push({ ...f.datasets.items![0]!, id: 13, config_names: ['int_shell'] });
	f.datasets['localization/en']!.push({ dataset: 'items', id: 13, field: 'name', key: 'IntKey_13', text: 'Shell' });
};
const newWord: Change = (f) => f.datasets.glossary!.push({ key: 'IntOther', group: 'IntGroup' });
const higherStack: Change = (f) => (f.datasets.items![0]!.max_stack = 5);
const noStranger = without('characters', 22);

/** The delta over `states`, its base, and the full package of the last state. */
async function run(states: [Fixture, ...Fixture[]], spoil: (delta: Fixture, control: Fixture) => void = () => {}, base: Fixture = states[0]) {
	const control = states.at(-1)!;
	const delta = deltaOf(...states);
	spoil(delta, control);
	return withPackages([base, delta, control], async (from, root, full) => ({
		...(await importPackage(root, { onto: [from], control: full })),
		full: await importPackage(full)
	}));
}
type Result = Awaited<ReturnType<typeof run>>;

function expectEqual({ report, projection, full }: Result) {
	expect(report.issues).toEqual(full.report.issues);
	expect(report.status).toBe('accepted');
	expect(report.delta!.control).toMatchObject({ equal: true, differences: {} });
	expect(report.sourceRecords).toEqual(full.report.sourceRecords);
	// Every record, text and reference, and their order.
	expect(projection).toEqual(full.projection);
	expect(report.fingerprint).not.toBe(full.report.fingerprint);
}

describe('a list of changes ends as the full package', () => {
	const nothing: Change = () => {};
	it.each<[string, Change[], object]>([
		['with a record added', [nothing, newItem], { added: 2, changed: 0, removed: 0 }],
		['with a record changed', [nothing, higherStack], { added: 0, changed: 1 }],
		['with a record removed', [nothing, noStranger], { changed: 0, removed: 1 }],
		['with all of these', [nothing, all(newItem, higherStack, noStranger)], { added: 2, changed: 1, removed: 1 }],
		['with a record that was removed before the base and is back', [noStranger, nothing], { added: 1, returned: 0 }],
		['over several revisions', [nothing, newItem, all(newItem, higherStack), all(newItem, higherStack, noStranger)], { added: 2, changed: 1, removed: 1 }],
		['with a record added and removed in between', [nothing, newItem, nothing], { added: 0, removed: 0, passed: 2 }],
		['with a record removed and back in between', [nothing, noStranger, nothing], { changed: 1, removed: 0 }],
		['with no change', [nothing], { added: 0, changed: 0, removed: 0, returned: 0, passed: 0 }],
		['with a text changed in one language', [nothing, (f) => (text(f, 'ja', 11).text = '小石')], { changed: 1 }],
		['with a text lost in one language', [nothing, without('localization/ja', 11)], { changed: 1 }],
		['with a text gained in one language', [without('localization/ja', 11), nothing], { changed: 1 }],
		['with a text gone in all languages', [nothing, all(without('localization/ja', 'IntTerm'), without('localization/en', 'IntTerm'))], { removed: 1 }],
		['with a new language', [nothing, (f) => (f.datasets['localization/de'] = [{ ...text(f, 'en', 11), text: 'Kiesel' }])], { changed: 1 }],
		['with a language gone', [nothing, (f) => delete f.datasets['localization/ja']], { changed: 9 }]
	])('%s', async (_name, changes, step) => {
		const states = changes.map((change, i) => state(i + 1, 'abc9'[i]!, change)) as [Fixture, ...Fixture[]];
		const result = await run(states);
		expectEqual(result);
		expect(result.report.delta!.steps).toMatchObject([step]);
	});

	it('with another first dye and another recipe as a reward, and the links back follow', async () => {
		const other: Change = (f) => {
			const dyeOf = (id: number) => f.datasets.items!.find((r) => r.id === id)!.dye[0];
			dyeOf(13).default_dye = dyeOf(12).default_dye;
			dyeOf(12).default_dye = noFirst();
			f.datasets.quests!.find((r) => r.id === 31)!.recipe_unlock.entries[0].item_id = 13;
		};
		const links = (p: Result['projection']) =>
			referencesOf(p!.entities).filter((r) => r.kind === 'default_dye' || r.kind === 'recipe_unlock').map((r) => [r.kind, r.from.id, r.to.id]);
		const base = state(1, 'a', withDetails);
		const result = await run([base, state(2, 'b', all(withDetails, other))]);
		expectEqual(result);
		expect(result.report.delta!.steps).toMatchObject([{ added: 0, changed: 3, removed: 0 }]);
		expect(links(result.projection)).toEqual([['default_dye', '13', '11'], ['recipe_unlock', '31', '13']]);
	});

	it('with a record that is said to be changed because it was there long before', async () => {
		const result = await run([state(2, 'a', noStranger), state(3, 'b')], (delta) => {
			for (const c of delta.changes!) if (c.id === '22') c.change = 'changed';
		});
		expectEqual(result);
		expect(result.report.delta!.steps).toMatchObject([{ added: 0, returned: 1 }]);
	});

	it('also if it names its base and has a digest, without a warning for them', async () => {
		const states = [state(1, 'a'), state(2, 'b', all(newItem, higherStack))] as const;
		states.forEach((f) => {
			f.manifest.state_sha256 = 'f'.repeat(64);
			f.validation.left_out_records = { reason: 'no_crosslanders_id', attributes: { int_attribute: 3 } };
		});
		const result = await run([...states], (delta, full) => {
			delta.manifest.base_release_keys = ['0'.repeat(64), 'a'.repeat(64)];
			full.manifest.base_release_keys = null;
		});
		expectEqual(result);
		expect(result.report.issues.filter((i) => i.where?.startsWith('manifest'))).toEqual([]);
		expect(result.report.issues.map((i) => i.code)).not.toContain('unknown_field');
	});

	it('and never fills a lost text from the old one', async () => {
		const { projection } = await run([state(1, 'a'), state(2, 'b', without('localization/ja', 11))]);
		const names = projection!.texts.filter((t) => t.ref.id === '11' && t.field === 'name').map((t) => t.locale);
		expect(names).toEqual(['en']);
	});

	it('also as one list after the other, in their order only', async () => {
		const [a, b, c] = [state(1, 'a'), state(2, 'b', newItem), state(3, 'c', noStranger)];
		await withPackages([a, deltaOf(a, b), deltaOf(b, c), c], async (base, first, second, full) => {
			const result = await importPackage(second, { onto: [base, first], control: full });
			expectEqual({ ...result, full: await importPackage(full) });
			expect(result.report.delta!.steps).toMatchObject([{ from: 1, to: 2 }, { from: 2, to: 3 }]);

			const codes = async (root: string, onto: string[]) => (await importPackage(root, { onto, control: full })).report.issues[0];
			expect(await codes(second, [base])).toMatchObject({ code: 'delta_gap' });
			expect(await codes(first, [base, second])).toMatchObject({ code: 'delta_gap', where: 'delta 1: manifest.base_revision' });
			expect(await codes(first, [base, first])).toMatchObject({ code: 'delta_repeated' });
		});
	});
});

describe('a list of changes is refused', () => {
	const [a, b] = [() => state(1, 'a'), (change: Change = all(newItem, higherStack)) => state(2, 'b', change)];
	const row = (f: Fixture, id: string) => f.changes!.find((c) => c.id === id)!;
	it.each<[string, string, () => Promise<Result>]>([
		['on a base of a later revision', 'delta_repeated', () => run([a(), b()], undefined, state(2, 'e'))],
		['on a base between its revisions', 'delta_wrong_base', () => run([a(), b(newItem), state(3, 'c')], undefined, b(newItem))],
		['on a base of an earlier revision', 'delta_gap', () => run([state(2, 'a'), state(3, 'b', newItem)], undefined, a())],
		['on another base of the same revision', 'delta_differs_from_full', () => run([a(), b()], undefined, state(1, 'e', (f) => (f.datasets.quests![0]!.kind = 2)))],
		['on another base that has the record', 'delta_adds_what_is_there', () => run([a(), b()], undefined, state(1, 'e', newItem))],
		['on another base without the record', 'delta_removes_what_is_not_there', () => run([a(), b(noStranger)], undefined, state(1, 'e', noStranger))],
		['on another base with more records', 'delta_counts_differ', () => run([a(), b()], undefined, state(1, 'e', newWord))],
		['on a base that it does not name', 'delta_of_another_base', () => run([a(), b()], (d) => (d.manifest.base_release_keys = ['e'.repeat(64)]))],
		['when it says that no export has its base', 'delta_of_another_base', () => run([a(), b()], (d) => (d.manifest.base_release_keys = []))],
		['with a base named in another way', 'invalid_field', () => run([a(), b()], (d) => (d.manifest.base_release_keys = ['one']))],
		['on another base of a key that it names', 'delta_differs_from_full', () => run([a(), b()], (d) => (d.manifest.base_release_keys = ['e'.repeat(64)]), state(1, 'e', (f) => (f.datasets.quests![0]!.kind = 2)))],
		['under other rules', 'delta_rules_differ', () => run([a(), b()], (d) => (d.validation.publication_rules_sha256 = 'e'.repeat(64)))],
		['with rules that nobody knows', 'delta_rules_differ', () => run([a(), b()], (d) => delete d.validation.publication_rules_sha256)],
		['without a base revision', 'delta_without_base_revision', () => run([a(), b()], (d) => (d.manifest.base_revision = null))],
		['with a changed byte', 'hash_mismatch', () => run([a(), b()], (d) => (d.tamper = (m) => m.set('changes.jsonl', Buffer.from(String(m.get('changes.jsonl')).replace('added', 'adder')))))],
		['with a record that is in no list', 'delta_record_without_change', () => run([a(), b()], (d) => d.changes!.splice(d.changes!.indexOf(row(d, '11')), 1))],
		['with a change without its record', 'delta_change_without_record', () => run([a(), b()], (d) => (d.datasets.items = d.datasets.items!.filter((r) => r.id !== 11)))],
		['with a record that it removes', 'delta_removes_what_it_brings', () => run([a(), b()], (d) => (row(d, '11').change = 'retired'))],
		['with a change of an older revision', 'delta_change_outside_its_revisions', () => run([a(), b()], (d) => (row(d, '11').revision = 1))],
		['with a change listed twice', 'duplicate_record', () => run([a(), b()], (d) => d.changes!.push(row(d, '11')))],
		['with a language gone and not said so', 'delta_leaves_records_over', () => run([a(), b((f) => delete f.datasets['localization/ja'])], (d) => {
			d.changes = d.changes!.filter((c) => c.id !== 'items:11:name');
			d.datasets['localization/en'] = d.datasets['localization/en']!.filter((r) => r.id !== 11);
		})],
		['when it removes what a record names', 'delta_removes_what_is_referred_to', () => run([a(), b(without('items', 11))])],
		['when it removes the text of a label in use', 'delta_removes_what_is_referred_to', () => run([a(), b(all(without('localization/ja', 'int_tag'), without('localization/en', 'int_tag')))])],
		['when the full package is another state', 'control_is_of_another_state', () => run([a(), b()], (_d, full) => (full.manifest.dataset_revision = 3))],
		['when the full package has other content', 'delta_differs_from_full', () => run([a(), b()], (_d, full) => (full.datasets.items![1]!.max_stack = 1))],
		['when the full package has another order', 'delta_differs_from_full', () => run([a(), b()], (_d, full) => full.datasets.items!.reverse())]
	])('%s', async (_name, code, task) => {
		const { report, projection } = await task();
		expect(report.issues[0]).toMatchObject({ level: 'rejected', code });
		expect(report).toMatchObject({ status: 'rejected', fingerprint: null });
		expect(projection).toBeNull();
	});

	it('as a base, and a full package as a list of changes', async () => {
		const [base, next] = [a(), b()];
		await withPackages([base, deltaOf(base, next), next], async (from, delta, full) => {
			expect((await importPackage(full, { onto: [from], control: full })).report.issues[0]!.code).toBe('not_a_delta');
			expect((await importPackage(delta, { onto: [delta], control: full })).report).toMatchObject({ status: 'held', issues: [{ code: 'delta_without_base' }] });
		});
	});

	it('with a sentence for every code, and no sentence is left over', async () => {
		const sources = await Promise.all(['delta', 'import', 'package'].map((name) => readFile(new URL(`../../tools/importer/${name}.ts`, import.meta.url), 'utf8')));
		const used = sources.flatMap((s) => [...s.matchAll(/'((?:delta|control|not_a_delta)(?:_[a-z]+)*)'/g)].map((m) => m[1]!));
		const held = ['delta_without_base', 'delta_without_control'];
		expect([...new Set(used)].filter((code) => /_/.test(code) && !held.includes(code)).sort()).toEqual(Object.keys(REFUSED_DELTA).sort());
	});
});

describe('a list of changes is held', () => {
	const [a, b] = [state(1, 'a'), state(2, 'b', newItem)];
	it('without a full package to compare with, whatever base and digest it names', async () => {
		const delta = deltaOf(a, b);
		Object.assign(delta.manifest, { base_release_keys: ['a'.repeat(64)], state_sha256: 'f'.repeat(64) });
		await withPackages([a, delta], async (base, root) => {
			const { report, projection } = await importPackage(root, { onto: [base] });
			expect(report).toMatchObject({ status: 'held', fingerprint: null });
			expect(report.issues).toContainEqual({ level: 'held', code: 'delta_without_control', where: 'package', count: 1 });
			expect(projection).toBeNull();
		});
	});

	it('without a full package to compare with, and the result is still checked', async () => {
		await withPackages([a, deltaOf(a, b)], async (base, delta) => {
			const { report, projection } = await importPackage(delta, { onto: [base] });
			expect(report).toMatchObject({ status: 'held', fingerprint: null, delta: { control: null, steps: [{ added: 2 }] } });
			expect(report.issues.filter((i) => i.level !== 'warning')).toEqual([{ level: 'held', code: 'delta_without_control', where: 'package', count: 1 }]);
			expect(projection).toBeNull();
		});
	});

	it('with a dataset that nobody knows', async () => {
		const delta = deltaOf(a, b);
		delta.changes!.push({ change: 'added', dataset: 'weather', id: '1', revision: 2 });
		await withPackages([a, delta, b], async (base, root, full) => {
			const { report } = await importPackage(root, { onto: [base], control: full });
			expect(report.status).toBe('held');
			expect(report.issues).toContainEqual({ level: 'held', code: 'unknown_dataset', where: 'changes', count: 1 });
		});
	});
});
