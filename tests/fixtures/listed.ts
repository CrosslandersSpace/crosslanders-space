/** Adds the datasets and fields of schema 70, beside everything that exports had before. Everything is invented. */
import { withLore } from './lore.ts';
import type { Fixture } from './package.ts';
import { claim } from './systems.ts';

type Row = Record<string, unknown>;
const textRef = (text_key: string | null) => ({ text_key, reference_state: text_key === null ? 'unavailable' : 'resolved' });
const name = (name_key: string | null): Row => claim('confirmed_source', { name_key }, [], 'resolved');
const thing = (over: Row): Row => ({ item_id: null, reference_state: null, choice: null, tag_refs: [], ...over });
const pebble = () => thing({ item_id: 11, reference_state: 'resolved' });
const rewards = () => claim('candidate', { entries: [{ ...pebble(), entry_quantity: 7 }] }, ['raw_entry_quantity_not_awarded_quantity'], 'resolved');
const NUMBERS = 'given_not_understood';
const COUNTED = ['stated_in_a_text', 'target_number_not_marked'];
const open = { availability: 'not_read', schedule: 'not_read', target_quantity: 'not_marked' };
const goal = (id: number, twin: number): Row => ({
	id,
	name: name('IntGoalName'),
	description_key: 'IntGoalText',
	contribution: claim('candidate', { condition: pebble(), second_condition: null, expression_state: null, numbers_state: NUMBERS }, COUNTED, 'resolved'),
	rewards: rewards(),
	bounties: id === 91 ? [{ bounty_id: 93 }] : [],
	same_name: [{ shared_goal_id: twin, differs_in: ['numbers'] }],
	templates: [],
	states: { ...open }
});
const control = (id: number, contexts: [device: string, input: string][][] | null): Row => ({
	id,
	name: name('IntControlName'),
	default_keys: claim(
		contexts ? 'confirmed_source' : 'not_observed',
		{ contexts: contexts && contexts.map((keys) => ({ keys: keys.map(([device, input]) => ({ device, input })) })), on_binding_screen: contexts && true },
		[contexts ? 'platform_not_stated' : 'no_default_key']
	),
	templates: [],
	states: { context: 'not_named', function: 'not_given', platform: 'not_given', press: 'not_named' }
});
const gift = (over: Row, ...one_of: (string | null)[][]): Row => ({ ...thing({ character_id: null, ...over }), one_of: one_of.map((script) => script.map(textRef)) });
export const inferred = (over: Row = {}): Row => ({
	attribute: 'I01.09', what: 'value', value: 40, meaning: 'holding_limit', seen_of_id: 12, basis: 'same_mechanism', state: 'inferred', ...over
});

