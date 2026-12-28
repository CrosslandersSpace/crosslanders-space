import type { Festival, ItemSystems, WebGuildRole } from '../../contracts/systems.ts';
import type { EntityRef, Slot, Target } from '../../contracts/web.ts';

/** Invented, like everything in `sample.ts`: one of each system, with every state that a page can meet. */
const to = (type: EntityRef['type'], id: string): Target => ({ state: 'resolved', ref: { type, id } });
const slot = (id: string, value: number | null): Slot => ({
	kind: 'target',
	target: to('item', id),
	conditional: false,
	tags: [],
	quantity: value === null ? { state: 'not_given' } : { state: 'given', value }
});
const grade = { state: 'resolved', label: 1 } as const;
const kind = { state: 'resolved', label: 2 } as const;
const nameless = { state: 'no_text' } as const;

/** By item. */
export const sampleSystems: Record<'1' | '2', ItemSystems> = {
	'1': {
		resource: [
			{
				settings: 1,
				classes: { state: 'confirmed_source', value: [{ group: 'family', ...kind }, { group: 'type', ...nameless }], reasons: [] },
				season: { state: 'candidate', value: [kind], reasons: [] },
				rarity: { state: 'confirmed_source', value: [grade], reasons: [] }
			},
			{
				settings: 2,
				classes: { state: 'confirmed_source', value: [{ group: 'tier', ...grade }], reasons: [] },
				season: { state: 'not_observed', value: null, reasons: [] },
				rarity: { state: 'conflict', value: [grade, kind], reasons: ['several_rarity_tags'] }
			}
		],
		harvestSource: [
			{ settings: 1, tool: { state: 'confirmed_source', value: to('item', '2'), reasons: ['tool_step_meaning_unverified'] } },
			{ settings: 1, tool: { state: 'not_observed', value: null, reasons: [] } },
			{
				settings: 1,
				tool: { state: 'confirmed_source', value: to('item', '2'), reasons: ['tool_step_lists_no_lower_step'] },
				steps: [
					{ step: to('item', '1'), meaning: 'required' },
					{ step: to('item', '1'), meaning: 'better_with' },
					{ step: { state: 'unavailable' }, meaning: null }
				]
			}
		],
		emote: [
			{
				settings: 1,
				nameState: 'confirmed_source',
				appearance: { state: 'confirmed_source', value: ['icon', 'emote_definition'], reasons: [] },
				motion: { play: 'loop', parts: [{ phase: 'enter', seconds: 1.5 }, { phase: 'loop', seconds: 4.3333 }], persons: 2, music: true },
				acquisition: {
					state: 'candidate',
					value: [
						{ method: 'level_unlock', viaKind: 'progression', via: to('progression', '8'), quantity: { state: 'not_given' }, level: 2 },
						{ method: 'reward_table', viaKind: 'reward_table', via: { state: 'unresolved' }, quantity: { state: 'given', value: 1 }, level: null }
					],
					reasons: ['reward_table_grantor_not_found']
				}
			}
		],
		mount: [
			{
				settings: 1,
				nameState: 'candidate',
				appearance: { state: 'candidate', value: ['blueprint'], reasons: [] },
				acquisition: { state: 'not_observed', value: null, reasons: ['no_acquisition_in_client_config'] },
				movement: { state: 'not_observed', value: null, reasons: ['no_movement_value_per_mount_in_files'] }
			}
		]
	},
	'2': {
		placement: {
			state: 'conflict',
			value: [
				{ tags: [kind, nameless], surface: null, surfaceState: 'disputed', surfaceByTag: ['wall'], settings: 1 },
				{ tags: [kind], surface: 'ceiling', surfaceState: 'inferred', surfaceByTag: [], settings: 2 }
			],
			reasons: ['surface_tag_and_code_disagree']
		},
		footprint: {
			state: 'candidate',
			value: { axisBasis: 'inferred_from_originals', sizes: [{ depth: 0, width: 3, height: 2, settings: 1 }] },
			reasons: []
		},
		seenOn: { state: 'candidate', value: [{ how: 'furniture', times: 2 }, { how: 'no_item', times: 3 }], reasons: ['seen_in_set_pieces_is_no_rule'] },
		seenAs: { state: 'candidate', value: [{ how: 'as_given', times: 4 }, { how: 'quarter_turn', times: 1 }], reasons: ['seen_in_set_pieces_is_no_rule'] },
		offering: [
			{
				settings: 1,
				recipients: {
					state: 'confirmed_source',
					value: { kinds: ['npc', 'beacon'], recipients: [to('character', '3'), { state: 'unavailable' }] },
					reasons: []
				},
				suitability: {
					state: 'confirmed_source',
					value: {
						preferences: [
							{ recipient: to('character', '3'), preferences: ['favorite'] },
							{ recipient: { state: 'unresolved' }, preferences: [] }
						],
						minLevel: 4,
						maxLevel: null
					},
					reasons: []
				},
				cost: { state: 'candidate', value: [[slot('1', 30)]], reasons: [] },
				contribution: { state: 'candidate', value: { amount: 70, unit: 'recipient_progression_points', rewards: [slot('1', 900)] }, reasons: ['amount_as_shown_award_not_observed'] }
			}
		],
		building: [
			{
				settings: 1,
				nameState: 'confirmed_source',
				materials: {
					state: 'confirmed_source',
					value: [
						[slot('1', 6), { kind: 'condition', tags: [{ role: 'all', ...kind }], matches: null, quantity: { state: 'given', value: 2 } }],
						[slot('2', null)]
					],
					reasons: []
				},
				placement: {
					state: 'candidate',
					value: [{ tags: [kind], surface: null, surfaceState: 'not_read', surfaceByTag: [], settings: 1 }],
					reasons: []
				}
			}
		],
		house: [
			{
				settings: 1,
				state: 'confirmed_source',
				value: { number: { state: 'not_given' }, purchase: [[slot('1', 40)]] },
				reasons: []
			}
		]
	}
};

export const sampleFestival: Festival = {
	nameState: 'confirmed_source',
	levels: { state: 'confirmed_source', value: 1, reasons: [] },
	rewards: { state: 'confirmed_source', value: [{ level: 1, entries: [slot('2', 700)] }], reasons: [] },
	period: {
		state: 'candidate',
		value: [{ days: 14, statedBy: ['announcement', 'progression'] }],
		reasons: ['length_from_text_only', 'single_run_not_stated']
	}
};

export const sampleRole: WebGuildRole = {
	type: 'guild_role',
	id: '13',
	role: { state: 'confirmed_source', value: { name: true, description: true, permissions: false }, reasons: [] },
	limits: { proposals: 6, stashes: 3, storageDeletes: 0 }
};
