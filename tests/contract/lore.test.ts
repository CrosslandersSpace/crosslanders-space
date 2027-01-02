/** Persons, spirits, who else is in their quests, and what was seen in set pieces. */
import { describe, expect, it } from 'vitest';
import { withoutWithdrawn } from '../../src/lib/contracts/conceal.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { nature, relation, sharedName, withLore } from '../fixtures/lore.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';
import { withRecorded } from '../fixtures/recorded.ts';

type Change = (d: Fixture['datasets']) => void;
async function load(change: Change = () => {}, prepare = withLore) {
	const f = fixture();
	prepare(f);
	change(f.datasets);
	return withPackage(f, (root) => importPackage(root));
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each test looks at the fields of its own record
const get = (p: WebProjection | null, id: string) => p!.entities.find((e) => e.id === id) as unknown as Record<string, any>;
const to = (type: string, id: string) => ({ state: 'resolved', ref: { type, id } });

describe('a character', () => {
	it('is read without an unknown field or reason, and nothing internal is left', async () => {
		const { report, projection } = await load();
		expect(report.status).toBe('accepted');
		for (const code of ['unknown_field', 'unknown_reason']) expect(report.issues.map((i) => i.code)).not.toContain(code);
		expect(JSON.stringify(projection)).not.toMatch(/\bint_|IntNature|speaks_in_quest_of/);
		expect(() => assertPublic(projection!)).not.toThrow();
	});
	it('is a person if a text says so, and a candidate if only a tag does', async () => {
		const { projection } = await load();
		expect(get(projection, '21').nature).toEqual({ state: 'confirmed_source', value: 'person', reasons: [] });
		expect(get(projection, '22').nature).toEqual({ state: 'candidate', value: 'spirit', reasons: ['only_an_unexplained_tag_says_it'] });
	});
	it('keeps that nothing says it apart from an export that left it out', async () => {
		const { projection } = await load((d) => {
			d.characters![0]!.person = nature('I30.02', 'unknown', null, null, ['no_class_stated']);
			delete d.characters![1]!.spirit;
		});
		expect(get(projection, '21').nature).toEqual({ state: 'unknown', value: null, reasons: ['no_class_stated'] });
		expect(get(projection, '22')).toMatchObject({ nature: null, relations: null, sameName: null });
		const older = (await load(undefined, withRecorded)).projection;
		for (const field of ['nature', 'relations', 'sameName']) expect(get(older, '21')).not.toHaveProperty(field);
	});
	it('has a relation only as far as the page of the quest shows it', async () => {
		const { projection, report } = await load();
		expect(get(projection, '21').relations).toEqual([
			{ kind: 'speaks', others: [{ who: to('character', '22'), quests: [to('quest', '31')] }], withoutId: 1 }
		]);
		expect(report.issues).toContainEqual(expect.objectContaining({ level: 'warning', code: 'relation_not_on_quest_page', count: 1 }));
	});
	it('has who an objective names', async () => {
		const { projection } = await load((d) => {
			const o = d.quests![0]!.objectives[1];
			Object.assign(o, { character: 'int_stranger', character_id: 22 });
			delete o.target_refs;
		});
		expect(get(projection, '21').relations[1]).toEqual({ kind: 'aim', others: [{ who: to('character', '22'), quests: [to('quest', '31')] }], withoutId: 0 });
	});
	it('has who gives a quest of its levels, but not itself by another way', async () => {
		const { projection } = await load((d) => {
			const [one] = d.quests!;
			Object.assign(one!, { giver: 'int_stranger', giver_id: 22 });
			delete one!.giver_ref;
			d.characters![0]!.relations = [relation('gives_quest_in_friendship_of', 22, [31]), relation('speaks_in_quest_of', 22, [31])];
		});
		expect(get(projection, '21').relations).toEqual([
			{ kind: 'level_quest', others: [{ who: to('character', '22'), quests: [to('quest', '31')] }], withoutId: 0 }
		]);
	});
	it('counts others with the same name, and never links them as one figure', async () => {
		const { projection } = await load();
		expect(get(projection, '21').sameName).toEqual({ state: 'candidate', value: 1, reasons: ['same_name_key_identity_not_stated'] });
	});
	it('tells nothing about a withdrawn one', async () => {
		const { projection } = await load();
		const shown = withoutWithdrawn(get(projection, '21'), [{ type: 'character', id: '22' }]);
		expect(shown.relations[0].others[0].who).toEqual({ state: 'not_shown' });
	});
});

describe('furniture in set pieces', () => {
	it('is counted as a candidate, without what was never seen or only checks the reading', async () => {
		const { projection } = await load();
		const reasons = ['seen_in_set_pieces_is_no_rule'];
		expect(get(projection, '12').systems).toMatchObject({
			seenOn: { state: 'candidate', value: [{ how: 'furniture', times: 2 }, { how: 'no_item', times: 3 }], reasons },
			seenAs: { state: 'candidate', value: [{ how: 'as_given', times: 4 }, { how: 'quarter_turn', times: 1 }], reasons }
		});
		const older = get((await load(undefined, withRecorded)).projection, '12').systems;
		for (const field of ['seenOn', 'seenAs']) expect(older).not.toHaveProperty(field);
	});
});

const seen = (d: Fixture['datasets']) => d.items![1]!;
describe('a package is held', () => {
	it.each<[string, string, Change]>([
		['a person that is a spirit too', 'person_and_spirit', (d) => (d.characters![0]!.spirit = d.characters![1]!.spirit)],
		['a conflict about it', 'person_and_spirit', (d) => (d.characters![1]!.spirit.state = 'conflict')],
		['a tag that confirms it', 'candidate_stated_as_confirmed', (d) => (d.characters![1]!.spirit.state = 'confirmed_source')],
		['a new kind of evidence', 'unknown_value', (d) => (d.characters![1]!.spirit.evidence[0].kind = 'voice')],
		['a new relation', 'unknown_value', (d) => (d.characters![0]!.relations[0].relation = 'friend_of')],
		['a new kind of connection', 'unknown_value', (d) => (d.quests![0]!.connections.shown_by = ['story'])],
		['one figure with two records', 'unknown_value', (d) => (d.characters![0]!.relations[3].same_figure = 'stated')],
		['a confirmed shared name', 'candidate_stated_as_confirmed', (d) => (d.characters![0]!.relations[3].state = 'confirmed_source')],
		['a rule from set pieces', 'unknown_value', (d) => (seen(d).placement.stands_on_in_set_pieces.state = 'confirmed_source')],
		['a new thing to stand on', 'unknown_value', (d) => (seen(d).placement.stands_on_in_set_pieces.counts.water = 1)],
		['a new way to stand', 'unknown_value', (d) => (seen(d).footprint.boxes_in_set_pieces.counts.upside_down = 1)]
	])('for %s', async (_, code, change) => {
		const { report } = await load(change);
		expect(report.status).toBe('held');
		expect(report.issues.map((i) => i.code)).toContain(code);
	});
	it.each<[string, string, Change]>([
		['a hint that is called a statement', 'value_contradicts_its_state', (d) => (d.characters![1]!.spirit.evidence[0].states_it = true)],
		['a text as evidence that states nothing', 'value_contradicts_its_state', (d) => (d.characters![0]!.person.evidence[1].states_it = false)],
		['a relation without its quests', 'value_contradicts_its_state', (d) => (d.characters![0]!.relations[0].quests = null)],
		['two lists of the same name', 'value_contradicts_its_state', (d) => d.characters![0]!.relations.push(sharedName(22))],
		['a name shared with nobody', 'value_contradicts_its_state', (d) => (d.characters![0]!.relations = [sharedName()])],
		['somebody who is not in the package', 'resolved_reference_is_missing', (d) => (d.characters![0]!.relations[0].character.character_id = 999)],
		['counts without a footprint', 'value_contradicts_its_state', (d) => (d.items!.find((i) => i.id === 15)!.footprint.boxes_in_set_pieces = { state: 'candidate', counts: { as_given: 1 } })],
		['no counts at all', 'invalid_field', (d) => (seen(d).placement.stands_on_in_set_pieces.counts = {})]
	])('and rejected for %s', async (_, code, change) => {
		const { report } = await load(change);
		expect(report.status).toBe('rejected');
		expect(report.issues.map((i) => i.code)).toContain(code);
	});
	it.each(['no_harvest_settings_in_client_config', 'harvest_settings_name_no_tool'])('but not for %s, which tells more than that no tool is stated', async (code) => {
		const toolOf = async (change?: Change) => {
			const { report, projection } = await load(change);
			expect(report.issues.map((i) => i.code)).not.toContain('unknown_reason');
			return get(projection, '11').systems.harvestSource[1].tool;
		};
		expect(await toolOf()).toEqual({ state: 'not_observed', value: null, reasons: [] });
		expect(await toolOf((d) => (d.harvest_sources![0]!.variants[1].tool_setting.reasons = [code]))).toEqual({ state: 'not_observed', value: null, reasons: [code] });
	});
	it('but not for the later words about when a quest can be taken', async () => {
		const { report, projection } = await load((d) => {
			const [one] = d.quests!;
			Object.assign(one!.accept_candidate, { basis: 'quest_condition', reasons: ['condition_known_by_named_settings_only'] });
			Object.assign(one!.repeat_rule, { basis: 'quest_text', reasons: ['period_named_by_text_rule_unconfirmed'] });
			one!.refresh.period_labels[0].basis = 'quest_text';
		});
		expect(report.status).toBe('accepted');
		expect(report.issues.map((i) => i.code)).not.toContain('unknown_reason');
		expect(get(projection, '31')).toMatchObject({
			acceptCandidate: { state: 'candidate', value: 'quest_condition', reasons: ['condition_known_by_named_settings_only'] },
			repeatWords: { state: 'candidate', value: ['daily'], reasons: ['period_named_by_text_rule_unconfirmed'] }
		});
	});
});
