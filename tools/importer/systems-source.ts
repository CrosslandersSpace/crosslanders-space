/** The records of game systems in a product export. PRIVATE like `source.ts`. */
import {
	AMOUNT_UNITS,
	ASSET_KINDS,
	AXIS_BASES,
	FOOTPRINT_SHAPES,
	FOOTPRINT_TURNS,
	HOLDING_SIDES,
	SUPPORT_MEASURES,
	EMPTY_CLAIM_STATES,
	PHASES,
	PLAYS,
	RECIPIENT_KINDS,
	STATED_RECIPIENTS,
	RESOURCE_GROUPS,
	SEEN_AS,
	TOOL_STEPS,
	SEEN_ON,
	SURFACES,
	SURFACE_STATES
} from '../../src/lib/contracts/systems.ts';
import { ACQUISITION_METHODS, VIA_KINDS } from '../../src/lib/contracts/web.ts';
import {
	count,
	flag,
	id,
	ignored,
	int,
	key,
	list,
	nullable,
	object,
	oneOf,
	optional,
	type Decoded,
	type Decoder
} from './decode.ts';
import { claimed, itemRef, referenceState, tag, thing } from './claim-source.ts';
import { condition, itemDye } from './details-source.ts';
import { festivalPeriod, itemFacts, respawn, roleItems } from './recorded-source.ts';
import { Rejected } from './problems.ts';
import { seenInGame } from './seen-source.ts';

const recipientRef = { recipient_id: nullable(id), reference_state: referenceState };
const tagRefs = nullable(list(object(tag)));

const cost = object({ ...thing, quantity: nullable(count) });
export const entry = object({ ...thing, entry_quantity: nullable(count) });
const options = nullable(list(list(cost)));

const name = claimed({ name_key: nullable(key) });
/** Counts of what was seen in set pieces. A name that nobody has worded yet holds the package. */
const seen = <const K extends string>(names: readonly K[]) =>
	optional(
		object({
			state: oneOf(['candidate']),
			counts: (v, at, ctx): Map<K, number> => {
				if (typeof v !== 'object' || v === null || Array.isArray(v) || Object.keys(v).length === 0)
					throw new Rejected('invalid_field', `${at} (line ${ctx.line})`);
				return new Map(Object.entries(v).map(([name, n]) => [oneOf(names)(name, at, ctx), count(n, at, ctx)]));
			}
		})
	);
const placementShape = {
	conditions: nullable(
		list(
			object({
				placeable_tag_refs: list(object(tag)),
				surface: nullable(oneOf(SURFACES)),
				surface_state: oneOf(SURFACE_STATES),
				surface_by_tag: list(nullable(oneOf(['wall', 'ceiling']))),
				/** A code without a confirmed meaning. */
				surface_code: nullable(int),
				config_items: count,
				/** Only where the program of the client was read. */
				support: optional(
					list(
						object({
							ground: flag,
							items: oneOf(['any', 'selected']),
							enough: oneOf(SUPPORT_MEASURES),
							holds: list(oneOf(HOLDING_SIDES)),
							config_items: count,
							allowed: optional(list(condition)),
							excluded: optional(list(condition))
						})
					)
				)
			})
		)
	),
	surface_basis: nullable(oneOf(['client_program', 'inferred_from_originals'])),
	limits_state: nullable(oneOf(['unknown']))
};
const placement = claimed(placementShape);
const seconds: Decoder<number> = (v, at, ctx) => {
	if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Rejected('invalid_field', `${at} (line ${ctx.line})`);
	return v;
};
/** From schema 62 on: what the files say about how an emote plays. */
const emoteDefinition = object({
	play: oneOf(PLAYS),
	parts: list(object({ phase: oneOf(PHASES), seconds })),
	/** null or absent: not stated. What the game does with the music is not known. */
	synced_to_music: optional(nullable(flag)),
	/** Absent: no number is stated, which does not mean one person. */
	persons: optional(nullable(count))
});
/** Left out: it is about files, and says nothing about how a mount looks. */
const mountDefinition = list(object({ own_mesh: ignored, replaced_materials: ignored }));
const gained = <T>(definition: Decoder<T>) => ({
		config_items: count,
		name,
		appearance: optional(
			claimed({ named_assets: nullable(list(oneOf(ASSET_KINDS))), definition: optional(nullable(definition)) })
		),
		acquisition: optional(
			claimed({
				ways: nullable(
					list(
						object({
							relation: oneOf([...ACQUISITION_METHODS.map((m) => `acquire_${m}` as const), 'level_text_states_the_reward', 'gate_asks_for_the_level', 'level_opens', 'available_from_the_start']),
							/** null: the way names nothing, as with what is there from the start. */
							target_kind: nullable(oneOf(VIA_KINDS)),
							target_id: nullable(id),
							reference_state: nullable(referenceState),
							quantity: nullable(count),
							level: nullable(count),
							option: ignored
						})
					)
				)
			})
		)
});
/**
 * How a mount moves. The files name no value, so a value or a state with one is news: it holds the
 * package. That was read for certain mounts of one game version; for any other the export says
 * `not_recorded`, which is as if the field were not there.
 */
const movement = object({
	state: oneOf([...EMPTY_CLAIM_STATES, 'not_recorded']),
	reasons: list(key),
	references: nullable(oneOf(['not_applicable'])),
	values: (v, at, ctx) => {
		if (v !== null) ctx.problems.hold('unknown_value', at);
		return null;
	}
});

