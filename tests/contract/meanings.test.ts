/** What the game client does with values: checks before handing something in, the unit of an offering, tests of a tutorial. */
import { describe, expect, it } from 'vitest';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { withLore } from '../fixtures/lore.ts';
import { withMeanings } from '../fixtures/meanings.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

type Change = (d: Fixture['datasets']) => void;
async function load(change: Change = () => {}, prepare = withMeanings) {
	const f = fixture();
	prepare(f);
	change(f.datasets);
	return withPackage(f, (root) => importPackage(root));
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each test looks at the fields of its own record
const get = (p: WebProjection | null, id: string) => p!.entities.find((e) => e.id === id) as unknown as Record<string, any>;
const contributionOf = (p: WebProjection | null) =>
	p!.entities.flatMap((e) => (e.type === 'item' ? (e.systems?.offering ?? []) : [])).map((o) => o.contribution?.value)[0];

describe('what the client does', () => {
	it('is read without an unknown field or reason', async () => {
		const { report, projection } = await load();
		expect(report.status).toBe('accepted');
		for (const code of ['unknown_field', 'unknown_reason']) expect(report.issues.map((i) => i.code)).not.toContain(code);
		expect(() => assertPublic(projection!)).not.toThrow();
	});
	it('keeps checks, checks that nobody read and an older export apart', async () => {
		const { projection } = await load();
		expect(get(projection, '82').entryChecks).toEqual({ lengthSeconds: 7200, better: 'lower' });
		expect(get(projection, '82').entry).toMatchObject({ state: 'candidate', reasons: ['final_ranking_not_read'] });
		expect(get(projection, '83').entryChecks).toBeNull();
		expect(get((await load(undefined, withLore)).projection, '82')).not.toHaveProperty('entryChecks');
	});
	it('gives the amount of an offering a unit only where the export does', async () => {
		expect(contributionOf((await load()).projection)).toMatchObject({ amount: 70, unit: 'recipient_progression_points' });
		expect(contributionOf((await load(undefined, withLore)).projection)).toMatchObject({ amount: 70, unit: 'unknown' });
	});
	it('keeps apart what a text says of the recipient and what the settings say', async () => {
		const offeringOf = (p: WebProjection | null) => p!.entities.flatMap((e) => (e.type === 'item' ? (e.systems?.offering ?? []) : []))[0]!;
		const { recipients, suitability } = offeringOf((await load()).projection);
		expect(recipients).toMatchObject({ state: 'candidate', value: { stated: { who: 'friend', level: 6 } } });
		expect(recipients.reasons).toContain('stated_level_differs_from_setting');
		expect(suitability!.value).toMatchObject({ minLevel: 5 });
		expect(offeringOf((await load(undefined, withLore)).projection).recipients.value).not.toHaveProperty('stated');
	});
	it('takes a level whose text names the reward as a reward that is not sure', async () => {
		const { projection } = await load();
		const emote = projection!.entities.flatMap((e) => (e.type === 'item' ? (e.systems?.emote ?? []) : []))[0]!;
		expect(emote.acquisition).toMatchObject({
			state: 'candidate',
			reasons: ['level_inferred_from_its_text_and_the_table_name'],
			value: [{ method: 'reward_table', viaKind: 'progression', level: 2, via: { state: 'resolved' } }, {}]
		});
	});
	const gainOf = (d: Fixture['datasets']) => d.items!.find((i) => i.emote)!.emote[0].acquisition;
	const gained = async (change: Change) => {
		const { report, projection } = await load(change);
		expect(report.status).toBe('accepted');
		return projection!.entities.flatMap((e) => (e.type === 'item' ? (e.systems?.emote ?? []) : []))[0]!.acquisition;
	};
	it('has the level of a gesture as sure where its condition names it too', async () => {
		expect(await gained((d) => Object.assign(gainOf(d), { state: 'confirmed_source', reasons: [] }))).toMatchObject({ state: 'confirmed_source', reasons: [], value: [{ method: 'reward_table', level: 2 }, {}] });
	});
	it('has the level that only the condition of a gesture names as asked for', async () => {
		const asked = await gained((d) => {
			Object.assign(gainOf(d), { reasons: ['level_only_from_the_gate_of_the_emote'] }).ways[0].relation = 'gate_asks_for_the_level';
		});
		expect(asked).toMatchObject({ state: 'candidate', reasons: ['level_only_from_the_gate_of_the_emote'], value: [{ method: 'level_unlock', viaKind: 'progression', level: 2 }, {}] });
	});
	it('says how far the tests of a tutorial were read', async () => {
		expect(get((await load()).projection, '84').conditions).toEqual({ state: 'candidate', value: 'tests_partly_read', reasons: [] });
		const { projection, report } = await load((d) =>
			Object.assign(d.tutorials![0]!.display_conditions, { state: 'confirmed_source', conditions_state: 'tests_read', reasons: [] })
		);
		expect(report.status).toBe('accepted');
		expect(get(projection, '84').conditions).toEqual({ state: 'confirmed_source', value: 'tests_read', reasons: [] });
	});
});

describe('a package does not get in', () => {
	const entry = (over: object): Change => (d) => Object.assign(d.tournaments![0]!.entry, over);
	const conditions = (over: object): Change => (d) => Object.assign(d.tutorials![0]!.display_conditions, over);
	const contribution = (over: object): Change => (d) => Object.assign(d.offerings![0]!.variants[0].contribution, over);
	const recipients = (over: object): Change => (d) => Object.assign(d.offerings![0]!.variants[0].recipients, over);
	const gain = (d: Fixture['datasets']) => d.items!.find((i) => i.emote)!.emote[0].acquisition;
	it.each<[string, Change, string]>([
		['with only some of the checks', entry({ length_seconds: null }), 'value_contradicts_its_state'],
		['with a length of nothing', entry({ length_seconds: 0 }), 'value_contradicts_its_state'],
		['with a check that is not made', entry({ obtained_after_start: false }), 'value_contradicts_its_state'],
		['with checks that do not say what is open', entry({ reasons: [] }), 'value_contradicts_its_state'],
		['with a word for what is better that nobody knows', entry({ better: 'int_new' }), 'unknown_value'],
		['with a final ranking, which nobody has seen yet', entry({ final_ranking: 'int_new' }), 'unknown_value'],
		['with a tutorial read in part and called confirmed', conditions({ state: 'confirmed_source' }), 'candidate_stated_as_confirmed'],
		['with a tutorial read in full and called a candidate', conditions({ conditions_state: 'tests_read' }), 'candidate_stated_as_confirmed'],
		['with a tutorial read in part without a reason', conditions({ reasons: [] }), 'value_contradicts_its_state'],
		['with a recipient of a text without its reason', recipients({ reasons: ['stated_level_differs_from_setting'] }), 'value_contradicts_its_state'],
		['with a level of a text without a recipient', recipients({ stated_recipient: null }), 'value_contradicts_its_state'],
		['with two levels that differ and no word about it', recipients({ reasons: ['recipient_only_stated_in_a_text'] }), 'value_contradicts_its_state'],
		['with two levels that agree and are said to differ', recipients({ stated_friend_level: 5 }), 'value_contradicts_its_state'],
		['with a recipient of a text called confirmed', recipients({ state: 'confirmed_source' }), 'candidate_stated_as_confirmed'],
		['with a recipient that nobody knows', recipients({ stated_recipient: 'int_new' }), 'unknown_value'],
		['with an inferred level called confirmed', (d) => (gain(d).state = 'confirmed_source'), 'candidate_stated_as_confirmed'],
		['with a level that only a condition asks for called confirmed', (d) => (Object.assign(gain(d), { state: 'confirmed_source', reasons: [] }).ways[0].relation = 'gate_asks_for_the_level'), 'candidate_stated_as_confirmed'],
		['with an inferred level without the level', (d) => (gain(d).ways[0].level = null), 'value_contradicts_its_state'],
		['with a unit without its reason', contribution({ reasons: [] }), 'value_contradicts_its_state'],
		['with a unit without an amount', contribution({ amount: null }), 'value_contradicts_its_state']
	])('%s', async (_, change, code) => {
		const { report } = await load(change);
		const status = code === 'value_contradicts_its_state' ? 'rejected' : 'held';
		expect(report.status).toBe(status);
		expect(report.issues.filter((i) => i.level === status).map((i) => i.code)).toContain(code);
		expect(JSON.stringify(report)).not.toContain('int_new');
	});
});
