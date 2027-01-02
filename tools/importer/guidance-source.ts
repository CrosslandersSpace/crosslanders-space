/** The records of landmarks, tournaments, tutorials and announcements in a product export. PRIVATE like `source.ts`. */
import { BETTER, CONDITIONS_READ, DIFFERENCES, PLACE_KINDS } from '../../src/lib/contracts/guidance.ts';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { EMPTY_CLAIM_STATES } from '../../src/lib/contracts/systems.ts';
import { count, flag, id, ignored, key, list, nullable, object, oneOf, optional, type Decoded, type Decoder } from './decode.ts';
import { claimed, referenceState, thing } from './claim-source.ts';
import { announcementActivity, landmarkFacts, scenario, statedPeriods, tournamentActivity, tutorialActivity } from './recorded-source.ts';
import { inferredFromGame, seenInGame } from './seen-source.ts';
import { standsIn } from './stands-source.ts';
import { entry } from './systems-source.ts';

/** Nobody has seen a value here yet. The first one needs a person to look at it. */
const nothingYet: Decoder<null> = (v, at, ctx) => {
	if (v !== null) ctx.problems.hold('unknown_value', at);
	return null;
};
const notRead = oneOf(['not_read']);
const notGiven = oneOf(['not_given']);
/** `not_read`: there is a number that nobody has interpreted. */
const silentOrNotRead = oneOf(['not_given', 'not_read']);

const name = claimed({ name_key: nullable(key), languages_without_text: nullable(list(oneOf(LOCALES))) });
/** Which texts have gaps or symbols. The texts themselves show that. */
const templates = ignored;

export const guidanceDatasets = {
	landmarks: object({
		id,
		name,
		templates,
		...landmarkFacts,
		inferred_from_game: inferredFromGame,
		seen_in_game: seenInGame('discovered_by', 'is_there'),
		...standsIn,
		states: object({ location: notRead, discovery: notRead, facilities: notRead })
	}),
	tournaments: object({
		id,
		name,
		description_key: nullable(key),
		entry: claimed({
			submitted_item: nullable(object(thing)),
			/** Checks of the client. All of these came together, and nobody has read the last one. */
			obtained_after_start: optional(nullable(flag)),
			length_seconds: optional(nullable(count)),
			better_than_own_entry: optional(nullable(flag)),
			better: optional(nullable(oneOf(BETTER))),
			final_ranking: optional(nothingYet)
		}),
		rewards: claimed({
			places: nullable(
				list(
					object({
						place_kind: oneOf(PLACE_KINDS),
						place_number: count,
						/** The setting that the kind was inferred from. */
						raw_percent_flag: flag,
						entries: nullable(list(entry))
					})
				)
			)
		}),
		activity: tournamentActivity,
		inferred_from_game: inferredFromGame,
		seen_in_game: seenInGame('awarded_quantity'),
		stated_periods: statedPeriods,
		same_title: list(object({ tournament_id: id, differs_in: list(oneOf(DIFFERENCES)) })),
		templates,
		states: object({ schedule: notRead, limits: notRead, player_requirements: notRead })
	}),
	tutorials: object({
		id,
		texts: claimed({
			steps: nullable(
				list(
					object({
						step: count,
						messages: list(
							object({
								default_key: nullable(key),
								gamepad_key: nullable(key),
								keyboard_key: nullable(key),
								touch_key: nullable(key)
							})
						)
					})
				)
			)
		}),
		hint: object({
			state: oneOf(EMPTY_CLAIM_STATES),
			reasons: list(key),
			references: oneOf(['not_applicable']),
			steps: nothingYet
		}),
		display_conditions: claimed({ conditions_state: nullable(oneOf(CONDITIONS_READ)) }),
		/**
		 * The kinds of things that the tutorial names, the things that its conditions ask for, and which of these it is
		 * probably about. Never which function of the game it explains.
		 */
		features: optional(
			claimed({
				named_kinds: nullable(list(oneOf(['ui_element', 'input_action', 'in_condition']))),
				named_by_conditions: optional(nullable(object({ by_tags: flag, tests: list(object({ test: key, item_ids: list(id), others: count })) }))),
				subject: optional(nullable(object({ item_id: nullable(id), reference_state: referenceState })))
			})
		),
		activity: tutorialActivity,
		templates,
		states: object({ input_kinds: oneOf(['inferred_from_key_names']), player_group: notGiven })
	}),
	announcements: object({
		id,
		text: claimed({ title_key: nullable(key), description_key: nullable(key), button_key: nullable(key) }),
		regions: optional(claimed({ values: nothingYet })),
		period: optional(claimed({ start: nothingYet, end: nothingYet })),
		source: optional(claimed({ source_kind: nullable(oneOf(['client_definition'])) })),
		activity: announcementActivity,
		scenario,
		templates,
		states: object({
			origin: oneOf(['client_definition']),
			region: silentOrNotRead,
			period: silentOrNotRead,
			currently_shown: notGiven
		})
	})
};
export type GuidanceDataset = keyof typeof guidanceDatasets;
/** Older packages are complete without these. */
export const GUIDANCE_SCHEMA = 58;
export type GuidanceRecords = { [K in GuidanceDataset]: Decoded<(typeof guidanceDatasets)[K]>[] };
