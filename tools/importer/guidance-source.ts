/** The records of landmarks, tournaments, tutorials and announcements in a product export. PRIVATE like `source.ts`. */
import { DIFFERENCES, PLACE_KINDS } from '../../src/lib/contracts/guidance.ts';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { EMPTY_CLAIM_STATES } from '../../src/lib/contracts/systems.ts';
import { count, id, ignored, key, list, nullable, object, oneOf, type Decoded, type Decoder } from './decode.ts';
import { Rejected } from './problems.ts';
import { claimed, entry, thing } from './systems-source.ts';

const flag: Decoder<boolean> = (v, at, ctx) => {
	if (typeof v !== 'boolean') throw new Rejected('invalid_field', `${at} (line ${ctx.line})`);
	return v;
};
/** Nobody has seen a value here yet. The first one needs a person to look at it. */
const nothingYet: Decoder<null> = (v, at, ctx) => {
	if (v !== null) ctx.problems.hold('unknown_value', at);
	return null;
};
const notRead = oneOf(['not_read']);
const notGiven = oneOf(['not_given']);

const name = claimed({ name_key: nullable(key), languages_without_text: nullable(list(oneOf(LOCALES))) });
/** Which texts have gaps or symbols. The texts themselves show that. */
const templates = ignored;

export const guidanceDatasets = {
	landmarks: object({
		id,
		name,
		templates,
		states: object({ location: notRead, discovery: notRead, facilities: notRead })
	}),
	tournaments: object({
		id,
		name,
		description_key: nullable(key),
		entry: claimed({ submitted_item: nullable(object(thing)) }),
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
		display_conditions: claimed({ conditions_state: nullable(oneOf(['given_not_understood'])) }),
		templates,
		states: object({ input_kinds: oneOf(['inferred_from_key_names']), player_group: notGiven })
	}),
	announcements: object({
		id,
		text: claimed({ title_key: nullable(key), description_key: nullable(key), button_key: nullable(key) }),
		templates,
		states: object({
			origin: oneOf(['client_definition']),
			region: notGiven,
			period: notGiven,
			currently_shown: notGiven
		})
	})
};
export type GuidanceDataset = keyof typeof guidanceDatasets;
/** Older packages are complete without these. */
export const GUIDANCE_SCHEMA = 58;
export type GuidanceRecords = { [K in GuidanceDataset]: Decoded<(typeof guidanceDatasets)[K]>[] };
