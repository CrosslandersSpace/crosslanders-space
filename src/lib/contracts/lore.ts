/**
 * What the export says about a character beyond gifts and quests. The rules of `web.ts` hold here too. In every
 * record: absent means that the export has no such field; null, that it says nothing about this one, which also
 * covers what it left out. Nothing here tells two records to be one figure, or how two characters know each other.
 */
import type { Claim } from './systems.ts';
import type { Target } from './web.ts';

export const NATURES = ['person', 'spirit'] as const;
/** Confirmed only if a text of the game says so. Tags and internal names give a candidate. */
export type Nature = Claim<(typeof NATURES)[number]>;

/**
 * Only what a reference says. `speaks`: speaks in the texts of a quest that this character gives; `aim`: an objective
 * of such a quest names it; `level_quest`: gives a quest that a level of this character lists.
 */
export const LORE_RELATIONS = ['speaks', 'aim', 'level_quest'] as const;
export type LoreRelation = {
	kind: (typeof LORE_RELATIONS)[number];
	/** Each with the quests that show it. The page of every such quest shows the same. */
	others: { who: Target; quests: Target[] }[];
	/** Others that have no ID. Only their number is known. */
	withoutId: number;
};

export type CharacterLore = {
	nature?: Nature | null;
	relations?: LoreRelation[] | null;
	/** How many other records have the same name. */
	sameName?: Claim<number> | null;
};
