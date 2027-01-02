/**
 * Where somebody saw a thing on sale or on the list of a bench in the running game, and at which level the files list it.
 * The rules of `web.ts` hold here too. A shop has other things on other days and for other players: what is not here may be
 * sold as well, and what is here need not be there today.
 */
import type { Target } from './web.ts';

export const OFFERED_IN = ['shop', 'bench'] as const;
/** What opens it. `friend`: a level of the friendship with somebody. `home`: a rank of the home. `club`: one of the places that members of the club have. `other`: something that is not named here. */
export const OPENS = ['friend', 'home', 'club', 'other'] as const;
export type OfferOpening = { by: 'friend'; level: number; with: Target } | { by: 'home'; level: number } | { by: 'club' | 'other' };
export type OfferedIn = {
	kind: (typeof OFFERED_IN)[number];
	/** The character or the thing that has the menu. */
	at: Target;
	/** It is a vending machine, which has no record of its own. */
	machine?: true;
	/** It stands in a place whose thing changes. Absent of a shop: it stayed the same. */
	turns?: true;
	/** Never with `turns`: there the place has the condition, and the thing may stand in another one. */
	opening?: OfferOpening;
	/** The quest that brings it there, as somebody who played it says. */
	quest?: Target;
	/** The same of this: one buys it once and no more. */
	once?: true;
};
export const LISTED_HOW = ['given', 'unlocked'] as const;
/** `of`: the levels. `with`: whose friendship they are. `home`: they are the ranks of the home. */
export type AtLevel = { how: (typeof LISTED_HOW)[number]; of: Target; with?: Target; home?: true; level: number; quantity: number | null };
/** Absent: the export has nothing of the kind about this item. */
export type Offered = { offeredIn?: OfferedIn[]; atLevels?: AtLevel[] };
