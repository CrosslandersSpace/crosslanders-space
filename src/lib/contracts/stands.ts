/**
 * Where the maps of the game's own places have a person, a thing or a landmark. The rules of `web.ts` hold here too.
 * It stood there in a map that was read: never that it is always there. Absent means that the export has no such field.
 */
import type { LabelRef, Target } from './web.ts';

export const STAND_KINDS = ['village', 'waystation', 'arrival_area', 'house_peak', 'wilderness'] as const;
export type Stand = {
	place: (typeof STAND_KINDS)[number];
	/** What the game calls such a place. */
	name: LabelRef;
	/** The map is made anew, so it says nothing about today: then no landmark is named. */
	changes: boolean;
	/** At which landmarks. Empty: only the place itself is known. */
	at: Target[];
};
/** null: in none of the maps that were read, which does not mean "nowhere". */
export type Stands = { stands?: Stand[] | null };
/** Of a landmark: the persons and things that stand at it. */
export type StandingThere = { standingThere?: Target[] | null };
