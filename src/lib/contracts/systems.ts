/**
 * What the website may know about systems of the game: buildings, placement, festivals, gathering,
 * offerings. The rules of `web.ts` hold here too: no string but IDs and words of a closed list.
 */
import type { SeenInGame } from './seen.ts';
import type { Dye, DyeCondition } from './details.ts';
import type { FestivalPeriod, RoleItems } from './recorded.ts';
import { ACQUISITION_METHODS, type LabelRef, type Preference, type Quantity, type Slot, type Target, type ViaKind } from './web.ts';

/** With a value. A candidate is not proven; in a conflict the game files disagree. */
export const CLAIM_STATES = ['confirmed_source', 'confirmed_observation', 'candidate', 'conflict'] as const;
/** Without a value. `not_observed`: the game files say nothing, which does not mean "none". */
export const EMPTY_CLAIM_STATES = ['unknown', 'not_observed', 'not_applicable'] as const;
export type ClaimState = (typeof CLAIM_STATES)[number] | (typeof EMPTY_CLAIM_STATES)[number];

/** What the amount of an offering counts, as the offering screen of the game client shows it. */
export const AMOUNT_UNITS = ['recipient_progression_points', 'unknown'] as const;
export type AmountUnit = (typeof AMOUNT_UNITS)[number];

/** Why a claim has its state, where a page says it. Codes that a page does not need are left out. */
export const CLAIM_REASONS = [
	'surface_material',
	'no_placeable_tag',
	'not_placeable_in_client',
	'surface_tag_and_code_disagree',
	'surface_code_not_understood',
	'only_on_item_without_placeable_tag',
	'no_craft_for',
	'no_acquisition_in_client_config',
	'reward_table_grantor_not_found',
	'tool_step_meaning_unverified',
	'no_recipient_in_config',
	'not_a_beacon_offering',
	'server_award_unverified',
	'several_season_tags',
	'several_rarity_tags',
	'condition_on_submitted_item_inferred',
	'condition_set_not_resolved',
	'other_requirements_not_read',
	'no_condition_given',
	'place_meaning_inferred',
	'no_rewards_given',
	'reward_table_not_in_config',
	'target_without_crosslanders_id',
	'description_and_hint_not_told_apart',
	'condition_types_not_understood',
	'no_condition',
	'no_movement_value_per_mount_in_files',
	'completion_reference_unresolved',
	'no_dye_settings_in_client_config',
	'no_default_dye_in_client_config',
	'tagged_no_dye',
	'default_dye_without_accepted_dyes',
	'selection_rule_not_in_config',
	'recipe_reward_label_without_recipe_reference',
	'listed_by_progression_level_condition_unconfirmed',
	'name_label_only_repeat_rule_unconfirmed',
	'period_label_only_refresh_time_unknown',
	'no_condition_field_in_purchase_options',
	'option_number_not_understood',
	'rest_of_config_not_understood',
	'name_of_tag_only',
	'effect_not_confirmed',
	'no_respawn_field_in_resource_entry',
	'between_players_not_stated',
	'numbers_not_understood',
	'length_from_text_only',
	'single_run_not_stated',
	'condition_not_stated_for_landmark',
	'settings_not_understood',
	'name_of_objective_only',
	'only_an_unexplained_tag_says_it',
	'only_an_internal_name_says_it',
	'no_class_stated',
	'same_name_key_identity_not_stated',
	'seen_in_set_pieces_is_no_rule',
	'condition_known_by_named_settings_only',
	'level_said_to_unlock_quests_condition_unconfirmed',
	'period_named_by_text_rule_unconfirmed',
	'no_harvest_settings_in_client_config',
	'harvest_settings_name_no_tool',
	'link_meaning_only_from_pattern',
	'yield_only_selected_by_tags',
	'shop_section_does_not_say_it_is_sold',
	'station_only_from_menu_category',
	'no_station_named_and_no_category_fits',
	'availability_condition_but_no_source_named',
	'world_object_without_item_category',
	'no_item_category_in_client_config',
	'target_crosslanders_id_shared',
	'final_ranking_not_read',
	'amount_as_shown_award_not_observed',
	'level_inferred_from_its_text_and_the_table_name',
	'level_only_from_the_gate_of_the_emote',
	'no_level_states_the_reward_of_the_table',
	'recipient_only_stated_in_a_text',
	'stated_level_differs_from_setting',
	'default_dye_and_no_accept_condition',
	'festival_quest_by_client_which_and_dates_not_in_config',
	'festival_by_icon_dates_not_in_config',
	'use_only_stated_in_a_text',
	'use_text_not_read',
	'no_dye_names_the_unlock_item',
	'tool_step_lists_no_lower_step',
	'needed_tool_is_in_the_object_class',
	'object_activity_is_sent_by_the_server',
	'station_recipe_list_not_in_client_config',
	'target_number_not_marked',
	'shown_target_is_sent_by_the_server',
	'time_of_overall_limit_not_known',
	'client_shows_the_entry_quantity',
	'sign_linked_by_name',
	'announcement_linked_by_name',
	'no_name_for_players',
	'person_and_spirit_both_stated',
	'no_default_key',
	'option_without_text_key',
	'quest_lists_the_unlock_not_said_to_give_it',
	'opener_not_in_client_config',
	'client_never_offers_it',
	'no_friend_level_offers_it',
	'no_item_takes_the_dye',
	'quest_only_from_the_gate_of_the_item'
] as const;
export type ClaimReason = (typeof CLAIM_REASONS)[number];

