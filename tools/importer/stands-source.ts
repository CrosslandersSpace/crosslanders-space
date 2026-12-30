/** Where the maps of the game have something, in a product export. PRIVATE like `source.ts`. */
import { STAND_KINDS } from '../../src/lib/contracts/stands.ts';
import { referenceState } from './claim-source.ts';
import { count, flag, id, ignored, key, list, nullable, object, oneOf, optional, type Decoded } from './decode.ts';

export const standsIn = {
	stands_in: optional(
		nullable(
			list(
				object({
					place: object({ kind: oneOf(STAND_KINDS), text_key: nullable(key), reference_state: referenceState }),
					map_changes: flag,
					/** Which maps, and how many of them have it: no page says so. */
					maps_read: ignored,
					maps_with_it: ignored,
					maps: ignored,
					game_versions: ignored,
					/** Cells of an unknown length are read by nobody. */
					at: list(object({ landmark_ids: list(id), other_landmarks: count, box: ignored })),
					always_there: oneOf(['unknown']),
					state: oneOf(['candidate'])
				})
			)
		)
	)
};
export type StandsSource = NonNullable<Decoded<typeof standsIn.stands_in>>;
