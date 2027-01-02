/** Adds the records that exports have from schema 58 on. Everything is invented. */
import type { Fixture } from './package.ts';
import { claim, withSystems } from './systems.ts';

type Row = Record<string, unknown>;
const name = (name_key: string): Row => claim('confirmed_source', { name_key, languages_without_text: [] }, [], 'resolved');
const entry = (over: Row): Row => ({ item_id: null, reference_state: null, choice: null, tag_refs: [], ...over });
const place = (place_kind: string, place_number: number, entries: Row[] | null): Row => ({
	place_kind,
	place_number,
	raw_percent_flag: place_kind === 'top_percent',
	entries
});
const contest = (id: number, twin: number, places: Row[]): Row => ({
	id,
	name: name('IntContestName'),
	description_key: 'IntContestDescription',
	entry: claim(
		'candidate',
		{ submitted_item: entry({ tag_refs: [{ role: 'all', tag: 'int_tag', reference_state: 'resolved' }] }) },
		['condition_on_submitted_item_inferred', 'other_requirements_not_read'],
		'resolved'
	),
	rewards: claim('candidate', { places }, ['place_meaning_inferred', 'raw_entry_quantity_not_awarded_quantity'], 'resolved'),
	same_title: [{ tournament_id: twin, differs_in: ['rewards'] }],
	templates: [],
	states: { schedule: 'not_read', limits: 'not_read', player_requirements: 'not_read' }
});
const message = (over: Row): Row => ({ default_key: null, gamepad_key: null, keyboard_key: null, touch_key: null, ...over });

export function withGuidance(f: Fixture): void {
	withSystems(f);
	f.manifest.schema_version = 58;
	f.validation.withheld_by_name = { landmarks: 1 };
	const pebbles = (entry_quantity: number) => entry({ item_id: 11, reference_state: 'resolved', entry_quantity });
	Object.assign(f.datasets, {
		landmarks: [
			{
				id: 81,
				name: name('IntMillName'),
				templates: [],
				states: { location: 'not_read', discovery: 'not_read', facilities: 'not_read' }
			}
		],
		tournaments: [
			contest(82, 83, [place('rank', 1, [pebbles(300)]), place('top_percent', 10, null)]),
			contest(83, 82, [place('rank', 1, [pebbles(200)])])
		],
		tutorials: [
			{
				id: 84,
				texts: claim(
					'candidate',
					{
						steps: [
							{ step: 0, messages: [message({ default_key: 'IntGlide' })] },
							{ step: 2, messages: [message({ gamepad_key: 'IntGlidePad', keyboard_key: 'IntGlideKeys' })] }
						]
					},
					['description_and_hint_not_told_apart'],
					'resolved'
				),
				hint: claim('unknown', { steps: null }, ['description_and_hint_not_told_apart']),
				display_conditions: claim('candidate', { conditions_state: 'given_not_understood' }, ['condition_types_not_understood']),
				templates: [{ text_key: 'IntGlidePad', placeholders: [], icons: ['inticon'] }],
				states: { input_kinds: 'inferred_from_key_names', player_group: 'not_given' }
			}
		],
		announcements: [
			{
				id: 85,
				text: claim('confirmed_source', { title_key: 'IntNewsTitle', description_key: 'IntNewsText', button_key: null }, [], 'resolved'),
				templates: [],
				states: { origin: 'client_definition', region: 'not_given', period: 'not_given', currently_shown: 'not_given' }
			}
		]
	});
	const icon = '<inticon action="/Game/Invented/Int_Glide.Int_Glide"/>';
	const row = (dataset: string, id: number, field: string, text: string) => ({ dataset, id, field, key: `IntGuide_${id}_${field}`, text });
	for (const [locale, w] of [
		['en', ['Old Mill', 'Kite Day', 'Bring a <Y>kite</>.', 'You can glide.', `Hold ${icon} to glide.`, 'Press <inticon/> to glide.', 'Mill News', 'It closes at {IntTime}.']],
		['ja', ['古い水車', '凧の日', '<Y>凧</>を持参。', '滑空できます。', `${icon}長押しで滑空。`, '<inticon/>で滑空。', '水車便り', '{IntTime}に閉まる。']]
	] as const)
		f.datasets[`localization/${locale}`]!.push(
			row('landmarks', 81, 'name', w[0]),
			...[82, 83].flatMap((id) => [row('tournaments', id, 'name', w[1]), row('tournaments', id, 'description', w[2])]),
			row('tutorials', 84, 'step_0_message_0_default', w[3]),
			row('tutorials', 84, 'step_2_message_0_gamepad', w[4]),
			row('tutorials', 84, 'step_2_message_0_keyboard', w[5]),
			row('announcements', 85, 'title', w[6]),
			row('announcements', 85, 'description', w[7])
		);
}
