/** Facts that later exports add to items, people, quests and progressions. The rules of `web.ts` hold here too. */
import type { Claim } from './systems.ts';
import type { LabelRef, Tag, Target } from './web.ts';

/** What a dye has to be: one of the things, or something that meets the tags. How several conditions combine is not known. */
export type DyeCondition = { things: Target[]; tags: Tag[] };
/**
 * Dyeing, for one setting of an item. A setting without a value says nothing about whether it can be dyed, and an
 * item without this field says no more.
 */
export type Dye = {
	settings: number;
	dyeing: Claim<{
		accepts: DyeCondition[];
		accent: DyeCondition[];
		/** `part`: a raw number. What it stands for is not known. */
		parts: { part: number; accepts: DyeCondition[]; first: Target | null }[];
		/** Only of a dye: the tags that conditions ask for. */
		dye: LabelRef[] | null;
	}>;
	/** The dye that it has at first. */
	first: Claim<Target> | null;
};

/** Numbers of the game files by tag of the gift. What a gift really gives is up to the server: never work one out. */
export type GiftXp = Claim<{
	base: { label: LabelRef; xp: number }[];
	favorite: { label: LabelRef; xp: number }[];
	likePercent: number | null;
	dislikePercent: number | null;
}>;

/** Texts by level. Which of the lists is used when is not known, and none of them says how things are now. */
export type StateTexts = Claim<{ levels: { level: number; title: LabelRef | null; body: LabelRef | null }[] }[]>;

/** The item whose recipe a reward names by a label only, and that recipe. */
export type RecipeUnlocks = Claim<{ item: Target; recipe: Target }[]>;
/** Words for a period in names of the game files. No rule and no time. */
export const PERIODS = ['one_time', 'daily', 'weekly', 'unknown'] as const;
export type Periods = Claim<(typeof PERIODS)[number][]>;
/** Why a quest might be accepted at some point. The condition itself is not known. */
export const ACCEPT_BASES = ['progression_levels', 'quest_condition'] as const;
export type AcceptCandidate = Claim<(typeof ACCEPT_BASES)[number]>;

/** Of a quest. null: the export has no value. Absent: it has no such field. */
export type QuestCandidates = {
	recipeUnlocks?: RecipeUnlocks | null;
	acceptCandidate?: AcceptCandidate | null;
	repeatWords?: Periods | null;
	refreshWords?: Periods | null;
};

/** `words`: what the texts of the game write for this speaker, where that is not the name of the one who is meant. */
export type Speaker = Target & { words?: LabelRef[] };
