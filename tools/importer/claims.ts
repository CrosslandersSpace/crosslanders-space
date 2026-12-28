/** Values with a state: what `systems.ts` and `guidance.ts` have in common. */
import { CLAIM_REASONS, type Claim, type ClaimReason, type ClaimState } from '../../src/lib/contracts/systems.ts';
import type { EntityType, LabelRef, Slot, Target } from '../../src/lib/contracts/web.ts';
import { Rejected, type Problems } from './problems.ts';
import type { CostSource, EntrySource } from './systems-source.ts';

export type ReferenceState = 'resolved' | 'unavailable' | 'unresolved';
/** What `project.ts` knows about the package. */
export type Resolver = {
	/** The state and the ID must agree, and a resolved ID must be in the package. */
	target: (state: ReferenceState | null, id: number | null, where: string, ...allowed: EntityType[]) => Target;
	label: (state: LabelRef['state'], tag: string | null, where: string, target?: { dataset: string; id: string }) => LabelRef;
	typeOf: (id: number) => EntityType | undefined;
	problems: Problems;
};

/** Codes that say nothing beyond what the page always says about the field. */
const SILENT = new Set([
	'amount_unit_unverified',
	'axes_not_checked_in_game',
	// The page says it beside every length.
	'dates_not_in_config',
	'general_text_is_guidance',
	'id_from_data_label',
	// In some language: a text of another one stands there, and the page says so.
	'blank_text',
	// Which test of a tutorial is open. The page says that the conditions are open as a whole.
	'condition_slot_not_read',
	'condition_type_not_read',
	'equipped_item_condition_not_read',
	'event_name_not_stored',
	'nearby_thing_flag_not_read',
	'objective_flag_not_read',
	'objective_name_not_stored',
	'player_state_inferred',
	'player_state_not_read',
	'quest_state_number_not_read',
	'step_condition_use_not_read',
	'tutorial_state_number_not_read',
	// The page says that the checks it lists are not all that there may be.
	'tournament_number_not_read',
	'calendar_guidance_only_acceptance_unknown',
	'blueprint_not_extracted',
	'feature_link_not_given',
	'floor_or_furniture_not_told_apart',
	'missing_locales',
	'no_name_key',
	'not_stated',
	// Every text of the record was read. The page says of each part that is missing that it is not stated.
	'texts_read_state_none',
	'record_has_no_text',
	'number_meaning_not_shown',
	'point_unit_unknown',
	// What this project counts as an activity: the page says it once.
	'scope_not_decided',
	'stated_in_a_text',
	'text_changed',
	'which_place_has_which_name_not_given',
	'world_of_text_not_given',
	'no_appearance_in_client_config',
	'no_cells_given',
	'no_button_key',
	'no_config_item',
	'no_description_key',
	'no_contribution_setting',
	'no_key',
	// The page says it once above all controls and settings.
	'platform_not_stated',
	'raw_values_not_understood',
	'no_message_text',
	'no_offering_cost',
	'no_preference_or_level',
	'no_rarity_tag',
	'no_resource_class_tag',
	'no_season_tag',
	// The page says of every item without a way or a use that none is stated.
	'no_source_field_names_the_item',
	'no_use_field_names_the_item',
	'no_title_key',
	'no_tool_stated',
	'nothing_named',
	'offering_cost_beacon_total_not_in_config',
	'offering_cost_options',
	'other_notice_not_in_config',
	'period_not_in_config',
	'permission_codes_not_read',
	'placement_rules_not_extracted',
	// The page says it beside every support.
	'place_tag_not_refused_in_client',
	'prerequisites_not_read',
	'raw_entry_quantity_not_awarded_quantity',
	'raw_number_not_read',
	'region_not_in_config',
	'season_tag_only_availability_not_stated',
	'several_footprints',
	'surface_not_checked_in_game',
	// The page says that it is not known.
	'score_not_read',
	'instrument_not_read',
	// The page counts those that have no ID.
	'other_without_character_binding',
	// Of connections, which the pages show from the records themselves.
	'giver_without_character_binding',
	'speaker_without_character_binding',
	'speaker_word_names_no_particular_spirit',
	'text_not_checked'
]);

export type Raw = { state: ClaimState; reasons: string[] };

export function claimReader({ target, label, problems }: Resolver) {
	const reasonsOf = (raw: Raw, where: string) =>
		raw.reasons.filter((r): r is ClaimReason => {
			if ((CLAIM_REASONS as readonly string[]).includes(r)) return true;
			// The list is open: the state says enough without a reason that nobody has worded yet.
			if (!SILENT.has(r)) problems.warn('unknown_reason', where);
			return false;
		});

	/** `fields`: the value as it came. All of it is null in a state without a value, and only then. */
	const claim = <T>(raw: Raw, fields: unknown[], where: string, value: () => T): Claim<T> => {
		const reasons = reasonsOf(raw, where);
		const { state } = raw;
		const empty = fields.every((f) => f === null);
		if (state === 'unknown' || state === 'not_observed' || state === 'not_applicable') {
			if (!empty) throw new Rejected('value_contradicts_its_state', where);
			return { state, value: null, reasons };
		}
		if (empty && !raw.reasons.includes('no_key')) throw new Rejected('value_contradicts_its_state', where);
		return { state, value: value(), reasons };
	};
	/** For fields that the export only ever infers: a confirmation needs a person to look at it. */
	const neverConfirmed = (raw: Raw, where: string) => {
		if (raw.state.startsWith('confirmed')) problems.hold('candidate_stated_as_confirmed', where);
	};
	/** A field that is needed whenever there is a value. */
	const given = <T>(value: T | null, where: string): T => {
		if (value === null) throw new Rejected('value_contradicts_its_state', where);
		return value;
	};
	const nameState = (raw: Raw & { name_key: string | null }, where: string): ClaimState =>
		claim(raw, [raw.name_key], where, () => null).state;

	const tagsOf = (refs: CostSource['tag_refs'], where: string) => refs.map((t) => ({ role: t.role, ...label(t.reference_state, t.tag, where, t.target_ref) }));
	const slot = (c: Omit<CostSource, 'quantity'>, amount: number | null, where: string): Slot => {
		const tags = tagsOf(c.tag_refs, where);
		const quantity = amount === null ? ({ state: 'not_given' } as const) : ({ state: 'given', value: amount } as const);
		if (c.choice !== null) {
			if (c.item_id !== null || c.reference_state !== null || tags.length > 0)
				throw new Rejected('entry_names_two_things', where);
			const items = c.choice.map((i) => target(i.reference_state, i.item_id, where, 'item'));
			return { kind: 'choice', options: items.length, items, quantity };
		}
		const item = target(c.reference_state, c.item_id, where, 'item');
		if (item.state === 'not_given' && tags.length > 0) return { kind: 'condition', tags, matches: null, quantity };
		return { kind: 'target', target: item, conditional: tags.length > 0, tags, quantity };
	};
	const costs = (options: CostSource[][] | null, where: string) =>
		(options ?? []).map((all) => all.map((c) => slot(c, c.quantity, where)));
	const entries = (list: EntrySource[], where: string) => list.map((e) => slot(e, e.entry_quantity, where));
	return { claim, neverConfirmed, given, nameState, tagsOf, slot, costs, entries };
}
