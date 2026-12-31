/**
 * Facts that the export got after its datasets existed, as further fields of its records. The rules of `web.ts` hold
 * here too. In every record: absent means that the export has no such field; null, that it has the field for others
 * and says nothing about this one. That is no "no": an item without a mark is not said to be tradable or not.
 */
import type { Claim } from './systems.ts';
import type { LabelRef, Tags, Target } from './web.ts';

/** `settings`: for how many settings of the item this holds. Settings of one item can differ, and none is the main one. */
export type Variant<T> = { settings: number; claim: Claim<T> };

/** Names of tags. */
export const TRADE_MARKS = ['tradable', 'not_tradable'] as const;
export const COOPERATION_MARKS = ['cooperative_source'] as const;
/** What a number that belongs to an item is: seen in the running game, or read from the program of the client. */
export const LIMIT_MEANINGS = ['holding_limit', 'one_stack'] as const;
/** `confirmed_source`: the program says it, and nobody saw it. It is about all bags of a player, and not about the server. */
export const LIMIT_STATES = ['confirmed_source', 'confirmed_observation', 'conflict'] as const;
export const LIMIT_REASONS = ['observed_value_differs', 'observed_meaning_differs'] as const;
/** `reported`: the day of the report. When it was seen is not known. */
export type SeenLimit = { meaning: (typeof LIMIT_MEANINGS)[number]; value: number; reported: { year: number; month: number; day: number } };
export type CheckedLimit = {
	state: (typeof LIMIT_STATES)[number];
	reasons: (typeof LIMIT_REASONS)[number][];
	/** null: what was seen does not agree on it, or not with the program. */
	meaning: SeenLimit['meaning'] | null;
	/** Empty if the program alone says it. */
	seen: SeenLimit[];
	/** It is about some of the settings of the item only. Of the others nothing is known. */
	partly?: true;
};
/** What has to be unlocked before the menu lists an item, where the thing that does it has no name here. */
export const SALE_UNLOCKS = ['materials', 'clothes'] as const;
/** What the menu of the client for selling does with it. No price, and nothing about the server. */
export type SellMenu = { listed: boolean; unlock: { of: (typeof SALE_UNLOCKS)[number] | null; item: Target } | null };
export type ItemFacts = {
	/** Absent: nobody knows whether `maxStack` is the size of one stack or the most a player can hold. It says nothing about another item. */
	checkedLimit?: CheckedLimit[];
	/** Whether buying has a condition. No export has a value. */
	purchaseCondition?: Claim<never>[] | null;
	/**
	 * `giftMenu`: whether the program of the client offers it in its menu for gifts. Absent: not read, and then nothing
	 * says what can be traded. It says nothing about selling it, and nothing about limits of the server.
	 */
	tradeMarks?: (Variant<(typeof TRADE_MARKS)[number][]> & { giftMenu?: boolean })[] | null;
	/** null: also of an item without a price, as the menu is only read for those with one. */
	sellMenu?: Variant<SellMenu>[] | null;
	/** What the mark does is not known. */
	cooperation?: Variant<(typeof COOPERATION_MARKS)[number]>[] | null;
	/** Only of a resource: when it is there again. No export has a value. */
	respawn?: Claim<never>[] | null;
	/** What the game says about how to use it. The state is that of the use, not of the text: a candidate has nothing but the text for it. */
	howToUse?: Claim<LabelRef>[] | null;
	/** What the game can say when one looks at it. When which one, or whether only one, is not known. It is no description. */
	inspectTexts?: LabelRef[] | null;
};

/** `list`: place of a list of `StateTexts`, from 0. null: not one of them. */
export type ShownIn = { list: number | null; level: number };
/** The states that these texts name, each once. None is said to be the one that holds now. */
export type BeaconStates = Claim<{ title: LabelRef | null; body: LabelRef | null; shownIn: ShownIn[] }[]>;
export const BUILDING_AREAS = ['house', 'waystation'] as const;
/**
 * How many things of a kind the client says there can be. `counted`: conditions of which one has to be met, or a thing
 * does not count at all. `levels`: only those that raise the number, which holds until the next one. `full` and `texts`:
 * what the game says then. What the server refuses is not known.
 */
