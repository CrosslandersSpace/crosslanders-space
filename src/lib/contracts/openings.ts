/**
 * What the game keeps closed, and what opens it. The rules of `web.ts` hold here too. A feature has no public ID: it is
 * known by the number of its label. Absent means everywhere that the export has no such field.
 */
import type { Claim } from './systems.ts';
import type { LabelRef, Target } from './web.ts';

/** What a summary of the game counts. `default`: a kind that it does not name. */
export const OPENED_KINDS = ['shop_items', 'recipes', 'resource_trades', 'quests', 'default'] as const;
/** What the program of the client asks for the feature. */
export const FEATURE_USES = [
	'send_direct_messages',
	'follow_player',
	'give_gifts_to_player',
	'see_friend_visuals',
	'teleport_to_player',
	'see_presence'
] as const;
export type OpenedPart = {
	what: (typeof OPENED_KINDS)[number];
	count: number;
	station?: Target;
	/** As many as `count`. Absent: which ones they are is not known. */
	recipes?: { state: 'confirmed_source' | 'candidate'; refs: Target[] };
};
export type Feature = {
	/** `no_text` with a number: the game has no name for it in any language. */
	name: LabelRef;
	/** null: the game does not sum it up. An empty list: its summary says nothing. */
	opens: OpenedPart[] | null;
	use: (typeof FEATURE_USES)[number] | null;
};
/** An item of a level, or a feature, which is no published item. */
export type Unlock = Target & { feature?: Feature };

/** `step`: the quest lists it at a stage. `reward`: it asks for the quest, or for its reward. Neither says that the quest gives it. */
export const LISTED_AS = ['step', 'reward'] as const;
export type QuestOpening = { as: (typeof LISTED_AS)[number]; stage: number | null; unlock: Unlock };

/** What is closed about a thing or a person. `menu_option`: an entry of its menu; which one is not known. */
export const GATED = ['use', 'give_gifts', 'menu_option', 'relationship'] as const;
export type Opener = { target: Target } & ({ level: number } | { stage: number | null; as: (typeof LISTED_AS)[number] });
export type Gate = {
	what: (typeof GATED)[number];
	/** The feature or the item that has to be there. Absent: a level is asked for itself. */
	needs?: { name: LabelRef } | { item: Target };
	/** Empty: the files of the client do not say what gives it. */
	by: { opener: Opener; state: 'confirmed_source' | 'candidate' }[];
};
/** `openedBy` null: nothing about this one is closed, as far as the files of the client say. */
export type Openings = { openedBy?: Claim<Gate>[] | null };
export type QuestOpenings = { opens?: Claim<QuestOpening[]> | null };
