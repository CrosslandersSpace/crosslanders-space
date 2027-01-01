/** What was read in the shops and at the benches of the running game, in a product export. PRIVATE like `source.ts`. */
import { LISTED_HOW } from '../../src/lib/contracts/offered.ts';
import { referenceState } from './claim-source.ts';
import { count, flag, id, ignored, key, list, nullable, object, oneOf, optional, type Decoded, type Decoder } from './decode.ts';
import { day, exactly } from './recorded-source.ts';

/** How it is known which bench it was. `candidate`: by what one can make there, so no page names the bench. */
const BASES = ['named_on_screen', 'counts_match', 'candidate'] as const;
const KINDS = ['unlock', 'friend_level', 'house_rank', 'club_place', 'not_said'] as const;
const opening = exactly({ kind: oneOf(KINDS), key: optional(key), progression_id: optional(nullable(id)), level: optional(nullable(count)) });
/** What somebody knows from playing, and neither the files nor the shop say. */
const told = exactly({ told_on: day, state: oneOf(['confirmed_observation']), bought_once: flag, added_by_quest: optional(exactly({ quest_id: nullable(id), reference_state: referenceState })) });
const good = exactly({
	item_id: nullable(id),
	reference_state: referenceState,
	/** Its internal name. */
	key,
	opened_by: nullable(opening),
	/** Only of shops. */
	option: optional(count),
	quantity: optional(count),
	stock: optional(nullable(count)),
	rotates: optional(flag),
	told: optional(told)
});
export const readingDatasets = {
	game_readings: object({
		name: key,
		kind: oneOf(['shop', 'bench']),
		of: exactly({ character_id: optional(nullable(id)), item_id: nullable(id), reference_state: referenceState }),
		shop_ref: ignored,
		friendship: nullable(object({ progression_id: nullable(id), reference_state: referenceState })),
		bench_basis: nullable(oneOf(BASES)),
		read_on: list(day),
		game_version: ignored,
		state: oneOf(['read_in_game']),
		/** That it is not all. The site says so wherever it shows one. */
		reasons: list(oneOf(['not_all_goods'])),
		goods: list(good),
		/** What stood there on other days, where that was something else. The newest first. */
		earlier: optional(list(exactly({ read_on: list(day), goods: list(good) })))
	})
};
export const offeredFields = {
	/** The places in `game_readings`, which has all of it. */
	in_game_readings: optional(list(object({ reading: key, position: count, earlier: optional(count) }))),
	listed_at_levels: optional(list(object({ progression_id: nullable(id), level: count, how: oneOf(LISTED_HOW), quantity: nullable(count) }) as Decoder<{ progression_id: number | null; level: number; how: (typeof LISTED_HOW)[number]; quantity: number | null }>))
};
export type ReadingSource = Decoded<(typeof readingDatasets)['game_readings']>;
export type GoodSource = Decoded<typeof good>;
