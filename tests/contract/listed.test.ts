/** What schema 70 adds: goals, bounties, controls, settings, signs, phrases, and new fields of older records. */
import { describe, expect, it } from 'vitest';
import type { LabelRef, WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { inferred, withListed } from '../fixtures/listed.ts';
import { withLore } from '../fixtures/lore.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

type Change = (d: Fixture['datasets'], f: Fixture) => void;
async function load(change: Change = () => {}, prepare = withListed) {
	const f = fixture();
	prepare(f);
	change(f.datasets, f);
	return withPackage(f, (root) => importPackage(root));
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each test looks at the fields of its own record
const get = (p: WebProjection | null, id: string) => p!.entities.find((e) => e.id === id) as unknown as Record<string, any>;
const to = (type: string, id: string) => ({ state: 'resolved', ref: { type, id } });
const wordsOf = (p: WebProjection | null, ref: LabelRef) =>
	'label' in ref ? p!.labels.find((l) => l.label === ref.label && l.locale === 'en')?.text : ref.state;

describe('schema 70', () => {
	it('is read without an unknown field, reason or word, and nothing internal is left', async () => {
		const { report, projection } = await load();
		expect(report.issues.filter((i) => i.level !== 'warning')).toEqual([]);
		expect(report.status).toBe('accepted');
		for (const code of ['unknown_field', 'unknown_reason', 'unknown_key', 'newer_schema']) expect(report.issues.map((i) => i.code)).not.toContain(code);
		expect(JSON.stringify(projection)).not.toMatch(/\bint_|"Int[A-Z]|SpaceBar|Gamepad_/);
		expect(() => assertPublic(projection!)).not.toThrow();
	});
	it('is not asked of an older export, which says nothing about it', async () => {
		const { report, projection } = await load(undefined, withLore);
		expect(report.status).toBe('accepted');
		expect(projection!.entities.some((e) => ['shared_goal', 'control', 'sign'].includes(e.type))).toBe(false);
		for (const field of ['giftReactions', 'lookalike']) expect(get(projection, '21')).not.toHaveProperty(field);
		for (const field of ['activity', 'scenario']) expect(get(projection, '85')).not.toHaveProperty(field);
		expect(get(projection, '81')).not.toHaveProperty('placeNames');
	});
	it('misses a dataset that has to be there', async () => {
		const { report } = await load((d) => delete d.signs);
		expect(report.status).toBe('rejected');
		expect(report.issues).toContainEqual(expect.objectContaining({ code: 'missing_dataset' }));
	});
});

describe('goals and bounties', () => {
	it('say what counts, what a reward entry has, and what is open', async () => {
		const { projection } = await load();
		expect(get(projection, '91')).toMatchObject({
			type: 'shared_goal',
			described: true,
			contribution: { state: 'candidate', value: { condition: { kind: 'target', target: to('item', '11') }, second: null, numbers: 'given_not_understood' } },
			rewards: { state: 'candidate', value: [{ target: to('item', '11'), quantity: { state: 'given', value: 7 } }] },
			bounties: [to('bounty', '93')],
			sameName: [{ target: to('shared_goal', '92'), differsIn: ['numbers'] }],
			targetQuantity: 'not_marked'
		});
		expect(get(projection, '93')).toMatchObject({ described: false, goal: { value: { goal: to('shared_goal', '91') } }, rewards: { state: 'unknown', value: null } });
	});
	it('say how often a bounty can be redeemed, and of the limit over an unknown time only that there is one', async () => {
		const limited = (per_day: number | null, overall: number | null) => async () => {
			const { projection } = await load((d) => Object.assign(d.bounties![0]!.goal, { numbers_state: null, redemption_limits: { per_day, overall }, reasons: ['stated_in_a_text', 'time_of_overall_limit_not_known'] }));
			return get(projection, '93').goal;
		};
		expect(await limited(5, 77)()).toMatchObject({ value: { numbers: null, limits: { perDay: 5, second: true } }, reasons: ['time_of_overall_limit_not_known'] });
		expect((await limited(null, null)()).value.limits).toEqual({ perDay: null, second: false });
		expect(get((await load((d) => (d.bounties![0]!.goal.redemption_limits = null))).projection, '93').goal.value.limits).toBeNull();
		expect(get((await load()).projection, '93').goal.value).not.toHaveProperty('limits');
	});
	it.each<[string, string, Change]>([
		['limits of numbers that nobody understood', 'value_contradicts_its_state', (d) => (d.bounties![0]!.goal.redemption_limits = { per_day: 1, overall: 1 })],
		['a goal with its own name', 'record_names_itself', (d) => (d.shared_goals![0]!.same_name = [{ shared_goal_id: 91, differs_in: ['numbers'] }])],
		['a confirmed contribution', 'candidate_stated_as_confirmed', (d) => (d.shared_goals![0]!.contribution.state = 'confirmed_source')],
		['confirmed rewards', 'candidate_stated_as_confirmed', (d) => (d.shared_goals![0]!.rewards.state = 'confirmed_source')]
	])('are not taken with %s', async (_, code, change) => {
		const { report } = await load(change);
		expect(report.status).not.toBe('accepted');
		expect(report.issues.map((i) => i.code)).toContain(code);
	});
});

describe('controls and settings', () => {
	it('have each key once, in our words', async () => {
		const { projection } = await load();
		expect(get(projection, '94').keys).toEqual({
			state: 'confirmed_source',
			value: [
				{ device: 'keyboard', key: 'space' },
				{ device: 'keyboard', key: 'g' },
				{ device: 'gamepad', key: 'face_bottom' },
				{ device: 'mouse', key: 'wheel_up' },
				{ device: 'keyboard', key: 'digit_1' }
			],
			reasons: []
		});
		expect(get(projection, '95')).toMatchObject({ keys: { state: 'not_observed', value: null, reasons: ['no_default_key'] }, onBindingScreen: null });
	});
	it('leave out a key without a word, and say so to the operator only', async () => {
		const { report, projection } = await load((d) => (d.controls![0]!.default_keys.contexts = [{ keys: [{ device: 'keyboard', input: 'IntKey' }] }]));
		expect(report.issues).toContainEqual(expect.objectContaining({ level: 'warning', code: 'unknown_key' }));
		expect(JSON.stringify(projection)).not.toContain('IntKey');
	});
	it('have words that are the same in every language for every language', async () => {
		const { projection } = await load();
		const [place] = get(projection, '96').places.value;
		expect(wordsOf(projection, place.category)).toBe('Kite Display');
		expect(place.options.map((o: LabelRef) => wordsOf(projection, o))).toEqual(['Soft', '640x480', 'not_given']);
		expect(projection!.labels.filter((l) => l.text === '640x480').map((l) => l.locale).sort()).toEqual(['en', 'ja']);
	});
});

describe('texts beside names', () => {
	it('of signs and phrases show a gap as one', async () => {
		const { projection } = await load();
		const sign = wordsOf(projection, get(projection, '97').texts[0]);
		expect(sign).toMatch(/^Kites until /);
		expect(sign).not.toContain('IntTime');
		expect(get(projection, '98').texts.map((t: LabelRef) => wordsOf(projection, t))).toEqual(['Hello there!', 'Good day!']);
	});
	it('of a place are all of its names', async () => {
		const { projection } = await load();
		expect(get(projection, '81')).toMatchObject({ nameCount: 2 });
		expect(get(projection, '81').placeNames.map((n: LabelRef) => wordsOf(projection, n))).toEqual(['Upper Mill', 'Lower Mill']);
	});
	it('about gifts keep the scripts apart, by what is given', async () => {
		const { projection } = await load();
		const { value } = get(projection, '21').giftReactions;
		expect(value.map((r: { to: object }) => r.to)).toEqual([
			{ target: to('item', '11') },
			{ target: to('character', '22') },
			{ options: [to('item', '11'), to('character', '22')] },
			{ tags: [expect.objectContaining({ role: 'any', state: 'resolved' })] }
		]);
		expect(value[0].oneOf.map((s: LabelRef[]) => s.map((t) => wordsOf(projection, t)))).toEqual([['A stone! For me?', 'It is warm.'], ['Hello there!']]);
		expect(value[3].oneOf).toEqual([[{ state: 'unavailable' }]]);
	});
});

describe('an announcement', () => {
	it('is an event with texts of its own or of a sign', async () => {
		const { projection } = await load();
		const { activity, scenario } = get(projection, '85');
		expect(activity.participation).toEqual({ state: 'confirmed_source', value: { basis: null, texts: [{ field: 'description' }], pause: [], numbers: null }, reasons: [] });
		expect(activity.rules.value.texts).toEqual([{ sign: get(projection, '97').texts[0] }, { state: 'unavailable' }]);
		expect(activity.rewards.state).toBe('not_observed');
		expect(activity).not.toHaveProperty('scopeOpen');
		expect(scenario).toEqual({ state: 'candidate', value: true, reasons: ['announcement_linked_by_name', 'no_name_for_players'] });
	});
	it('does not take the text of another record', async () => {
		const { report } = await load((d) => (d.announcements![0]!.activity.rules.texts = [{ text_key: 'IntGoalText', reference_state: 'resolved' }]));
		expect(report.issues.map((i) => i.code)).toContain('text_of_another_record');
	});
	it('leaves a tutorial without an activity', async () => {
		const { projection } = await load();
		expect(get(projection, '84').activity ?? null).toBeNull();
	});
});

describe('a character', () => {
	it('that is called a person and a spirit has both, and what each rests on', async () => {
		const side = (attribute: string, tag = false) => ({
			state: 'conflict', reasons: [...(tag ? ['only_an_unexplained_tag_says_it'] : []), 'person_and_spirit_both_stated'], references: 'resolved', attribute, evidence_class: tag ? 'tag' : 'game_text',
			evidence: [tag ? { kind: 'tag', states_it: false } : { kind: 'game_text', states_it: true, text_key: 'IntNature', reference_state: 'resolved' }]
		});
		const { projection, report } = await load((d) => Object.assign(d.characters![0]!, { person: side('I30.02'), spirit: side('I30.03') }));
		expect(report.status).toBe('accepted');
		expect(get(projection, '21').nature).toEqual({ state: 'conflict', value: 'both_stated', reasons: ['person_and_spirit_both_stated'] });
		const byTag = await load((d) => Object.assign(d.characters![0]!, { person: side('I30.02', true), spirit: side('I30.03') }));
		expect(get(byTag.projection, '21').nature).toEqual({ state: 'conflict', value: 'person_by_tag', reasons: ['person_and_spirit_both_stated'] });
	});
	it('has whom an objective names beside its aim, which the quest itself does not say', async () => {
		const { projection, report } = await load();
		expect(get(projection, '21').relations[1]).toEqual({ kind: 'aim', others: [{ who: to('character', '22'), quests: [to('quest', '31')] }], withoutId: 0, spoiler: true, unsaid: true });
		expect(report.issues.map((i) => i.code)).not.toContain('relation_not_on_quest_page');
		// Not if the quest is of somebody else.
		const other = await load((d) => d.characters![1]!.relations = [d.characters![0]!.relations.find((r: { relation: string }) => r.relation === 'target_in_quest_of')]);
		expect(other.report.issues).toContainEqual(expect.objectContaining({ code: 'relation_not_on_quest_page', count: 1 }));
	});
	it('has a figure like it apart from its relations', async () => {
		const { projection } = await load();
		expect(get(projection, '21').lookalike).toEqual({ state: 'candidate', value: [to('quest', '31')], reasons: ['same_name_key_identity_not_stated'] });
		expect(get(projection, '22').lookalike).toBeNull();
	});
	it('is not taken with such a figure and no warning about the story', async () => {
		const { report } = await load((d) => (d.characters![0]!.relations.at(-1).spoiler = false));
		expect(report.issues.map((i) => i.code)).toContain('value_contradicts_its_state');
	});
});

describe('an item', () => {
	it('has the words that are shown with it among its classes', async () => {
		const { projection } = await load();
		expect(get(projection, '12').classification.map((c: { kind: string }) => c.kind)).toEqual(['rarity', 'shown_term', 'series']);
	});
	it('has what was seen of another one as an inference, and nothing of its own is closed by it', async () => {
		const { projection } = await load((d) => (d.items![0]!.inferred_from_game = [inferred()]));
		expect(get(projection, '11').inferredFromGame).toEqual([{ what: 'holding_limit', value: 40, seenOf: to('item', '12') }]);
		expect(get(projection, '11')).not.toHaveProperty('seenInGame');
	});
	it('leaves out an inference about a part that it cannot name', async () => {
		const { projection, report } = await load((d) => (d.items![0]!.inferred_from_game = [inferred({ what: 'level_points', meaning: null })]));
		expect(get(projection, '11')).not.toHaveProperty('inferredFromGame');
		expect(report.issues).toContainEqual(expect.objectContaining({ level: 'warning', code: 'inference_not_shown' }));
	});
});

describe('what the game client does', () => {
	it('with an item in the menu for selling is kept for each setting', async () => {
		const { projection } = await load();
		const says = (settings: number, unlock: object | null) => ({ settings, claim: { state: 'confirmed_source', value: { listed: true, unlock }, reasons: [] } });
		expect(get(projection, '11').sellMenu).toEqual([says(2, null), says(1, { of: 'materials', item: { state: 'unavailable' } })]);
		expect(get(projection, '12').sellMenu).toBeNull();
	});
	it('with too many things has the numbers by level and its words, a number of the game as a gap', async () => {
		const { projection } = await load();
		const { state, value } = get(projection, '51').buildingLimits;
		expect([state, value.area, value.counted.length]).toEqual(['confirmed_source', 'house', 1]);
		const [limit] = value.limits;
		expect(limit).toMatchObject({ tags: [{ role: 'no', state: 'resolved' }], levels: [{ from: 1, number: 40 }, { from: 3, number: 50 }] });
		const textsOf = (l: { label: number }) => projection!.labels.filter((r) => r.label === l.label && r.locale === 'en').map((r) => r.text);
		expect(textsOf(limit.full)).toEqual(['No more kites']);
		expect(limit.texts).toHaveLength(1);
		expect(textsOf(limit.texts[0])[0]).toMatch(/^Only .* kites fit\.$/);
		expect(JSON.stringify(projection)).not.toContain('IntCap');
	});
	it.each<[string, (d: Fixture['datasets']) => void]>([
		['an unlock of nothing', (d) => (d.items![0]!.sell_menu[1].after_unlock = null)],
		['levels that go down', (d) => d.progressions![0]!.building_limits.limits[0].levels.reverse()],
		['a limit without a number', (d) => (d.progressions![0]!.building_limits.limits[0].levels = [])]
	])('is not taken with %s', async (_, change) => {
		const { report } = await load(change);
		expect(report.issues).toContainEqual(expect.objectContaining({ level: 'rejected', code: 'value_contradicts_its_state' }));
	});
});