export const itemSystems = {
	building: optional(
		list(
			object({
				config_items: count,
				name,
				materials: optional(claimed({ options })),
				placement: optional(placement)
			})
		)
	),
	placement: optional(claimed({ ...placementShape, stands_on_in_set_pieces: seen(SEEN_ON) })),
	footprint: optional(
		claimed({
			unit: nullable(oneOf(['cell'])),
			cells_basis: nullable(oneOf(['read_from_original'])),
			axis_basis: nullable(oneOf(AXIS_BASES)),
			footprints: nullable(
				list(object({ depth: count, width: count, height: count, config_items: count, turns: optional(list(oneOf(FOOTPRINT_TURNS))) }))
			),
			shape: optional(nullable(oneOf(FOOTPRINT_SHAPES))),
			shape_state: nullable(oneOf(['unknown', 'read_in_client'])),
			rotation_state: nullable(oneOf(['unknown', 'read_in_client'])),
			/** The last two say whether the number of a turn agrees with the box: a check of the reading, not for readers. */
			boxes_in_set_pieces: seen([...SEEN_AS, 'turn_agrees', 'turn_contradicts'])
		})
	),
	mount: optional(list(object({ ...gained(mountDefinition), movement: optional(movement) }))),
	emote: optional(list(object(gained(emoteDefinition)))),
	house: optional(
		list(
			claimed({
				config_items: count,
				name_key: nullable(key),
				number: nullable(int),
				number_state: nullable(oneOf(['given_raw', 'not_given'])),
				purchase_options: options
			})
		)
	),
	dye: itemDye,
	...itemFacts
};

const variants = <S extends Record<string, Decoder<unknown>>>(shape: S) =>
	list(object({ config_items: count, ...shape }));

export const systemDatasets = {
	festivals: object({
		progression_id: id,
		name,
		progression: optional(claimed({ levels: nullable(count) })),
		rewards: optional(
			claimed({ levels: nullable(list(object({ level: count, entries: list(entry) }))) })
		),
		period: festivalPeriod
	}),
	resources: object({
		id,
		variants: variants({
			classes: claimed({
				tag_refs: nullable(list(object({ group: nullable(oneOf(RESOURCE_GROUPS)), ...tag })))
			}),
			season: optional(claimed({ tag_refs: tagRefs })),
			rarity: optional(claimed({ tag_refs: tagRefs }))
		}),
		states: object({
			season_use: oneOf(['classification_only']),
			availability: oneOf(['not_given']),
			tool: oneOf(['not_given'])
		}),
		respawn,
		seen_in_game: seenInGame('back_next_day')
	}),
	harvest_sources: object({
		id,
		variants: variants({
			tool_setting: claimed({
				tool: nullable(itemRef),
				/** null: none is named, or not read. Absent in older exports. */
				steps: optional(nullable(list(object({ item_id: nullable(id), reference_state: referenceState, meaning: nullable(oneOf(TOOL_STEPS)) }))))
			})
		}),
		states: object({ resources: oneOf(['not_given']) })
	}),
	offerings: object({
		id,
		variants: variants({
			recipients: claimed({
				kinds: nullable(list(nullable(oneOf(RECIPIENT_KINDS)))),
				recipients: nullable(list(object(recipientRef))),
				stated_recipient: optional(nullable(oneOf(STATED_RECIPIENTS))),
				stated_friend_level: optional(nullable(count))
			}),
			suitability: optional(
				claimed({
					preferences: nullable(
						list(object({ ...recipientRef, favorite: flag, like: flag, dislike: flag }))
					),
					min_level: nullable(count),
					max_level: nullable(count)
				})
			),
			offering_cost: optional(claimed({ options })),
			contribution: optional(
				claimed({
					amount: nullable(count),
					amount_unit: nullable(oneOf(AMOUNT_UNITS)),
					reward_entries: nullable(list(entry))
				})
			)
		}),
		states: object({ beacon_total: oneOf(['not_given']) }),
		seen_in_game: seenInGame('can_be_given', 'points_added')
	}),
	guild_roles: object({
		id,
		role: claimed({
			name_key: nullable(key),
			description_key: nullable(key),
			permissions_key: nullable(key),
			/** By the names of the gaps in its texts. */
			daily_limits: optional(nullable(object({ NumDailyProposals: count, NumDailyStashes: count, NumDailyStorageDeletes: count })))
		}),
		role_items: roleItems,
		states: object({ permission_values: oneOf(['not_read']), daily_limits: optional(oneOf(['read_in_client', 'not_read'])) }),
		seen_in_game: seenInGame('proposals_per_day', 'stashes_per_day', 'storage_deletes_per_day')
	})
};
export type SystemDataset = keyof typeof systemDatasets;
/** Older packages are complete without these. The checker of the export has the same limit. */
export const SYSTEMS_SCHEMA = 58;

export type CostSource = Decoded<typeof cost>;
export type EntrySource = Decoded<typeof entry>;
export type SystemRecords = { [K in SystemDataset]: Decoded<(typeof systemDatasets)[K]>[] };
export type ItemSystemsSource = { [K in keyof typeof itemSystems]?: Decoded<(typeof itemSystems)[K]> };
