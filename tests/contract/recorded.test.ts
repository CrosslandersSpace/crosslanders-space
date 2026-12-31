/** The facts that exports got last: marks, conditions without a value, states, lengths, activities, places. */
import { describe, expect, it } from 'vitest';
import { NAME_GAP } from '../../src/lib/contracts/name-gap.ts';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';
import { beforeRecorded, limit, offered, seen, trade, withRecorded } from '../fixtures/recorded.ts';

async function load(change: (f: Fixture) => void = () => {}, prepare = withRecorded) {
	const f = fixture();
	prepare(f);
	change(f);
	return withPackage(f, (root) => importPackage(root));
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each test looks at the fields of its own record
const get = (p: WebProjection | null, id: string) => p!.entities.find((e) => e.id === id) as unknown as Record<string, any>;
const to = (type: string, id: string) => ({ state: 'resolved', ref: { type, id } });
const label = { state: 'resolved', label: expect.any(Number) };

describe('the facts', () => {
	it('are read without an unknown field or reason, and nothing internal is left', async () => {
		const { report, projection } = await load();
		expect(report.status).toBe('accepted');
		for (const code of ['unknown_field', 'unknown_reason']) expect(report.issues.map((i) => i.code)).not.toContain(code);
		expect(JSON.stringify(projection)).not.toMatch(/\bint_|Int[A-Z]/);
		expect(() => assertPublic(projection!)).not.toThrow();
	});
	it('keep both marks of an item whose settings differ, each with its state', async () => {
		const { projection } = await load();
		const claim = (mark: string) => ({ state: 'candidate', value: [mark], reasons: ['name_of_tag_only'] });
		expect(get(projection, '11').tradeMarks).toEqual([{ settings: 1, claim: claim('not_tradable') }, { settings: 2, claim: claim('tradable') }]);
		expect(get(projection, '12').cooperation).toEqual([{ settings: 1, claim: { state: 'candidate', value: 'cooperative_source', reasons: ['effect_not_confirmed'] } }]);
	});
	it('keep what a limit was seen to be, with the day of the report and without who said it', async () => {
		const { projection } = await load();
		const reported = { year: 2026, month: 1, day: 5 };
		expect(get(projection, '12').checkedLimit).toEqual([
			{ state: 'confirmed_observation', reasons: [], meaning: 'holding_limit', seen: [{ meaning: 'holding_limit', value: 99, reported }] }
		]);
		expect(get(projection, '12').maxStack).toEqual({ state: 'given', value: 99 });
		expect(JSON.stringify(projection)).not.toMatch(/Owner|2026-01-05/);
		// One item says nothing about another.
		expect(get(projection, '11')).not.toHaveProperty('checkedLimit');
	});
	it.each<[string, Fixture['datasets'][string][number], object]>([
		['another number', limit({ state: 'conflict', reasons: ['observed_value_differs'], observed: [seen(40)] }), { reasons: ['observed_value_differs'], meaning: 'holding_limit', seen: [{ value: 40 }] }],
		['two meanings', limit({ state: 'conflict', reasons: ['observed_meaning_differs'], meaning: null, observed: [seen(), seen(99, 'one_stack')] }), { reasons: ['observed_meaning_differs'], meaning: null, seen: [{ meaning: 'holding_limit' }, { meaning: 'one_stack' }] }]
	])('keep the number of the files beside %s', async (_, own, expected) => {
		const { report, projection } = await load((f) => (f.datasets.items![1]!.max_stack_meaning = [own]));
		expect(report.status).toBe('accepted');
		expect(get(projection, '12')).toMatchObject({ maxStack: { state: 'given', value: 99 }, checkedLimit: [{ state: 'conflict', ...expected }] });
	});
	const read = (over = {}) => limit({ state: 'confirmed_source', observed: [], ...over });
	it('keep what the program says about the number, which nobody saw', async () => {
		const { report, projection } = await load((f) => (f.datasets.items![1]!.max_stack_meaning = [read()]));
		expect(report.status).toBe('accepted');
		expect(get(projection, '12').checkedLimit).toEqual([{ state: 'confirmed_source', reasons: [], meaning: 'holding_limit', seen: [] }]);
		// The program and what was seen in one way can differ.
		const { report: other, projection: differs } = await load(
			(f) => (f.datasets.items![1]!.max_stack_meaning = [limit({ state: 'conflict', reasons: ['observed_meaning_differs'], meaning: null, observed: [seen(99, 'one_stack')] })])
		);
		expect(other.status).toBe('accepted');
		expect(get(differs, '12').checkedLimit).toMatchObject([{ state: 'conflict', meaning: null, seen: [{ meaning: 'one_stack' }] }]);
	});
	it('keep what the menu for gifts offers beside the tag', async () => {
		const { report, projection } = await load((f) => (f.datasets.items![0]!.trade_marks = [offered('tradable', true), offered('not_tradable', false), { ...trade('tradable'), gift_menu: null }]));
		expect(report.status).toBe('accepted');
		expect(get(projection, '11').tradeMarks).toEqual([
			{ settings: 1, claim: { state: 'confirmed_source', value: ['tradable'], reasons: [] }, giftMenu: true },
			{ settings: 1, claim: { state: 'confirmed_source', value: ['not_tradable'], reasons: [] }, giftMenu: false },
			{ settings: 1, claim: { state: 'candidate', value: ['tradable'], reasons: ['name_of_tag_only'] } }
		]);
	});
	it('tell the number that the program takes from one of the files', async () => {
		const own = (n: number, value: object) => (f: Fixture) => Object.assign((f.datasets.quests![0] as unknown as { objectives: object[] }).objectives[n]!, { required_number: value });
		const { report, projection } = await load((f) => {
			own(1, { value: 1, basis: 'client_default' })(f);
			own(2, { value: 30, basis: 'config' })(f);
		});
		expect(report.status).toBe('accepted');
		expect(get(projection, '31').objectives.map((o: object) => ('required' in o ? o.required : null))).toEqual([null, { value: 1, basis: 'client' }, { value: 30, basis: 'files' }]);
		// The first one has a number in the files.
		for (const change of [own(0, { value: 1, basis: 'client_default' }), own(1, { value: 0, basis: 'config' })])
			expect((await load(change)).report.issues[0]).toMatchObject({ level: 'rejected', code: 'value_contradicts_its_state' });
	});
	it('say if what was seen is about some of the settings only', async () => {
		// The number of the item is then the largest one, and need not be that of the setting that was seen.
		const { report, projection } = await load((f) => Object.assign(f.datasets.items![1]!, { config_names: ['int_lamp', 'int_lamp_b'], max_stack_meaning: [limit({ observed: [seen(20)] })] }));
		expect(report.status).toBe('accepted');
		expect(get(projection, '12').checkedLimit).toMatchObject([{ state: 'confirmed_observation', partly: true, seen: [{ value: 20 }] }]);
	});
	it('keep what has no value without one, once for settings that say the same', async () => {
		const { projection } = await load();
		expect(get(projection, '11').purchaseCondition).toEqual([
			{ state: 'unknown', value: null, reasons: ['no_condition_field_in_purchase_options', 'rest_of_config_not_understood'] }
		]);
		expect(get(projection, '11').respawn).toMatchObject([{ state: 'unknown', value: null }]);
	});
	it('give items the texts about using and looking at them, each stored once and none by its key', async () => {
		const { projection } = await load();
		const [rub, press] = get(projection, '11').howToUse;
		expect([rub, press]).toMatchObject([
			{ state: 'confirmed_source', reasons: [], value: label },
			{ state: 'candidate', reasons: ['use_only_stated_in_a_text'], value: label }
		]);
		expect(get(projection, '11').howToUse).toHaveLength(2);
		expect(get(projection, '11').inspectTexts).toBeNull();
		// Two items with one text have one word for it.
		expect(get(projection, '12').howToUse).toEqual([rub]);
		expect(get(projection, '12').inspectTexts).toEqual([label, { state: 'unavailable' }]);
		const textsOf = (l: { label: number }) => projection!.labels.filter((r) => r.label === l.label).map((r) => r.text);
		expect(textsOf(rub.value)).toEqual(['Rub it on a stone.']);
		expect(textsOf(press.value)).toEqual([`Takes ${NAME_GAP.en} hands.`]);
	});
	it('leave out a text of an item that is not finished', async () => {
		const { projection } = await load((f) => (f.datasets['localization/en']!.find((t) => t.id === 'IntHum')!.text = 'TEMP'));
		const [hum] = get(projection, '12').inspectTexts;
		expect(projection!.labels.filter((r) => r.label === hum.label)).toEqual([]);
	});
	it('name the festival of a special activity only where the export does', async () => {
		const { projection } = await load();
		const festival = { state: 'resolved', ref: { type: 'progression', id: '51' } };
		expect(get(projection, '31').specialActivity).toEqual({ state: 'candidate', value: { festival }, reasons: ['festival_by_icon_dates_not_in_config'] });
		expect(get(projection, String(fixture().datasets.quests![1]!.id)).specialActivity).toMatchObject({ value: { festival: null }, reasons: [OPEN] });
	});
	it('tell a record without a statement from an export without the field', async () => {
		const { projection } = await load();
		expect(get(projection, '12')).toMatchObject({ tradeMarks: null, purchaseCondition: null });
		// Only a resource can be there again.
		expect(get(projection, '12')).not.toHaveProperty('respawn');
		expect(get(projection, '32').memberGate).toBeNull();
		expect(get(projection, '83').activity).toBeNull();
		const { projection: older, report } = await load(undefined, beforeRecorded);
		expect(report.status).toBe('accepted');
		expect(get(older, '12')).not.toHaveProperty('checkedLimit');
		for (const [id, fields] of Object.entries({
			'11': ['howToUse', 'inspectTexts', 'tradeMarks', 'purchaseCondition', 'cooperation', 'respawn'],
			'31': ['memberGate', 'specialActivity'],
			'51': ['beaconStates', 'friendLevels'],
			'71': ['items'],
			'81': ['found', 'nameCount'],
			'82': ['activity'],
			'84': ['activity']
		}))
			for (const field of fields) expect(get(older, id), field).not.toHaveProperty(field);
		expect(get(older, '51').festival).not.toHaveProperty('period');
	});
	it('name each state once, with the lists that have it', async () => {
		const { projection } = await load();
		const { beaconStates, stateTexts, friendLevels } = get(projection, '51');
		expect(beaconStates).toEqual({
			state: 'candidate',
			reasons: ['selection_rule_not_in_config'],
			value: [
				{ title: label, body: label, shownIn: [{ list: 0, level: 0 }, { list: 0, level: 1 }] },
				{ title: null, body: label, shownIn: [{ list: 0, level: 2 }] }
			]
		});
		expect(beaconStates.value[0].title).toEqual(stateTexts.value[0].levels[0].title);
		expect(friendLevels).toEqual({ state: 'candidate', value: true, reasons: ['between_players_not_stated'] });
	});
	it('keep a length as what texts say', async () => {
		const { projection } = await load();
		expect(get(projection, '51').festival.period).toEqual({
			state: 'candidate',
			value: [{ days: 14, statedBy: ['announcement', 'progression'] }],
			reasons: ['length_from_text_only', 'single_run_not_stated']
		});
	});
	it('keep an item of a role that is not published as such, and that there are numbers', async () => {
		const { projection } = await load();
		expect(get(projection, '71').items.value).toEqual({ items: [to('item', '11'), { state: 'unavailable' }], numbers: 'given_not_understood' });
	});
	it('lead from an item back to the role that names it, with its state', async () => {
		const { projection } = await load();
		expect(referencesOf(projection!.entities).filter((r) => r.kind === 'guild_role')).toEqual([
			{ kind: 'guild_role', from: { type: 'guild_role', id: '71' }, to: { type: 'item', id: '11' }, state: 'candidate', condition: null, listPosition: 0 }
		]);
	});
	it('say where a record tells about the activity, never a key', async () => {
		const { projection } = await load();
		const contest = get(projection, '82').activity;
		expect(contest.participation.value).toEqual({ basis: 'entry', texts: [], pause: [], numbers: null });
		expect(contest.rules.value).toEqual({ basis: null, texts: [{ field: 'description' }], pause: [], numbers: 'given_not_understood' });
		expect(contest.rewards.value.basis).toBe('rewards');
		// Two kinds of input are one message.
		expect(get(projection, '84').activity).toEqual({
			participation: { state: 'not_observed', value: null, reasons: [] },
			rules: { state: 'candidate', value: { basis: null, texts: [{ message: 1 }, { state: 'unavailable' }], pause: [], numbers: null }, reasons: [] },
			rewards: { state: 'not_observed', value: null, reasons: [] },
			scopeOpen: true
		});
	});
	it('lead from a landmark to the tutorial with a general text, and count its names', async () => {
		const { projection } = await load();
		expect(get(projection, '81')).toMatchObject({
			discovery: 'not_read',
			found: { state: 'candidate', value: { box: [24, 16, 12], guidance: [to('tutorial', '84')], settings: 'given_not_understood' } },
			nameCount: 3
		});
	});
	it('say how a landmark is discovered, and what its box is for, once that is known', async () => {
		const found = (over: Record<string, unknown>) => load((f) => Object.assign(f.datasets.landmarks![0]!.discovery, { state: 'confirmed_source', reasons: [], ...over }));
		expect(get((await found({ condition: 'entering_area', box_use: 'discovers' })).projection, '81').found).toMatchObject({ state: 'confirmed_source', value: { how: 'entering_area', boxDiscovers: true, box: [24, 16, 12] } });
		const start = get((await found({ condition: 'found_from_start' })).projection, '81').found;
		expect(start).toMatchObject({ state: 'confirmed_source', value: { how: 'found_from_start' } });
		expect(start.value).not.toHaveProperty('boxDiscovers');
		expect((await found({ condition: 'found_from_start', box_use: 'discovers' })).report.status).toBe('rejected');
	});
	it('keep what the name of an objective says as a candidate', async () => {
		expect(get((await load()).projection, '31').memberGate).toEqual({ state: 'candidate', value: 'cozy_club_named', reasons: ['name_of_objective_only'] });
		const needed = () => load((d) => Object.assign(d.datasets.quests![0]!.member_gate, { state: 'confirmed_source', basis: 'client_program', reasons: [] }));
		expect(get((await needed()).projection, '31').memberGate).toEqual({ state: 'confirmed_source', value: 'cozy_club_needed', reasons: [] });
		// Only the program of the game confirms it.
		const { report } = await load((d) => (d.datasets.quests![0]!.member_gate.state = 'confirmed_source'));
		expect(report.issues.map((i) => i.code)).toContain('candidate_stated_as_confirmed');
	});
});

type Change = (d: Fixture['datasets'], f: Fixture) => void;
const NOW = 'confirmed_source';
const OPEN = 'festival_quest_by_client_which_and_dates_not_in_config';
describe('a package is held', () => {
	it.each<[string, string, Change]>([
		['a condition for buying', 'unknown_value', (d) => (d.items![0]!.purchase_condition[0].condition = { level: 2 })],
		['a time until something is there again', 'unknown_value', (d) => (d.resources![0]!.respawn[0].interval = 5)],
		['a new meaning of a limit', 'unknown_value', (d) => (d.items![1]!.max_stack_meaning = [limit({ meaning: 'per_day', observed: [seen(99, 'per_day')] })])],
		['another state of a limit', 'unknown_value', (d) => (d.items![1]!.max_stack_meaning[0].state = 'candidate')],
		['a new reason of a limit', 'unknown_value', (d) => (d.items![1]!.max_stack_meaning = [limit({ state: 'conflict', reasons: ['int_new'] })])],
		['another one who saw a limit', 'unknown_value', (d) => (d.items![1]!.max_stack_meaning[0].observed[0].by = 'IntSomebody')],
		['a new field of a limit', 'unknown_value', (d) => (d.items![1]!.max_stack_meaning[0].until_level = 3)],
		['a new field of what was seen', 'unknown_value', (d) => (d.items![1]!.max_stack_meaning[0].observed[0].int_place = 'IntPlace')],
		['a new mark', 'unknown_value', (d) => (d.items![0]!.trade_marks = [trade('giftable')])],
		['a known effect of a mark', 'unknown_value', (d) => (d.items![1]!.cooperation[0].effect_state = 'given')],
		['a state that holds now', 'unknown_value', (d) => (d.progressions![0]!.beacon_states.current_state = 1)],
		['a known unit of points', 'unknown_value', (d) => (d.progressions![0]!.friend_levels.point_unit = 'gift')],
		['a beginning of a festival', 'unknown_value', (d) => (d.festivals![0]!.period.start = '2026-01-01')],
		['a time zone', 'unknown_value', (d) => (d.festivals![0]!.period.time_zone = 'UTC')],
		['another unit of a length', 'unknown_value', (d) => (d.festivals![0]!.period.lengths[0].unit = 'week')],
		['a condition for discovering', 'unknown_value', (d) => (d.landmarks![0]!.discovery.condition = 'enter')],
		['a known use of the box', 'unknown_value', (d) => (d.landmarks![0]!.discovery.box_use = 'discovery')],
		['an activity of another kind', 'unknown_value', (d) => (d.quests![0]!.event.treated_as = 'int_new')],
		['dates of an activity', 'unknown_value', (d) => (d.quests![0]!.event.dates = 1)],
		['a confirmed activity', 'candidate_stated_as_confirmed', (d) => (d.quests![0]!.event.state = NOW)],
		['a new kind of gate', 'unknown_value', (d) => (d.quests![0]!.member_gate.gate = 'level')],
		['a tutorial that is called a tournament', 'unknown_value', (d) => (d.tutorials![0]!.activity.definition_kind = 'tournament')],
		['confirmed marks', 'candidate_stated_as_confirmed', (d) => (d.items![0]!.trade_marks[0].state = NOW)],
		['a confirmed effect', 'candidate_stated_as_confirmed', (d) => (d.items![1]!.cooperation[0].state = NOW)],
		['a confirmed length', 'candidate_stated_as_confirmed', (d) => (d.festivals![0]!.period.state = NOW)],
		['confirmed rules', 'candidate_stated_as_confirmed', (d) => (d.tournaments![0]!.activity.rules.state = NOW)],
		['a confirmed way to discover', 'candidate_stated_as_confirmed', (d) => (d.landmarks![0]!.discovery.state = NOW)],
		['confirmed items of a role', 'candidate_stated_as_confirmed', (d) => (d.guild_roles![0]!.role_items.state = NOW)],
		['a confirmed membership', 'candidate_stated_as_confirmed', (d) => (d.quests![0]!.member_gate.state = NOW)]
	])('for %s', async (_, code, change) => {
		const { report } = await load((f) => change(f.datasets, f));
		expect(report.status).toBe('held');
		expect(report.issues.map((i) => i.code)).toContain(code);
	});
	it.each<[string, string, Change]>([
		['a checked limit with another number', 'value_contradicts_its_state', (d) => (d.items![1]!.max_stack_meaning = [limit({ observed: [seen(40)] })])],
		['a checked limit that was seen as something else', 'value_contradicts_its_state', (d) => (d.items![1]!.max_stack_meaning = [limit({ meaning: 'one_stack' })])],
		['a conflict without a difference', 'value_contradicts_its_state', (d) => (d.items![1]!.max_stack_meaning = [limit({ state: 'conflict', reasons: ['observed_value_differs'] })])],
		['a conflict without a reason', 'value_contradicts_its_state', (d) => (d.items![1]!.max_stack_meaning = [limit({ state: 'conflict', observed: [seen(40)] })])],
		['a limit of the program that somebody saw', 'value_contradicts_its_state', (d) => (d.items![1]!.max_stack_meaning = [limit({ state: 'confirmed_source' })])],
		['a limit of the program without its meaning', 'value_contradicts_its_state', (d) => (d.items![1]!.max_stack_meaning = [limit({ state: 'confirmed_source', observed: [], meaning: null })])],
		['a gift that its tag forbids', 'value_contradicts_its_state', (d) => (d.items![0]!.trade_marks = [offered('not_tradable', true)])],
		['a gift that is not sure', 'value_contradicts_its_state', (d) => (d.items![0]!.trade_marks = [{ ...trade('tradable'), gift_menu: true }])],
		['a checked limit that nobody saw', 'value_contradicts_its_state', (d) => (d.items![1]!.max_stack_meaning = [limit({ observed: [] })])],
		['no word about a limit in its field', 'value_contradicts_its_state', (d) => (d.items![1]!.max_stack_meaning = [])],
		['a day that is none', 'invalid_field', (d) => (d.items![1]!.max_stack_meaning[0].observed[0].reported_on = '2026-02-30')],
		['a time instead of a day', 'invalid_field', (d) => (d.items![1]!.max_stack_meaning[0].observed[0].reported_on = '2026-01-05T10:00')],
		['a festival that is no festival', 'value_contradicts_its_state', (d) => (d.quests![0]!.event.festival.progression_id = 11)],
		['a festival that is said to be open', 'value_contradicts_its_state', (d) => (d.quests![0]!.event.reasons = [OPEN])],
		['no festival and no word about it', 'value_contradicts_its_state', (d) => (d.quests![1]!.event.reasons = [])],
		['a candidate without a value', 'value_contradicts_its_state', (d) => (d.tournaments![0]!.activity.participation.basis = null)],
		['a value without a claim to one', 'value_contradicts_its_state', (d) => (d.items![0]!.trade_marks[0].state = 'not_observed')],
		['a state that its list does not have', 'state_is_not_that_of_its_text', (d) => (d.progressions![0]!.beacon_states.states[1].shown_in[0].level = 0)],
		['a list that is not there', 'state_is_not_that_of_its_text', (d) => (d.progressions![0]!.beacon_states.states[0].shown_in[0].list = 9)],
		['a text of another record', 'text_of_another_record', (d) => (d.tournaments![0]!.activity.rules.texts[0].text_key = 'IntGlide')],
		['a text of an item without its key', 'reference_contradicts_its_state', (d) => (d.items![0]!.how_to_use[0].reference_state = 'unavailable')],
		['a text without its key', 'reference_contradicts_its_state', (d) => (d.tournaments![0]!.activity.rules.texts[0].text_key = null)],
		['another name of a place', 'name_of_another_record', (d) => (d.landmarks![0]!.place.name_key = 'IntOther')],
		['a box with two sides', 'box_without_three_sides', (d) => d.landmarks![0]!.discovery.box_cells.pop()],
		['a length without its text', 'length_without_its_text', (d) => (d.festivals![0]!.period.lengths[0].stated_by = [])],
		['an item that is not in the package', 'resolved_reference_is_missing', (d) => (d.guild_roles![0]!.role_items.items[0].item_id = 999)]
	])('and rejected for %s', async (_, code, change) => {
		const { report } = await load((f) => change(f.datasets, f));
		expect(report.status).toBe('rejected');
		expect(report.issues.map((i) => i.code)).toContain(code);
	});
});
