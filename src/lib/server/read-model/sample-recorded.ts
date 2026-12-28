import type { ActivityPart } from '../../contracts/recorded.ts';
import { NAME_GAP } from '../../contracts/name-gap.ts';
import type { EntityRef, LabelRow, WebEntity } from '../../contracts/web.ts';
import { sampleSeen } from './sample-seen.ts';

/** Invented, like everything in `sample.ts`: the facts that exports got last, on the records that they are about. */
const to = (type: EntityRef['type'], id: string) => ({ state: 'resolved', ref: { type, id } });
const silent = (): ActivityPart => ({ state: 'not_observed', value: null, reasons: [] });
const calm = { title: { state: 'resolved', label: 4 }, body: { state: 'resolved', label: 5 } } as const;

/** Texts of items: one with a gap, one in English alone. */
export const sampleItemTexts: LabelRow[] = [
	{ label: 31, locale: 'en', text: 'Rub it on a sample stone.' },
	{ label: 31, locale: 'ja', text: 'サンプルの石にこすり付ける。' },
	{ label: 32, locale: 'en', text: `Takes ${NAME_GAP.en} hands.` },
	{ label: 32, locale: 'ja', text: `${NAME_GAP.ja}人の手が必要。` },
	{ label: 33, locale: 'en', text: 'It hums.' }
];

