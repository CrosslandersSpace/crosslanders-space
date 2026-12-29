/** Fields of a product export that later packages add to records. PRIVATE like `source.ts`. */
import { ACCEPT_BASES } from '../../src/lib/contracts/details.ts';
import { TAG_ROLES } from '../../src/lib/contracts/web.ts';
import { count, id, int, key, list, nullable, object, oneOf, optional, type Decoded, type Decoder } from './decode.ts';
import { claimed, itemRef, referenceState, tag, thing } from './claim-source.ts';

/** A field for something that nobody has read yet. A value there is news, so it holds the package. */
const nothing: Decoder<null> = (v, at, ctx) => {
	if (v !== null) ctx.problems.hold('unknown_value', at);
	return null;
};
export const condition = object({ item_id: thing.item_id, reference_state: thing.reference_state, choice: thing.choice, tag_refs: list(object({ role: oneOf(TAG_ROLES), ...tag })) });
const conditions = nullable(list(condition));

/** Beside a text about a state. What it counts is not known, so it goes no further. Other numbers mean that it was read wrongly. */
const messageNumber: Decoder<number> = (v, at, ctx) => {
	const n = int(v, at, ctx);
	if (n < 1 || n > 4) ctx.problems.hold('unknown_value', at);
	return n;
};
/** Kinds of files. The website says nothing about them. */
const PALETTE_ASSETS = ['lut', 'accent_lut', 'pattern', 'material'] as const;
export const itemDye = optional(
	list(
		object({
			config_items: count,
			settings: claimed({
				accepts: conditions,
				accent_accepts: conditions,
				parts: nullable(list(object({ part: int, accepts: conditions, default_dye: nullable(itemRef) }))),
				palette: nullable(
					object({
						named_assets: list(oneOf(PALETTE_ASSETS)),
						tag_refs: list(object(tag)),
						/** Which colours glow. No page asks for it: the 3D views have it from the models. */
						glow: optional(nullable(object({ slots: list(count), accent_slots: optional(list(count)) })))
					})
				)
			}),
			default_dye: optional(claimed({ dye: nullable(itemRef) }))
		})
	)
);

const xp = nullable(list(object({ ...tag, xp: int })));
export const giftXp = optional(nullable(claimed({ base: xp, favorite: xp, like_percent: nullable(int), dislike_percent: nullable(int) })));

export const statusMessages = optional(
	nullable(
		claimed({
			lists: nullable(
				list(
					object({
						levels: list(
							object({ level: count, header_key: nullable(key), body_key: nullable(key), raw_number: nullable(messageNumber) })
						)
					})
				)
			),
			/** `client_program`: when the game shows which list was read in its program. */
			list_use: nullable(oneOf(['unknown', 'client_program'])),
			raw_number_meaning: nullable(oneOf(['unknown', 'severity']))
		})
	)
);

const period = nullable(oneOf(['one_time', 'daily', 'weekly']));
export const questCandidates = {
	recipe_unlock: optional(
		nullable(
			claimed({
				entries: nullable(
					list(
						object({
							item_id: nullable(id),
							reference_state: referenceState,
							recipe: object({ recipe_id: nullable(id), reference_state: referenceState }),
							basis: oneOf(['gift_recipe_reward_label', 'recipe', 'recipe_bundle'])
						})
					)
				)
			})
		)
	),
	accept_candidate: optional(nullable(claimed({ basis: nullable(oneOf(ACCEPT_BASES)), condition: nothing }))),
	repeat_rule: optional(nullable(claimed({ basis: nullable(oneOf(['internal_name_label', 'errand_group', 'name_key', 'quest_text'])), label: period, rule: nothing }))),
	refresh: optional(
		nullable(
			claimed({
				period_labels: nullable(list(object({ basis: oneOf(['errand_group', 'name_key', 'quest_text']), label: period }))),
				refresh_time: nothing
			})
		)
	)
};

export type ConditionSource = Decoded<typeof condition>;
export type DyeSource = NonNullable<Decoded<typeof itemDye>>;
export type GiftXpSource = NonNullable<Decoded<typeof giftXp>>;
export type StatusSource = NonNullable<Decoded<typeof statusMessages>>;
export type CandidatesSource = { [K in keyof typeof questCandidates]: Decoded<(typeof questCandidates)[K]> };
