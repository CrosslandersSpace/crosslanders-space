/**
 * What a thing takes after it is there. The game files list the whole of it: how much of that a player has given
 * already is not known here, so no page may say that something is "still" needed.
 */
import type { LabelRef, Slot } from './web.ts';

export const NEED_GOALS = [
	/** A storm can damage it. */
	'repair_storm_damage',
	/** One of the medicines for trees. */
	'tree_medicine',
	/** It goes away for this. */
	'clear_overgrowth',
	/** It stays longer for this. */
	'extend_life'
] as const;
export type NeedGoal = (typeof NEED_GOALS)[number];

/** All of `slots` are needed. Two with one goal are of two settings of the thing: which one a player has is not said. */
export type ItemNeed = { goal: NeedGoal; slots: Slot[] };
/** Absent: the export says nothing about it, which never means that the thing takes nothing. */
export type ItemNeeds = {
	needs?: ItemNeed[];
	/** What the game says at the thing, with the numbers of this very thing: how many days a tree rests, how many players it takes. */
	said?: LabelRef[];
};