/** By ID. A record that is not here has null: the export says nothing about it. */
const FACTS: Record<string, object> = {
	'1': {
		checkedLimit: [
			{ state: 'confirmed_observation', reasons: [], meaning: 'holding_limit', seen: [{ meaning: 'holding_limit', value: 50, reported: { year: 2026, month: 1, day: 5 } }] }
		],
		howToUse: [
			{ state: 'candidate', value: { state: 'resolved', label: 31 }, reasons: ['use_only_stated_in_a_text'] },
			{ state: 'confirmed_source', value: { state: 'resolved', label: 32 }, reasons: [] }
		],
		inspectTexts: [{ state: 'resolved', label: 33 }, { state: 'unavailable' }],
		tradeMarks: [
			{ settings: 1, claim: { state: 'candidate', value: ['not_tradable'], reasons: ['name_of_tag_only'] } },
			{ settings: 2, claim: { state: 'candidate', value: ['tradable'], reasons: ['name_of_tag_only'] } }
		],
		cooperation: [{ settings: 1, claim: { state: 'candidate', value: 'cooperative_source', reasons: ['effect_not_confirmed'] } }],
		respawn: [{ state: 'unknown', value: null, reasons: ['no_respawn_field_in_resource_entry', 'rest_of_config_not_understood'] }],
		moreSources: [
			{ state: 'confirmed_source', value: [{ kind: 'acquire_recycle', entries: 40 }], reasons: [] },
			{ state: 'candidate', value: [{ kind: 'shop_section', target: to('character', '3') }], reasons: ['shop_section_does_not_say_it_is_sold'] }
		],
		moreUses: [
			{
				state: 'confirmed_source',
				value: [
					{ kind: 'recycle_for', target: to('item', '2'), quantity: 3 },
					{ kind: 'collect_for', tags: [{ role: 'any', state: 'resolved', label: 2 }], published: 6 },
					{ kind: 'needed_by', target: { state: 'unavailable' }, times: 4 },
					{ kind: 'dyes', entries: 25, byCondition: true, tags: [{ role: 'all', state: 'resolved', label: 2 }], colours: 'accent' }
				],
				reasons: []
			},
			{ state: 'candidate', value: [{ kind: 'song_for', target: to('item', '2') }], reasons: ['link_meaning_only_from_pattern'] }
		]
	},
	'2': {
		sellMenu: [
			{ settings: 1, claim: { state: 'confirmed_source', value: { listed: true, unlock: null }, reasons: [] } },
			{ settings: 1, claim: { state: 'confirmed_source', value: { listed: true, unlock: { of: 'materials', item: { state: 'unavailable' } } }, reasons: [] } }
		],
		purchaseCondition: [{ state: 'unknown', value: null, reasons: ['no_condition_field_in_purchase_options', 'rest_of_config_not_understood'] }],
		moreSources: [{ state: 'not_observed', value: null, reasons: ['world_object_without_item_category'] }]
	},
	'3': {
		nature: { state: 'candidate', value: 'spirit', reasons: ['only_an_unexplained_tag_says_it'] },
		relations: [{ kind: 'speaks', others: [], withoutId: 1 }],
		sameName: { state: 'candidate', value: 2, reasons: ['same_name_key_identity_not_stated'] },
		lookalike: { state: 'candidate', value: [to('quest', '5')], reasons: ['same_name_key_identity_not_stated'] },
		giftReactions: {
			state: 'confirmed_source',
			value: [
				{ to: { target: to('item', '1') }, oneOf: [[{ state: 'resolved', label: 69 }, { state: 'resolved', label: 70 }], [{ state: 'resolved', label: 67 }]] },
				{ to: { tags: [{ role: 'any', state: 'resolved', label: 2 }] }, oneOf: [[{ state: 'unavailable' }]] }
			],
			reasons: []
		}
	},
	'4': {
		memberGate: { state: 'candidate', value: 'cozy_club_member', reasons: ['name_of_objective_only'] },
		specialActivity: { state: 'candidate', value: { festival: to('progression', '14') }, reasons: ['festival_by_icon_dates_not_in_config'] }
	},
	'5': { specialActivity: { state: 'candidate', value: { festival: null }, reasons: ['festival_quest_by_client_which_and_dates_not_in_config'] } },
	'7': { stations: [{ state: 'candidate', value: [to('item', '1'), { state: 'unavailable' }], reasons: ['station_only_from_menu_category'] }] },
	'9': {
		beaconStates: {
			state: 'candidate',
			value: [
				{ title: null, body: null, shownIn: [{ list: 0, level: 0 }, { list: 2, level: 0 }] },
				{ ...calm, shownIn: [0, 1, 2].flatMap((list) => [1, 2].map((level) => ({ list, level }))) }
			],
			reasons: ['selection_rule_not_in_config']
		}
	},
	'10': {
		friendLevels: { state: 'candidate', value: true, reasons: ['between_players_not_stated'] },
		buildingLimits: {
			state: 'confirmed_source',
			value: {
				area: 'house',
				counted: [[{ role: 'all', state: 'resolved', label: 2 }]],
				limits: [
					{ tags: [{ role: 'no', state: 'resolved', label: 2 }], levels: [1, 2, 3, 4, 5, 6, 7].map((from) => ({ from, number: from * 50 })), full: { state: 'resolved', label: 74 }, texts: [{ state: 'resolved', label: 75 }] },
					{ tags: [{ role: 'all', state: 'resolved', label: 2 }], levels: [{ from: 1, number: 12 }], full: { state: 'resolved', label: 74 }, texts: [{ state: 'unavailable' }] }
				]
			},
			reasons: []
		}
	},
	'13': {
		items: {
			state: 'candidate',
			value: { items: [{ state: 'resolved', ref: { type: 'item', id: '1' } }, { state: 'unavailable' }], numbers: 'given_not_understood' },
			reasons: ['numbers_not_understood']
		}
	},
	'15': {
		found: {
			state: 'candidate',
			value: { box: [24, 24, 12], guidance: [{ state: 'resolved', ref: { type: 'tutorial', id: '18' } }], settings: 'given_not_understood' },
			reasons: ['condition_not_stated_for_landmark', 'settings_not_understood']
		},
		nameCount: 3,
		placeNames: [{ state: 'resolved', label: 71 }, { state: 'no_text', label: 73 }, { state: 'unavailable' }]
	},
	'19': {
		activity: {
			participation: { state: 'confirmed_source', value: { basis: null, texts: [{ field: 'description' }], pause: [], numbers: null }, reasons: [] },
			rules: { state: 'candidate', value: { basis: null, texts: [{ sign: { state: 'resolved', label: 65 } }], pause: [], numbers: null }, reasons: ['sign_linked_by_name'] },
			rewards: silent()
		},
		scenario: { state: 'candidate', value: true, reasons: ['announcement_linked_by_name', 'no_name_for_players'] }
	},
	'17': {
		activity: {
			scopeOpen: true,
			participation: { state: 'candidate', value: { basis: 'entry', texts: [], pause: [], numbers: null }, reasons: ['condition_on_submitted_item_inferred'] },
			rules: { state: 'candidate', value: { basis: null, texts: [{ field: 'description' }], pause: [], numbers: 'given_not_understood' }, reasons: [] },
			rewards: { state: 'candidate', value: { basis: 'rewards', texts: [], pause: [], numbers: null }, reasons: ['place_meaning_inferred'] }
		}
	},
	'18': {
		activity: {
			participation: silent(),
			rules: { state: 'candidate', value: { basis: null, texts: [{ message: 1 }], pause: [{ state: 'unavailable' }], numbers: null }, reasons: [] },
			rewards: silent()
		}
	}
};
const FIELDS: Partial<Record<WebEntity['type'], string[]>> = {
	item: ['howToUse', 'inspectTexts', 'purchaseCondition', 'tradeMarks', 'sellMenu', 'cooperation', 'moreSources', 'moreUses'],
	recipe: ['stations'],
	character: ['nature', 'relations', 'sameName', 'lookalike', 'giftReactions'],
	quest: ['memberGate', 'specialActivity'],
	progression: ['beaconStates', 'friendLevels', 'buildingLimits'],
	guild_role: ['items'],
	landmark: ['found', 'nameCount', 'placeNames'],
	tournament: ['activity'],
	tutorial: ['activity'],
	announcement: ['activity', 'scenario']
};
export const withFacts = (entities: WebEntity[]): WebEntity[] =>
	entities.map((e) => ({ ...e, ...Object.fromEntries((FIELDS[e.type] ?? []).map((f) => [f, null])), ...FACTS[e.id], ...(sampleSeen[e.id] && { seenInGame: sampleSeen[e.id] }) }) as WebEntity);
