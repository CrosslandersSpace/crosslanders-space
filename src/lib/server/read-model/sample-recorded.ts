import type { ActivityPart } from '../../contracts/recorded.ts';
import type { WebEntity } from '../../contracts/web.ts';

/** Invented, like everything in `sample.ts`: the facts that exports got last, on the records that they are about. */
const silent = (): ActivityPart => ({ state: 'not_observed', value: null, reasons: [] });
const calm = { title: { state: 'resolved', label: 4 }, body: { state: 'resolved', label: 5 } } as const;

/** By ID. A record that is not here has null: the export says nothing about it. */
const FACTS: Record<string, object> = {
	'1': {
		tradeMarks: [
			{ settings: 1, claim: { state: 'candidate', value: ['not_tradable'], reasons: ['name_of_tag_only'] } },
			{ settings: 2, claim: { state: 'candidate', value: ['tradable'], reasons: ['name_of_tag_only'] } }
		],
		cooperation: [{ settings: 1, claim: { state: 'candidate', value: 'cooperative_source', reasons: ['effect_not_confirmed'] } }],
		respawn: [{ state: 'unknown', value: null, reasons: ['no_respawn_field_in_resource_entry', 'rest_of_config_not_understood'] }]
	},
	'2': { purchaseCondition: [{ state: 'unknown', value: null, reasons: ['no_condition_field_in_purchase_options', 'rest_of_config_not_understood'] }] },
	'3': {
		nature: { state: 'candidate', value: 'spirit', reasons: ['only_an_unexplained_tag_says_it'] },
		relations: [{ kind: 'speaks', others: [], withoutId: 1 }],
		sameName: { state: 'candidate', value: 2, reasons: ['same_name_key_identity_not_stated'] }
	},
	'4': { memberGate: { state: 'candidate', value: 'cozy_club_member', reasons: ['name_of_objective_only'] } },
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
	'10': { friendLevels: { state: 'candidate', value: true, reasons: ['between_players_not_stated'] } },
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
		nameCount: 3
	},
	'17': {
		activity: {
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
	item: ['purchaseCondition', 'tradeMarks', 'cooperation'],
	character: ['nature', 'relations', 'sameName'],
	quest: ['memberGate'],
	progression: ['beaconStates', 'friendLevels'],
	guild_role: ['items'],
	landmark: ['found', 'nameCount'],
	tournament: ['activity'],
	tutorial: ['activity']
};
export const withFacts = (entities: WebEntity[]): WebEntity[] =>
	entities.map((e) => ({ ...e, ...Object.fromEntries((FIELDS[e.type] ?? []).map((f) => [f, null])), ...FACTS[e.id] }) as WebEntity);
