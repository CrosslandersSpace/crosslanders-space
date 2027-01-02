/** Shared goals, bounties, controls, settings, signs and phrases of the chat in a product export. PRIVATE like `source.ts`. */
import { DEVICES, GOAL_DIFFERENCES } from '../../src/lib/contracts/listed.ts';
import { count, flag, id, ignored, key, list, nullable, object, oneOf, optional, type Decoded } from './decode.ts';
import { claimed, referenceState, thing } from './claim-source.ts';
import { statedPeriods } from './recorded-source.ts';
import { entry } from './systems-source.ts';

const name = claimed({ name_key: nullable(key) });
const unread = nullable(oneOf(['given_not_understood']));
const rewards = claimed({ entries: nullable(list(entry)) });
const open = object({ availability: oneOf(['not_read']), schedule: oneOf(['not_read']), target_quantity: oneOf(['not_marked']) });
/** Which texts have gaps or symbols. The texts themselves show that. */
const templates = ignored;
const texts = list(object({ text_key: key }));

export const listedDatasets = {
	shared_goals: object({
		id,
		name,
		description_key: nullable(key),
		contribution: claimed({
			condition: nullable(object(thing)),
			second_condition: nullable(object(thing)),
			expression_state: unread,
			numbers_state: unread
		}),
		rewards,
		bounties: list(object({ bounty_id: id })),
		same_name: list(object({ shared_goal_id: id, differs_in: list(oneOf(GOAL_DIFFERENCES)) })),
		templates,
		states: open
	}),
	bounties: object({
		id,
		name,
		description_key: nullable(key),
		goal: claimed({
			goal: nullable(object({ shared_goal_id: nullable(id), reference_state: referenceState })),
			numbers_state: unread,
			/** Absent in older exports. null: not read. */
			redemption_limits: optional(nullable(object({ per_day: nullable(count), overall: nullable(count) })))
		}),
		rewards,
		stated_periods: statedPeriods,
		templates,
		states: open
	}),
	controls: object({
		id,
		name,
		default_keys: claimed({
			contexts: nullable(list(object({ keys: list(object({ device: oneOf(DEVICES), input: key })) }))),
			on_binding_screen: nullable(flag)
		}),
		templates,
		states: object({ context: oneOf(['not_named']), function: oneOf(['not_given']), platform: oneOf(['not_given']), press: oneOf(['not_named']) })
	}),
	settings: object({
		id,
		setting: claimed({
			name_key: nullable(key),
			description_key: nullable(key),
			places: nullable(
				list(
					object({
						category_key: key,
						button_key: nullable(key),
						position: count,
						numbers_state: unread,
						/** `literal_text`: words that stand in the settings themselves, the same in every language. */
						options: list(object({ option_key: nullable(key), literal_text: nullable(key) }))
					})
				)
			)
		}),
		templates,
		states: object({ default: oneOf(['not_named']), platform: oneOf(['not_given']) })
	}),
	signs: object({ id, title_key: nullable(key), texts, templates, states: object({ location: oneOf(['not_read']), texts: oneOf(['given']) }) }),
	chat_expressions: object({
		id,
		texts,
		templates,
		states: object({ choice_of_text: oneOf(['not_named']), emote: oneOf(['not_decided']), texts: oneOf(['given']) })
	})
};
export type ListedDataset = keyof typeof listedDatasets;
/** Older packages are complete without these. */
export const LISTED_SCHEMA = 70;
export type ListedRecords = { [K in ListedDataset]: Decoded<(typeof listedDatasets)[K]>[] };
