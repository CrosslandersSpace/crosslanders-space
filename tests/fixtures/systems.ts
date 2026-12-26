/** Adds the game systems that exports have from schema 55 on. Everything is invented. */
import { withStates, type Fixture } from './package.ts';

type Row = Record<string, unknown>;
export const claim = (state: string, value: Row, reasons: string[] = [], references: string | null = 'not_applicable'): Row => ({
	state,
	reasons,
	references,
	...value
});
const thing = (item_id: number | null, over: Row = {}): Row => ({
	item_id,
	reference_state: item_id === null ? null : 'resolved',
	choice: null,
	tag_refs: [],
	...over
});
const tag = () => ({ tag: 'int_tag', reference_state: 'resolved' });
const nameless = () => ({ tag: null, reference_state: 'no_text' });
const name = () => claim('confirmed_source', { name_key: 'IntNameKey' }, ['missing_locales'], 'resolved');

export function withSystems(f: Fixture): void {
	withStates(f);
	f.manifest.schema_version = 55;
	const [pebble, lamp] = f.datasets.items!;
	const extra = (id: number, config: string): Row => ({
		...structuredClone(pebble!),
		id,
		config_names: [config]
	});
	const [kit, wave, wall] = [extra(13, 'int_kit'), extra(14, 'int_wave'), extra(15, 'int_wall')];
	f.datasets.items!.push(kit, wave, wall);

	Object.assign(lamp!, {
		placement: claim(
			'candidate',
			{
				conditions: [
					{
						placeable_tag_refs: [tag(), nameless()],
						surface: 'wall',
						surface_state: 'inferred',
						surface_by_tag: ['wall'],
						surface_code: 7001,
						config_items: 1
					}
				],
				surface_basis: 'inferred_from_originals',
				limits_state: 'unknown'
			},
			['placement_rules_not_extracted', 'surface_not_checked_in_game']
		),
		footprint: claim(
			'candidate',
			{
				unit: 'cell',
				cells_basis: 'read_from_original',
				axis_basis: 'inferred_from_originals',
				footprints: [{ depth: 0, width: 3, height: 2, config_items: 1 }],
				shape_state: 'unknown',
				rotation_state: 'unknown'
			},
			['axes_not_checked_in_game']
		)
	});
	Object.assign(wall, {
		placement: claim('not_applicable', { conditions: null, surface_basis: null, limits_state: null }, ['surface_material']),
		footprint: claim(
			'not_applicable',
			{ unit: null, cells_basis: null, axis_basis: null, footprints: null, shape_state: null, rotation_state: null },
			['surface_material']
		)
	});
	Object.assign(kit, {
		building: [
			{
				config_items: 1,
				name: name(),
				materials: claim(
					'confirmed_source',
					{
						options: [
							[
								{ ...thing(11), quantity: 6 },
								{ ...thing(null, { tag_refs: [{ role: 'all', ...tag() }] }), quantity: 2 }
							],
							[
								{
									...thing(null, {
										choice: [
											{ item_id: 11, reference_state: 'resolved' },
											{ item_id: null, reference_state: 'unavailable' }
										]
									}),
									quantity: null
								}
							]
						]
					},
					[],
					'resolved'
				),
				placement: claim(
					'candidate',
					{
						conditions: [
							{ placeable_tag_refs: [tag()], surface: null, surface_state: 'not_read', surface_by_tag: [], surface_code: null, config_items: 1 }
						],
						surface_basis: null,
						limits_state: 'unknown'
					},
					['placement_rules_not_extracted']
				)
			}
		],
		house: [
			{
				config_items: 1,
				...claim(
					'confirmed_source',
					{ name_key: 'IntNameKey', number: null, number_state: 'not_given', purchase_options: [[{ ...thing(11), quantity: 40 }]] },
					['prerequisites_not_read'],
					'resolved'
				)
			}
		]
	});
	const gained = (named_assets: string[], acquisition: Row) => [
		{ config_items: 2, name: name(), appearance: claim('candidate', { named_assets }, ['blueprint_not_extracted']), acquisition }
	];
	const way = { relation: 'acquire_level_unlock', target_kind: 'progression', quantity: null, level: 2, option: null };
	Object.assign(wave, {
		emote: gained(
			['icon', 'emote_definition'],
			claim(
				'candidate',
				{
					ways: [
						{ ...way, target_id: 51, reference_state: 'resolved' },
						{ ...way, relation: 'acquire_reward_table', target_kind: 'reward_table', target_id: null, reference_state: 'unresolved', quantity: 1, level: null }
					]
				},
				['reward_table_grantor_not_found'],
				'unresolved'
			)
		),
		mount: gained(['blueprint'], claim('not_observed', { ways: null }, ['no_acquisition_in_client_config'])).map((m) => ({
			...m,
			movement: claim('not_observed', { values: null }, ['no_movement_value_per_mount_in_files'])
		}))
	});

	Object.assign(f.datasets, {
		festivals: [
			{
				progression_id: 51,
				name: name(),
				progression: claim('confirmed_source', { levels: 2 }, [], 'resolved'),
				rewards: claim(
					'confirmed_source',
					{ levels: [{ level: 2, entries: [{ ...thing(12), entry_quantity: 700 }] }] },
					['raw_entry_quantity_not_awarded_quantity'],
					'resolved'
				)
			}
		],
		resources: [
			{
				id: 11,
				variants: [
					{
						config_items: 1,
						classes: claim('confirmed_source', { tag_refs: [{ group: 'family', ...tag() }, { group: null, ...nameless() }] }, [], 'resolved'),
						season: claim('candidate', { tag_refs: [tag()] }, ['season_tag_only_availability_not_stated'], 'resolved'),
						rarity: claim('conflict', { tag_refs: [tag(), nameless()] }, ['several_rarity_tags'], 'resolved')
					},
					{
						config_items: 3,
						classes: claim('confirmed_source', { tag_refs: [{ group: 'tier', ...tag() }] }, [], 'resolved'),
						season: claim('not_observed', { tag_refs: null }, ['no_season_tag']),
						rarity: claim('not_observed', { tag_refs: null }, ['no_rarity_tag'])
					}
				],
				states: { season_use: 'classification_only', availability: 'not_given', tool: 'not_given' }
			}
		],
		harvest_sources: [
			{
				id: 11,
				variants: [
					{ config_items: 1, tool_setting: claim('confirmed_source', { tool: { item_id: 12, reference_state: 'resolved' } }, ['tool_step_meaning_unverified'], 'resolved') },
					{ config_items: 1, tool_setting: claim('not_observed', { tool: null }, ['no_tool_stated']) }
				],
				states: { resources: 'not_given' }
			}
		],
		offerings: [
			{
				id: 12,
				variants: [
					{
						config_items: 1,
						recipients: claim(
							'confirmed_source',
							{
								kinds: ['npc', 'spirit', null],
								recipients: [
									{ recipient_id: 21, reference_state: 'resolved' },
									{ recipient_id: 11, reference_state: 'resolved' },
									{ recipient_id: null, reference_state: 'unavailable' }
								]
							},
							[],
							'resolved'
						),
						suitability: claim(
							'confirmed_source',
							{
								preferences: [{ recipient_id: 21, reference_state: 'resolved', favorite: true, like: false, dislike: false }],
								min_level: 5,
								max_level: null
							},
							[],
							'resolved'
						),
						offering_cost: claim('candidate', { options: [[{ ...thing(11), quantity: 30 }]] }, ['offering_cost_options'], 'resolved'),
						contribution: claim(
							'candidate',
							{ amount: 70, amount_unit: 'unknown', reward_entries: [{ ...thing(11), entry_quantity: 900 }] },
							['amount_unit_unverified']
						)
					}
				],
				states: { beacon_total: 'not_given' }
			}
		],
		guild_roles: [
			{
				id: 71,
				role: claim(
					'confirmed_source',
					{ name_key: 'IntRoleName', description_key: 'IntRoleDescription', permissions_key: null },
					['permission_codes_not_read'],
					'resolved'
				),
				states: { permission_values: 'not_read' }
			}
		]
	});
	const text = (dataset: string, id: number, field: string, words: string) => ({ dataset, id, field, key: `IntSys_${id}_${field}`, text: words });
	for (const [locale, words] of [
		['en', ['Lantern Night', 'Gardener', 'A <I>{IntRole}</> tends {IntCount} beds.', 'Path Kit', 'Wave', 'Reed Wall']],
		['ja', ['灯りの夜', '庭師', '{IntRole}は{IntCount}つの花壇を世話する。', '小道キット', '手を振る', '葦の壁']]
	] as const)
		f.datasets[`localization/${locale}`]!.push(
			text('festivals', 51, 'name', words[0]),
			text('guild_roles', 71, 'name', words[1]),
			text('guild_roles', 71, 'description', words[2]),
			text('items', 13, 'name', words[3]),
			text('items', 14, 'name', words[4]),
			text('items', 15, 'name', words[5])
		);
}
