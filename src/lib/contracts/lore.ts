/**
 * What the export says about a character beyond gifts and quests. The rules of `web.ts` hold here too. In every
 * record: absent means that the export has no such field; null, that it says nothing about this one, which also
 * covers what it left out. Nothing here tells two records to be one figure, or how two characters know each other.
 */
import type { Claim } from './systems.ts';
import type { LabelRef, Tags, Target } from './web.ts';

export const NATURES = ['person', 'spirit'] as const;
/**
 * The game files call somebody a person and a spirit: each in a text, or one of them in a text and the other by a tag
 * alone. Which one is right is said by nothing.
 */
export const BOTH_SIDES = ['both_stated', 'person_by_tag', 'spirit_by_tag'] as const;
/** Confirmed only if a text of the game says so. Tags and internal names give a candidate. */
export type Nature = Claim<(typeof NATURES)[number] | (typeof BOTH_SIDES)[number]>;

/**
 * Only what a reference says. `speaks`: speaks in the texts of a quest that this character gives; `aim`: an objective
 * of such a quest names it; `level_quest`: gives a quest that a level of this character lists.
 */
export const LORE_RELATIONS = ['speaks', 'aim', 'level_quest'] as const;
export type LoreRelation = {
	kind: (typeof LORE_RELATIONS)[number];
	/** Each with the quests that show it. */
	others: { who: Target; quests: Target[] }[];
	/** Others that have no ID. Only their number is known. */
	withoutId: number;
	/** It can tell what happens in a story. Absent also if the export does not say. */
	spoiler?: true;
	/** The page of some of the quests does not name them: the export says it here alone. */
	unsaid?: true;
};

/**
 * What somebody says about a gift, by what is given: a thing or a person, one of several, or what has these tags.
 * `oneOf`: the scripts of which one is said, each with its texts in their order.
 */
export type GiftReaction = { to: { target: Target } | { options: Target[] } | { tags: NonNullable<Tags> }; oneOf: LabelRef[][] };

export type CharacterLore = {
	nature?: Nature | null;
	relations?: LoreRelation[] | null;
	/** How many other records have the same name. */
	sameName?: Claim<number> | null;
	/**
	 * Quests with an objective that names a figure with the same name and look. Whether it is this one is not stated.
	 * It can tell what happens in a story.
	 */
	lookalike?: Claim<Target[]> | null;
	giftReactions?: Claim<GiftReaction[]> | null;
};
