/** Who gives a quest, what its objectives name, who speaks in it and who is named for a progression. */
import { describe, expect, it } from 'vitest';
import type { WebCharacter, WebProgression, WebQuest } from '../../src/lib/contracts/web.ts';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

type Row = Record<string, unknown>;
const DATASET = { character: 'characters', item: 'items', quest: 'quests' };
const known = (type: keyof typeof DATASET, id: number, more: Row = {}): Row => ({ type, reference_state: 'resolved', ref: { dataset: DATASET[type], id, field: 'name' }, ...more });
const nameless = (type: keyof typeof DATASET, id: number): Row => ({ type, reference_state: 'no_text', ref: null, target_ref: { dataset: DATASET[type], id } });
const open = (reference_state: string, type: string | null = null, more: Row = {}): Row => ({ type, reference_state, ref: null, ...more });
const target = { slot: 'target', relation: 'is' };

function withNames(f: Fixture): void {
	const [one, two] = f.datasets.quests!;
	Object.assign(one!, { giver_ref: open('unavailable', 'item'), speaker_refs: [known('character', 21), open('unresolved'), open('unresolved')] });
	one!.objectives[0].target_refs = [known('item', 12, target)];
	one!.objectives[1].target_refs = [open('unresolved', 'character', { slot: 'character', relation: 'is' })];
	one!.objectives[2].target_refs = [known('quest', 32, target)];
	one!.completion_requires[0].stage = one!.objectives[2].stage;
	Object.assign(two!, { giver_ref: null, speaker_refs: [] });
	f.datasets.progressions![0]!.holder_refs = [known('character', 21), open('unavailable', 'item')];
}
async function load(change: (f: Fixture) => void = () => {}, prepare = withNames) {
	const f = fixture();
	prepare(f);
	change(f);
	return withPackage(f, (root) => importPackage(root));
}
async function records(...from: Parameters<typeof load>) {
	const { report, projection } = await load(...from);
	expect(report.issues.filter((i) => i.level !== 'warning')).toEqual([]);
	const get = <T>(type: string, id: string) => projection!.entities.find((e) => e.type === type && 'id' in e && e.id === id) as T;
	return { projection: projection!, codes: report.issues.map((i) => i.code), one: get<WebQuest>('quest', '31'), two: get<WebQuest>('quest', '32'), person: get<WebCharacter>('character', '21'), progression: get<WebProgression>('progression', '51') };
}
const resolved = (type: string, id: string) => ({ state: 'resolved', ref: { type, id } });

describe('the later references', () => {
	it('say who speaks, and count who is not known', async () => {
		const { one, two, person, projection } = await records();
		expect(one.speakers).toEqual([resolved('character', '21'), { state: 'unresolved' }, { state: 'unresolved' }]);
		expect(two.speakers).toEqual([]);
		expect(person.speakersRead).toBe(true);
		expect(referencesOf(projection.entities).filter((r) => r.kind === 'speaker')).toMatchObject([{ from: { id: '31' }, to: { type: 'character', id: '21' } }]);
	});
	it('keep a speaker whom no language names, once', async () => {
		const { one } = await records((f) => (f.datasets.quests![0]!.speaker_refs = [nameless('character', 21), nameless('character', 21)]));
		expect(one.speakers).toEqual([resolved('character', '21')]);
	});
	it('fill what an older field has no place for, and repeat nothing', async () => {
		const { one, two, projection } = await records();
		expect(one.objectives.map((o) => o.target)).toEqual([resolved('item', '12'), { state: 'unresolved' }, resolved('quest', '32')]);
		expect(one.giver).toEqual({ state: 'unavailable' });
		expect(two.giver).toEqual({ state: 'not_given' });
		// The other quest hears of it once, as what completion needs.
		expect(referencesOf(projection.entities).filter((r) => r.to.id === '32').map((r) => r.kind)).toEqual(['completion']);
	});
	it('can say that a thing gives a quest', async () => {
		expect((await records((f) => (f.datasets.quests![0]!.giver_ref = known('item', 12)))).one.giver).toEqual(resolved('item', '12'));
	});
	it('keep who is named for a progression apart from its person', async () => {
		const { progression, codes } = await records();
		expect(progression.character).toEqual(resolved('character', '21'));
		expect(progression.holders).toEqual([resolved('character', '21'), { state: 'unavailable' }]);
		expect(codes).not.toContain('holder_is_another_person');
	});
	it('are absent, not empty, when the export does not have them', async () => {
		const { one, person, progression } = await records(undefined, () => {});
		expect(one).not.toHaveProperty('speakers');
		expect(person).not.toHaveProperty('speakersRead');
		expect(progression).not.toHaveProperty('holders');
	});
	it('warn if an objective names more than its page can show', async () => {
		const { codes, one } = await records((f) => f.datasets.quests![0]!.objectives[0].target_refs.push(known('character', 21, { slot: 'character', relation: 'is' })));
		expect(codes).toContain('objective_names_more');
		expect(one.objectives[0]!.target).toEqual(resolved('item', '12'));
	});

	const change = (what: (one: Fixture['datasets'][string][number], two: Fixture['datasets'][string][number]) => void) => (f: Fixture) => what(f.datasets.quests![0]!, f.datasets.quests![1]!);
	it.each<[string, string, string, (f: Fixture) => void]>([
		['held', 'references_disagree', 'another giver', change((one) => Object.assign(one, { giver: 'int_trader', giver_id: 21, giver_ref: known('item', 12) }))],
		['held', 'references_disagree', 'no giver any more', change((one) => (one.giver_ref = null))],
		['held', 'references_disagree', 'a giver where the older field has none', change((_, two) => (two.giver_ref = known('character', 21)))],
		['held', 'references_disagree', 'another target', change((one) => (one.objectives[0].target_refs = [known('item', 11, target)]))],
		['held', 'references_disagree', 'no target any more', change((one) => (one.objectives[0].target_refs = []))],
		['held', 'references_disagree', 'no target where the older field has an unknown one', change((one) => (one.objectives[1].target_refs = []))],
		['held', 'references_disagree', 'a quest that completion does not need', change((one) => (one.completion_requires[0].stage = 7))],
		['held', 'not_recorded', 'speakers that nobody read', change((one) => (one.speaker_refs = null))],
		['held', 'unknown_value', 'a giver that nobody read', change((one) => (one.giver_ref = open('not_recorded')))],
		['held', 'unknown_value', 'a new type', change((one) => (one.speaker_refs = [open('unresolved', 'int_ghost')]))],
		['held', 'unknown_value', 'a new relation', change((one) => (one.objectives[0].target_refs[0].relation = 'int_near'))],
		['rejected', 'reference_contradicts_its_state', 'an ID without its state', change((one) => (one.speaker_refs[0].reference_state = 'unresolved'))],
		['rejected', 'reference_contradicts_its_state', 'a type that is not that of the record', change((one) => (one.speaker_refs[0].type = 'item'))],
		['rejected', 'resolved_reference_is_missing', 'somebody who is not in the package', change((one) => (one.speaker_refs[0].ref.id = 999))]
	])('are %s (%s) with %s', async (status, code, _what, how) => {
		const { report } = await load(how);
		expect(report.status).toBe(status);
		expect(report.issues.map((i) => i.code)).toContain(code);
	});
	it('warn if the settings for gifts name another person', async () => {
		const { codes, progression } = await records((f) => (f.datasets.progressions![0]!.holder_refs = [known('character', 22)]));
		expect(progression).toMatchObject({ character: resolved('character', '21'), holders: [resolved('character', '22')] });
		expect(codes).toContain('holder_is_another_person');
	});
});
