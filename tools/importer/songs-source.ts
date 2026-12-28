/** Songs and instruments in a product export. PRIVATE like `source.ts`. The notes are no part of it. */
import { SONG_PARTS } from '../../src/lib/contracts/songs.ts';
import { count, flag, ignored, key, list, nullable, number, object, oneOf, optional, type Decoded } from './decode.ts';

/** `unresolved`: the file of the game was not read, so nothing is known. */
const state = oneOf(['confirmed_source', 'unresolved']);
const part = oneOf(SONG_PARTS);
export const playable = {
	song: optional(
		nullable(
			object({
				state,
				reasons: list(key),
				seconds: optional(nullable(number)),
				beats_per_minute: optional(nullable(number)),
				tempo_changes: optional(nullable(flag)),
				parts: optional(nullable(list(object({ part, notes: count })))),
				/** Only for the makers of the files. */
				score_sha256: ignored
			})
		)
	),
	instrument: optional(
		nullable(
			object({
				state,
				reasons: list(key),
				preferred_parts: optional(nullable(list(part))),
				/** The player gets them with its files. */
				sound: ignored,
				notes: ignored
			})
		)
	)
};
export type SongSource = NonNullable<Decoded<typeof playable.song>>;
export type InstrumentSource = NonNullable<Decoded<typeof playable.instrument>>;