/** A value never leaves its state: whoever shows one has the other at hand. */
export type Claim<T> = { reasons: ClaimReason[] } & (
	| { state: (typeof CLAIM_STATES)[number]; value: T }
	| { state: (typeof EMPTY_CLAIM_STATES)[number]; value: null }
);

/** The side on which a thing is held. `air`: by nothing. */
export const SURFACES = ['ground', 'wall', 'ceiling', 'air', 'corner'] as const;
export type Surface = (typeof SURFACES)[number];
export const SURFACE_STATES = ['read_in_client', 'inferred', 'not_told_apart', 'unknown', 'disputed', 'not_read'] as const;
export type Placement = {
	/** Tags of the things and places it can be put on. */
	tags: LabelRef[];
	surface: Surface | null;
	/**
	 * `read_in_client`: where the program of the game puts it, which is no rule of the server. It leaves open whether
	 * a thing for the ground may stand on furniture. `surfaceByTag` is then what a tag says, and changes nothing.
	 * `not_told_apart`: on the floor or on furniture. `disputed`: `surfaceByTag` is one of two sides.
	 */
	surfaceState: (typeof SURFACE_STATES)[number];
	surfaceByTag: Surface[];
	/** For how many settings of the item this holds. */
	settings: number;
	/** Absent: not read, or the export does not say. */
	support?: Support[];
};
/** On which of its own sides a thing holds others. */
export const HOLDING_SIDES = ['above', 'beside', 'below'] as const;
export const SUPPORT_MEASURES = ['one_cell', 'every_cell'] as const;
/** On what the program of the game lets the settings of a placement stand. Never more than a candidate: the server may refuse it. */
export type Support = {
	/** Whether the ground counts. */
	ground: boolean;
	/** null: every item that holds things on that side. Otherwise one that meets one of `allowed`, if there are any, and none of `excluded`. */
	selected: { allowed: DyeCondition[]; excluded: DyeCondition[] } | null;
	/** How much of its side needs something there. */
	enough: (typeof SUPPORT_MEASURES)[number];
	holds: (typeof HOLDING_SIDES)[number][];
	settings: number;
};

/**
 * `read_in_client`: the program of the game takes the numbers for cells along the thing's own forward, right and up
 * direction. Nobody checked it in the running game.
 */
