/** Adds the facts that exports got last, beside everything that they had before. Everything is invented. */
import { withDetails } from './details.ts';
import { withGuidance } from './guidance.ts';
import type { Fixture } from './package.ts';
import { claim } from './systems.ts';

type Row = Record<string, unknown>;
const textRef = (text_key: string | null) => ({ text_key, reference_state: text_key === null ? 'unavailable' : 'resolved' });
export const trade = (mark: string, config_items = 1): Row => ({ ...claim('candidate', { marks: [mark] }, ['name_of_tag_only'], 'resolved'), config_items });
/** The same where the program was read. */
export const offered = (mark: string, gift_menu: boolean): Row => ({ ...claim('confirmed_source', { marks: [mark], gift_menu }, [], 'resolved'), config_items: 1 });
/** What the number of an item (99 in the fixture) was seen to be. */
export const seen = (value = 99, meaning = 'holding_limit'): Row => ({ by: 'Owner', reported_on: '2026-01-05', value, meaning });
export const limit = (over: Row = {}): Row => ({ meaning: 'holding_limit', state: 'confirmed_observation', reasons: [], references: 'not_applicable', observed: [seen()], config_items: 1, ...over });
const silent = (value: Row) => claim('not_observed', value, ['not_stated', 'scope_not_decided']);

/** The same package without them: what an older export has. */
export const beforeRecorded = (f: Fixture) => withDetails(f, withGuidance);
export function withRecorded(f: Fixture): void {
	beforeRecorded(f);
	const d = f.datasets;
	const [pebble, lamp] = d.items!;
	pebble!.purchase_condition = [1, 2].map((config_items) => ({
		...claim('unknown', { condition: null }, ['no_condition_field_in_purchase_options', 'rest_of_config_not_understood']),
		config_items
	}));
	pebble!.trade_marks = [trade('not_tradable'), trade('tradable', 2)];
	lamp!.max_stack_meaning = [limit()];
	const used = (text_key: string, reasons: string[] = []) => ({ ...claim(reasons.length > 0 ? 'candidate' : 'confirmed_source', { text_key }, reasons, 'resolved'), config_items: 1, reference_state: 'resolved' });
	pebble!.how_to_use = [used('IntRub'), used('IntPress', ['use_only_stated_in_a_text']), used('IntRub')];
	lamp!.how_to_use = [used('IntRub')];
	lamp!.inspect_texts = [
		{ config_items: 2, texts: [textRef('IntHum'), textRef(null)] },
		{ config_items: 1, texts: [textRef('IntHum')] }
	];
	d.glossary!.push(...['IntRub', 'IntPress', 'IntHum'].map((key) => ({ key, group: 'IntGroup', item_texts: { items: { how_to_use: 1 }, stated: { use: 'int_rub' } } })));
	const words = (id: string, text: string) => ({ dataset: 'glossary', id, field: 'text', key: id, text });
	f.datasets['localization/en']!.push(words('IntRub', 'Rub it on a <b>stone</>.'), words('IntPress', 'Takes {IntHands} hands.'), words('IntHum', 'It hums.'));
	lamp!.cooperation = [{ ...claim('candidate', { mark: 'cooperative_source', effect_state: 'not_given' }, ['effect_not_confirmed'], 'resolved'), config_items: 1 }];
	d.resources![0]!.respawn = [{ ...claim('unknown', { interval: null }, ['no_respawn_field_in_resource_entry', 'rest_of_config_not_understood']), config_items: 4 }];
	Object.assign(d.progressions![0]!, {
		beacon_states: claim(
			'candidate',
			{
				states: [
					{ header_key: 'IntHeader', body_key: 'IntBody', shown_in: [{ list: 0, level: 0 }, { list: 0, level: 1 }] },
					{ header_key: null, body_key: 'IntBody', shown_in: [{ list: 0, level: 2 }] }
				],
				list_use: 'unknown',
				current_state: null
			},
			['selection_rule_not_in_config'],
			'resolved'
		),
		friend_levels: claim('candidate', { basis: 'progression_levels', points_basis: 'per_level', point_unit: 'unknown' }, ['between_players_not_stated', 'point_unit_unknown'], 'resolved')
	});
	d.festivals![0]!.period = claim(
		'candidate',
		{ lengths: [{ value: 14, unit: 'day', stated_by: ['announcement', 'progression'] }], length_of: 'festival', start: null, end: null, time_zone: null, realm: null },
		['dates_not_in_config', 'length_from_text_only', 'single_run_not_stated'],
		'resolved'
	);
	d.guild_roles![0]!.role_items = claim(
		'candidate',
		{ items: [{ item_id: 11, reference_state: 'resolved' }, { item_id: null, reference_state: 'unavailable' }], numbers_state: 'given_not_understood' },
		['numbers_not_understood'],
		'resolved'
	);
	d.tournaments![0]!.activity = {
		definition_kind: 'tournament',
		name: claim('candidate', { name_key: 'IntContestName' }, ['scope_not_decided'], 'resolved'),
		participation: claim('candidate', { basis: 'entry', texts: null, pause_texts: null }, ['condition_on_submitted_item_inferred', 'scope_not_decided'], 'resolved'),
		rules: claim('candidate', { texts: [textRef('IntContestDescription')], numbers_state: 'given_not_understood' }, ['number_meaning_not_shown', 'scope_not_decided', 'stated_in_a_text'], 'resolved'),
		rewards: claim('candidate', { basis: 'rewards', texts: [textRef('IntContestDescription')] }, ['place_meaning_inferred', 'scope_not_decided'], 'resolved')
	};
	d.tutorials![0]!.activity = {
		definition_kind: 'tutorial',
		name: claim('not_observed', { name_key: null }, ['no_name_key', 'scope_not_decided']),
		participation: silent({ basis: null, texts: null, pause_texts: null }),
		rules: claim('candidate', { texts: ['IntGlidePad', 'IntGlideKeys', null].map(textRef), numbers_state: null }, ['scope_not_decided', 'stated_in_a_text'], 'resolved'),
		rewards: silent({ basis: null, texts: null })
	};
	Object.assign(d.landmarks![0]!, {
		discovery: claim(
			'candidate',
			{
				condition: null,
				box_cells: [{ cells: 24 }, { cells: 16 }, { cells: 12 }],
				box_use: 'unknown',
				axis_basis: 'not_given',
				general_texts: ['IntGlide', 'IntElsewhere'].map(textRef),
				settings_state: 'given_not_understood'
			},
			['condition_not_stated_for_landmark', 'general_text_is_guidance', 'settings_not_understood']
		),
		place: claim('confirmed_source', { place_type: 'landmark', name_key: 'IntMillName', name_count: 3 }, ['which_place_has_which_name_not_given'], 'resolved')
	});
	d.quests![0]!.member_gate = claim('candidate', { gate: 'cozy_club_member', basis: 'objective_name' }, ['name_of_objective_only'], 'resolved');
	const event = (festival: Row | null, reason: string) =>
		claim('candidate', { treated_as: 'festival_quest', treated_as_state: 'confirmed_source', festival, dates: null }, [reason]);
	const festival = { progression_id: 51, state: 'candidate', basis: 'announcement_icon', reference_state: 'resolved' };
	d.quests![0]!.event = event(festival, 'festival_by_icon_dates_not_in_config');
	d.quests![1]!.event = event(null, 'festival_quest_by_client_which_and_dates_not_in_config');
}