export type BuildingLimits = Claim<{
	area: (typeof BUILDING_AREAS)[number];
	counted: Tags[];
	limits: { tags: Tags; levels: { from: number; number: number }[]; full: LabelRef; texts: LabelRef[] }[];
}>;
export type ProgressionFacts = {
	beaconStates?: BeaconStates | null;
	/** That its levels and points are those of a friendship. Whose friendship, and what a point counts, is not known. */
	friendLevels?: Claim<true> | null;
	buildingLimits?: BuildingLimits | null;
};

/** `numbers`: there are some beside the items, and nobody could say what they mean. */
export type RoleItems = Claim<{ items: Target[]; numbers: 'given_not_understood' | null }>;

export const PERIODS = ['daily', 'weekly', 'hourly', 'monthly'] as const;
export const PERIOD_MEANINGS = ['starts', 'comes_again', 'limit', 'used_up', 'day_changes'] as const;
/** `other`: something that this site has no word for yet. */
export const PERIOD_SUBJECTS = ['beacon_offering', 'festival_quests', 'friend_gems', 'tournament', 'other'] as const;
/** What a text of the record says about how often something comes. It need not be the record itself, and it is not what the server does. */
export type StatedPeriod = { period: (typeof PERIODS)[number]; meaning: (typeof PERIOD_MEANINGS)[number]; about: (typeof PERIOD_SUBJECTS)[number] };

export const PERIOD_SOURCES = ['announcement', 'progression'] as const;
/** Lengths of a festival that texts state. Beginning, end, time zone and realm are in no export. */
export type FestivalPeriod = Claim<{ days: number; statedBy: (typeof PERIOD_SOURCES)[number][] }[]>;

/** Where a record says it: in its description, title or button, in one of its messages, in a text of a sign, or in a text that is not published. */
export type FactText = { field: 'description' | 'title' | 'button' } | { message: number } | { sign: LabelRef } | { state: 'unavailable' };
export const ACTIVITY_PARTS = ['participation', 'rules', 'rewards'] as const;
export const ACTIVITY_BASES = ['entry', 'rewards'] as const;
/** `basis`: the part of the same record that has the value. `pause`: texts that stop the activity for a while. */
export type ActivityPart = Claim<{
	basis: (typeof ACTIVITY_BASES)[number] | null;
	texts: FactText[];
	pause: FactText[];
	numbers: 'given_not_understood' | null;
}>;
/** What a tournament, a tutorial or an announcement says about an activity. */
/** `scopeOpen`: whether it is an activity of its own is not settled in this export. */
export type Activity = { [K in (typeof ACTIVITY_PARTS)[number]]?: ActivityPart } & { scopeOpen?: true };

export const FOUND_HOW = ['entering_area', 'found_from_start'] as const;
export type LandmarkFacts = {
	/** The condition itself is in no export. */
	found?: Claim<{
		/** Absent: not known. `found_from_start`: nobody has to discover it. */
		how?: (typeof FOUND_HOW)[number];
		/** Entering the box discovers it. Absent: what the box is for is not known. */
		boxDiscovers?: true;
		/** Cells of a box in its settings. Which number is which direction is not known. */
		box: number[] | null;
		/** Texts about discovering places in general, by the record that has them. */
		guidance: Target[];
		settings: 'given_not_understood' | null;
	}> | null;
	/** How many texts the game files name for its name; which place has which is not known. */
	nameCount?: number | null;
	/** All of these names. */
	placeNames?: LabelRef[] | null;
};

/** `cozy_club_named`: only an objective is named like that. `cozy_club_needed`: the program of the game asks for it. */
export const MEMBER_GATES = ['cozy_club_named', 'cozy_club_needed'] as const;
/** What the name of an objective says. Whether the game checks it is not known. */
export type MemberGate = Claim<(typeof MEMBER_GATES)[number]>;
/**
 * The game client treats the quest as a festival quest, which it does with other activities too.
 * `festival`: the likely one. null: none is known, and it need not be one. Dates are never given.
 */
export type SpecialActivity = Claim<{ festival: Target | null }>;