export const AXIS_BASES = ['inferred_from_originals', 'read_in_client', 'checked_in_game'] as const;
/** `box`: every cell of the three numbers is taken, whatever the model looks like. */
export const FOOTPRINT_SHAPES = ['box'] as const;
/** `quarter_turns`: depth and width change places with each one. `by_wall`: it faces away from its wall and is not turned. */
export const FOOTPRINT_TURNS = ['quarter_turns', 'by_wall'] as const;
/** Cells of the placement grid, not the size of the model. 0 is a value. */
export type Footprint = {
	axisBasis: (typeof AXIS_BASES)[number];
	/** Read in the client, and then every size has its `turns`. Absent: neither was read, and both are open. */
	shape?: (typeof FOOTPRINT_SHAPES)[number];
	sizes: { depth: number; width: number; height: number; settings: number; turns?: (typeof FOOTPRINT_TURNS)[number][] }[];
};

/** What was right below an item in the set pieces of the game. `no_item`: nothing there that is an item, so not only the floor. */
export const SEEN_ON = ['furniture', 'rug', 'building_part', 'other_item', 'no_item'] as const;
/** How the box of an item in the set pieces of the game compares with the cells of its footprint. */
export const SEEN_AS = ['as_given', 'quarter_turn', 'same_either_way', 'differs'] as const;
/** How often something was seen. Always a candidate: no rule, and nothing about what players can do. */
export type Seen<K extends string> = Claim<{ how: K; times: number }[]>;

export type Building = {
	settings: number;
	nameState: ClaimState;
	/** Several options are alternatives. */
	materials: Claim<Slot[][]> | null;
	placement: Claim<Placement[]> | null;
};

export const ASSET_KINDS = ['icon', 'emote_definition', 'exchange', 'blueprint', 'blueprint_class'] as const;
/** The last one is no way to get something: a list of the client has it for every player. */
export const GAINED_METHODS = [...ACQUISITION_METHODS, 'available_from_the_start'] as const;
export type Way = {
	method: (typeof GAINED_METHODS)[number];
	viaKind: ViaKind | 'not_given';
	via: Target;
	quantity: Quantity;
	level: number | null;
};
/** A mount or an emote. */
export type Gained = {
	settings: number;
	nameState: ClaimState;
	/** The kinds of asset that are named. What they show was not read. */
	appearance: Claim<(typeof ASSET_KINDS)[number][]> | null;
	acquisition: Claim<Way[]> | null;
};

export const PLAYS = ['loop', 'once'] as const;
export const PHASES = ['enter', 'loop', 'exit', 'once'] as const;
/**
 * `motion`: as the game files state it, not as seen in the game. Absent: the export does not have it.
 * `persons`: how many take part. Absent: no number is stated, which does not mean one. `music`: whether it is
 * set to follow the music. Absent: not stated.
 */
export type Emote = Gained & {
	motion?: {
		play: (typeof PLAYS)[number];
		parts: { phase: (typeof PHASES)[number]; seconds: number }[];
		persons?: number;
		music?: boolean;
	};
};

/** `movement` never has a value: no file states one for a single mount. Absent: the export says nothing about it. */
export type Mount = Gained & { movement?: Claim<never> };

/** `number` is a raw number of the game files. A missing one is not 1. */
export type House = Claim<{ number: Quantity; purchase: Slot[][] }> & { settings: number };

export const RESOURCE_GROUPS = ['category', 'family', 'type', 'tier'] as const;
export type Resource = {
	settings: number;
	classes: Claim<(LabelRef & { group: (typeof RESOURCE_GROUPS)[number] | 'unknown' })[]>;
	/** A tag that sorts the resource. Never a period in which it can be had. */
	season: Claim<LabelRef[]> | null;
	rarity: Claim<LabelRef[]> | null;
}[];

