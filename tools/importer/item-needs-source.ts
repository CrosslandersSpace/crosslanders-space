/** What a thing takes, and the numbers of its text, in a product export. PRIVATE like `source.ts`. */
import { NEED_GOALS } from '../../src/lib/contracts/item-needs.ts';
import { thing } from './claim-source.ts';
import { count, flag, id, key, list, nullable, object, oneOf, optional, type Decoded, type Decoder } from './decode.ts';

const number: Decoder<number> = (v, at, ctx) => (typeof v === 'number' && Number.isFinite(v) ? v : count(v, at, ctx));

export const itemNeeds = {
	takes: optional(
		nullable(
			list(
				object({
					config_items: count,
					goals: list(object({ goal: oneOf(NEED_GOALS), parts: list(object({ ...thing, quantity: count, matches: nullable(list(id)) })) }))
				})
			)
		)
	),
	/** `in_text`: the game puts it into the text where that has a gap of this name. What the others mean is not proven. */
	text_numbers: optional(nullable(list(object({ config_items: count, numbers: list(object({ name: key, value: number, in_text: flag })) })))),
	/** What one reads at the thing, with the numbers that the game puts into it. Each text has a gap for each of its numbers. */
	inspect_numbers: optional(
		nullable(list(object({ config_items: count, texts: list(object({ text_key: key, numbers: list(object({ name: key, value: number })) })) })))
	)
};
type Of<S> = { [K in keyof S]: Decoded<S[K]> };
export type ItemNeedsSource = Partial<Of<typeof itemNeeds>>;