export function withListed(f: Fixture): void {
	withLore(f);
	f.manifest.schema_version = 70;
	const d = f.datasets;
	Object.assign(d, {
		shared_goals: [goal(91, 92), goal(92, 91)],
		bounties: [
			{
				id: 93,
				name: name('IntBountyName'),
				description_key: null,
				goal: claim('candidate', { goal: { shared_goal_id: 91, reference_state: 'resolved' }, numbers_state: NUMBERS }, COUNTED, 'resolved'),
				rewards: claim('unknown', { entries: null }, ['reward_table_not_in_config']),
				templates: [],
				states: { ...open }
			}
		],
		controls: [
			control(94, [[['keyboard', 'SpaceBar'], ['keyboard', 'G']], [['keyboard', 'G'], ['gamepad', 'Gamepad_FaceButton_Bottom'], ['mouse', 'MouseScrollUp'], ['keyboard', 'One']]]),
			control(95, null)
		],
		settings: [
			{
				id: 96,
				setting: claim(
					'confirmed_source',
					{
						name_key: 'IntSettingName',
						description_key: null,
						places: [
							{
								category_key: 'IntPage',
								button_key: null,
								position: 3,
								numbers_state: NUMBERS,
								options: [
									{ option_key: 'IntOn', literal_text: null },
									{ option_key: null, literal_text: '640x480' },
									{ option_key: null, literal_text: null }
								]
							}
						]
					},
					['option_without_text_key', 'raw_values_not_understood'],
					'resolved'
				),
				templates: [],
				states: { default: 'not_named', platform: 'not_given' }
			}
		],
		signs: [{ id: 97, title_key: null, texts: [{ text_key: 'IntSignText' }], templates: [], states: { location: 'not_read', texts: 'given' } }],
		chat_expressions: [
			{
				id: 98,
				texts: [{ text_key: 'IntHello' }, { text_key: 'IntHelloAgain' }],
				templates: [],
				states: { choice_of_text: 'not_named', emote: 'not_decided', texts: 'given' }
			}
		]
	});
	Object.assign(d.announcements![0]!, {
		activity: {
			definition_kind: 'event',
			name: name('IntNewsTitle'),
			participation: claim('confirmed_source', { basis: null, texts: [textRef('IntNewsText')], pause_texts: null }, ['stated_in_a_text'], 'resolved'),
			rules: claim('candidate', { texts: [textRef('IntSignText'), textRef(null)], numbers_state: null }, ['sign_linked_by_name', 'stated_in_a_text'], 'resolved'),
			rewards: claim('not_observed', { basis: null, texts: null }, ['texts_read_state_none'])
		},
		scenario: claim('candidate', { linked_by: 'internal_name', timer_heading: textRef(null) }, ['announcement_linked_by_name', 'no_name_for_players'], 'resolved')
	});
	// It is no activity of its own any more.
	delete d.tutorials![0]!.activity;
	Object.assign(d.landmarks![0]!.place, { name_count: 2, names: ['IntPlaceOne', 'IntPlaceTwo'].map(textRef) });
	Object.assign(d.items![1]!, { shown_terms: ['int_tag'], series_term: 'int_tag' });
	const menu = (listed: boolean, unlock_of: string | null): Row =>
		claim('confirmed_source', { listed, after_unlock: unlock_of && { item_id: null, reference_state: 'unavailable' }, unlock_of }, [], 'resolved');
	d.items![0]!.sell_menu = [{ config_items: 2, ...menu(true, null) }, { config_items: 1, ...menu(true, 'materials') }];
	const tagged = (role: string) => ({ tag_refs: [{ role, tag: 'int_tag', reference_state: 'resolved' }] });
	const words = { none_remaining: textRef('IntFull'), placement: textRef('IntOnly'), storage: textRef('IntOnly') };
	d.progressions![0]!.building_limits = claim(
		'confirmed_source',
		{
			area: 'house',
			managed: [tagged('all')],
			limits: [{ ...tagged('no'), levels: [{ from_level: 1, number: 40 }, { from_level: 3, number: 50 }], ...words }]
		},
		[],
		'resolved'
	);
	const person = d.characters![0]!;
	person.gift_reactions = claim(
		'confirmed_source',
		{
			reactions: [
				gift({ item_id: 11, reference_state: 'resolved' }, ['IntThanks', 'IntWarm'], ['IntHello']),
				gift({ character_id: 22, reference_state: 'resolved' }, ['IntThanks']),
				gift({ choice: [{ item_id: 11, character_id: null, reference_state: 'resolved' }, { item_id: null, character_id: 22, reference_state: 'resolved' }] }, ['IntWarm']),
				gift({ tag_refs: [{ role: 'any', tag: 'int_tag', reference_state: 'resolved' }] }, [null])
			]
		},
		[],
		'resolved'
	);
	for (const relation of person.relations as Row[]) if (relation.relation !== 'shares_name_key_with') relation.spoiler = relation.relation === 'target_in_quest_of';
	(person.relations as Row[]).push(
		claim(
			'candidate',
			{
				attribute: 'I30.05',
				relation: 'same_key_and_looks_as_target_in',
				evidence_class: 'same_name_key_and_model',
				same_figure: 'not_stated',
				spoiler: true,
				quests: [{ quest_id: 31, reference_state: 'resolved' }],
				quests_not_in_package: 0
			},
			['same_name_key_identity_not_stated'],
			'resolved'
		)
	);
	const row = (dataset: string, id: number, field: string, key: string, text: string) => ({ dataset, id, field, key, text });
	f.datasets['localization/en']!.push(
		...[91, 92].flatMap((id) => [row('shared_goals', id, 'name', 'IntGoalName', 'Kite Harvest'), row('shared_goals', id, 'description', 'IntGoalText', 'Bring 40 kites.')]),
		row('bounties', 93, 'name', 'IntBountyName', 'Help with Kites'),
		row('controls', 94, 'name', 'IntControlName', 'Glide'),
		row('controls', 95, 'name', 'IntControlName', 'Glide'),
		row('settings', 96, 'name', 'IntSettingName', 'Kite Shadows'),
		row('settings', 96, 'place_0_category', 'IntPage', 'Kite Display'),
		row('settings', 96, 'place_0_option_0', 'IntOn', 'Soft'),
		row('signs', 97, 'text_0', 'IntSignText', 'Kites until {IntTime}.'),
		row('chat_expressions', 98, 'text_0', 'IntHello', 'Hello there!'),
		row('chat_expressions', 98, 'text_1', 'IntHelloAgain', 'Good day!'),
		row('characters', 21, 'gift_reaction_0', 'IntThanks', 'A stone! For me?'),
		row('characters', 21, 'gift_reaction_1', 'IntWarm', 'It is warm.'),
		row('characters', 21, 'gift_reaction_2', 'IntHello', 'Hello there!'),
		...(['none_remaining', 'placement', 'storage'] as const).map((part) => ({
			...row('progressions', 0, `building_limit_0_${part}`, part === 'none_remaining' ? 'IntFull' : 'IntOnly', part === 'none_remaining' ? 'No more kites' : 'Only {IntCap} kites fit.'),
			id: 'int_progression'
		})),
		row('landmarks', 81, 'place_name_0', 'IntPlaceOne', 'Upper Mill'),
		row('landmarks', 81, 'place_name_1', 'IntPlaceTwo', 'Lower Mill')
	);
}