/** What the program of the client does with a lower step of the tool: it refuses, or it only gives a hint. */
export const TOOL_STEPS = ['required', 'better_with'] as const;
/** `meaning` null: the step is named, and the program refuses nobody. */
export type ToolStep = { step: Target; meaning: (typeof TOOL_STEPS)[number] | null };
/**
 * `tool`: a setting of the thing that is harvested. Which resources it gives is not known.
 * `steps`: as sure as `tool`. Absent: none is named, or the program was not read.
 */
export type HarvestSource = { settings: number; tool: Claim<Target>; steps?: ToolStep[] }[];

export const RECIPIENT_KINDS = ['beacon', 'npc', 'npc_onboarding', 'player', 'spirit'] as const;
export const STATED_RECIPIENTS = ['friend', 'player'] as const;
/** Cost, amount and rewards are three different things: never add or convert them. */
export type Offering = {
	settings: number;
	/** `stated`: for whom it is, and from which friend level on, where only a text says so. The level of the settings is in `suitability`. */
	recipients: Claim<{
		kinds: ((typeof RECIPIENT_KINDS)[number] | 'unknown')[];
		recipients: Target[];
		stated?: { who: (typeof STATED_RECIPIENTS)[number]; level: number | null };
	}>;
	suitability: Claim<{
		preferences: { recipient: Target; preferences: Preference[] }[];
		minLevel: number | null;
		maxLevel: number | null;
	}> | null;
	cost: Claim<Slot[][]> | null;
	/** `unit`: null without an amount. In `rewards` the quantity is the raw number of the entry. */
	contribution: Claim<{ amount: number | null; unit: AmountUnit | null; rewards: Slot[] | null }> | null;
}[];

/** What an item is in systems of the game. A missing field: this export does not say it is that. */
export type ItemSystems = {
	building?: Building[];
	placement?: Claim<Placement[]>;
	footprint?: Claim<Footprint>;
	/** Only beside a placement or a footprint. Absent: no set piece has the item, or the export does not say. */
	seenOn?: Seen<(typeof SEEN_ON)[number]>;
	seenAs?: Seen<(typeof SEEN_AS)[number]>;
	mount?: Mount[];
	emote?: Emote[];
	house?: House[];
	resource?: Resource;
	harvestSource?: HarvestSource;
	offering?: Offering;
	dye?: Dye[];
};
export const ITEM_SYSTEMS = [
	'building',
	'placement',
	'footprint',
	'mount',
	'emote',
	'house',
	'resource',
	'harvestSource',
	'offering',
	'dye'
] as const satisfies readonly (keyof ItemSystems)[];

/** What a progression of a festival is for. There are no dates in the export, only lengths in texts. */
export type Festival = {
	nameState: ClaimState;
	levels: Claim<number> | null;
	/** The quantity is the raw number of the entry, not the amount a player gets. */
	rewards: Claim<{ level: number; entries: Slot[] }[]> | null;
	/** null: the export says nothing about this one. Absent: it has no such field. */
	period?: FestivalPeriod | null;
};

/** Which texts of a role the game files name. The texts themselves are in the text rows. */
/** The names of the gaps in the texts of a role, in the order of `roleArgs`. */
export const ROLE_GAPS = ['RoleName', 'NumDailyProposals', 'NumDailyStashes', 'NumDailyStorageDeletes'] as const;
export const ROLE_LIMITS = ['proposals', 'stashes', 'storageDeletes'] as const;
/** Per day, as the program of the game client shows them. Nothing says that the server keeps to them. */
export type RoleLimits = Record<(typeof ROLE_LIMITS)[number], number>;
export type WebGuildRole = {
	type: 'guild_role';
	id: string;
	role: Claim<{ name: boolean; description: boolean; permissions: boolean }>;
	/** null: not read for this version of the game. Absent: the export has no such field. */
	limits?: RoleLimits | null;
	/** Items that its settings name. null: none. Absent: the export has no such field. */
	items?: RoleItems | null;
} & SeenInGame;
