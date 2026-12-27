/** The records of game systems in a product export. PRIVATE like `source.ts`. */
import {
	ASSET_KINDS,
	AXIS_BASES,
	CLAIM_STATES,
	EMPTY_CLAIM_STATES,
	PHASES,
	PLAYS,
	RECIPIENT_KINDS,
	RESOURCE_GROUPS,
	SURFACES,
	SURFACE_STATES
} from '../../src/lib/contracts/systems.ts';
import { ACQUISITION_METHODS, LABEL_GAPS, TAG_ROLES, VIA_KINDS } from '../../src/lib/contracts/web.ts';
import {
	count,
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
import { Rejected } from './problems.ts';

/**
 * A value with its state. `not_recorded` is not among the states: it holds the package. The fields
 * of the value are all null when there is none; `systems.ts` checks that.
 */
export const claimed = <S extends Record<string, Decoder<unknown>>>(shape: S) =>
	object({
		state: oneOf([...CLAIM_STATES, ...EMPTY_CLAIM_STATES]),
		reasons: list(key),
		/** Whether the original value was understood. For display there is `reference_state`. */
		references: oneOf(['resolved', 'unresolved', 'not_applicable']),
		...shape
	});

const flag: Decoder<boolean> = (v, at, ctx) => {
	if (typeof v !== 'boolean') throw new Rejected('invalid_field', `${at} (line ${ctx.line})`);
	return v;
};

export const referenceState = oneOf(['resolved', 'unavailable', 'unresolved']);
const itemRef = object({ item_id: nullable(id), reference_state: referenceState });
const recipientRef = { recipient_id: nullable(id), reference_state: referenceState };
const tagState = oneOf(['resolved', ...LABEL_GAPS]);
const tag = {
	reference_state: tagState,
	tag: nullable(key),
	/** Which tag it is, if it has no text. Absent in older exports. */
	target_ref: optional(object({ dataset: key, id: key }))
};
const tagRefs = nullable(list(object(tag)));

export const thing = {
	item_id: nullable(id),
	reference_state: nullable(referenceState),
	choice: nullable(list(itemRef)),
	tag_refs: list(object({ role: oneOf(TAG_ROLES), ...tag }))
};
const cost = object({ ...thing, quantity: nullable(count) });
export const entry = object({ ...thing, entry_quantity: nullable(count) });
const options = nullable(list(list(cost)));

const name = claimed({ name_key: nullable(key) });
const placement = claimed({
	conditions: nullable(
		list(
			object({
				placeable_tag_refs: list(object(tag)),
				surface: nullable(oneOf(SURFACES)),
				surface_state: oneOf(SURFACE_STATES),
				surface_by_tag: list(nullable(oneOf(SURFACES))),
				/** A code without a confirmed meaning. */
				surface_code: nullable(int),
				config_items: count
			})
		)
	),
	surface_basis: nullable(oneOf(['inferred_from_originals'])),
	limits_state: nullable(oneOf(['unknown']))
});
const seconds: Decoder<number> = (v, at, ctx) => {
	if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Rejected('invalid_field', `${at} (line ${ctx.line})`);
	return v;
};
/** From schema 62 on: what the files say about how an emote plays. */
const emoteDefinition = object({
	play: oneOf(PLAYS),
	parts: list(object({ phase: oneOf(PHASES), seconds })),
	/** Left out: what the game does with the music is not known. */
	synced_to_music: ignored,
	/** Left out: only stated for some, so nothing follows from it for the others. */
	persons: ignored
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
							relation: oneOf(ACQUISITION_METHODS.map((m) => `acquire_${m}` as const)),
							target_kind: oneOf([...VIA_KINDS, 'none']),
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
	placement: optional(placement),
	footprint: optional(
		claimed({
			unit: nullable(oneOf(['cell'])),
			cells_basis: nullable(oneOf(['read_from_original'])),
			axis_basis: nullable(oneOf(AXIS_BASES)),
			footprints: nullable(
				list(object({ depth: count, width: count, height: count, config_items: count }))
			),
			shape_state: nullable(oneOf(['unknown'])),
			rotation_state: nullable(oneOf(['unknown']))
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
	)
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
		)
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
		})
	}),
	harvest_sources: object({
		id,
		variants: variants({ tool_setting: claimed({ tool: nullable(itemRef) }) }),
		states: object({ resources: oneOf(['not_given']) })
	}),
	offerings: object({
		id,
		variants: variants({
			recipients: claimed({
				kinds: nullable(list(nullable(oneOf(RECIPIENT_KINDS)))),
				recipients: nullable(list(object(recipientRef)))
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
					amount_unit: nullable(oneOf(['unknown'])),
					reward_entries: nullable(list(entry))
				})
			)
		}),
		states: object({ beacon_total: oneOf(['not_given']) })
	}),
	guild_roles: object({
		id,
		role: claimed({
			name_key: nullable(key),
			description_key: nullable(key),
			permissions_key: nullable(key)
		}),
		states: object({ permission_values: oneOf(['not_read']) })
	})
};
export type SystemDataset = keyof typeof systemDatasets;
/** Older packages are complete without these. The checker of the export has the same limit. */
export const SYSTEMS_SCHEMA = 58;

export type CostSource = Decoded<typeof cost>;
export type EntrySource = Decoded<typeof entry>;
export type SystemRecords = { [K in SystemDataset]: Decoded<(typeof systemDatasets)[K]>[] };
export type ItemSystemsSource = { [K in keyof typeof itemSystems]?: Decoded<(typeof itemSystems)[K]> };
