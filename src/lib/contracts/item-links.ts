/**
 * Where an item comes from and what it is for, and where a recipe is made, as far as no other field says it. The
 * rules of `web.ts` hold here too. In every record: absent means that the export has no such field; null, that it
 * says nothing more about this one, which never means "none": another field may say it, or it is about something
 * that is not published.
 */
import type { Claim, ClaimReason } from './systems.ts';
import type { Tags, Target } from './web.ts';

export const SOURCE_KINDS = [
	/** Of a list of the client in which players choose: it shows the item to all, from a level, or to members. */
	'available_from_the_start',
	'level_opens',
	'house_level_opens',
	'membership_opens',
	/** The dye comes only as the colour of this thing. */
	'own_colour_of',
	/** The list gives this quest as the reason why it does not show the item. That the quest gives it is not said. */
	'quest_of_its_gate',
	/** Other items are recycled or handed in for it; a shop has it in a section. */
	'acquire_recycle',
	'acquire_collect',
	'shop_section'
] as const;
export const USE_LINK_KINDS = [
	/** In a list of the client. */
	'chosen_from_list',
	/** Costs of what the export has among the characters, which can be a thing. Those of items are in `uses`. */
	'cost_of_buy',
	'cost_of_craft',
	'recycle_for',
	'collect_for',
	/** Things that take it as a dye. */
	'dyes',
	'needed_by',
	/** Something can be used only when this item is unlocked. */
	'unlocks',
	'dye_of_station',
	/** An enhancement of the tool. */
	'step_of_tool',
	/** The thing plays the song or joins in. Whether a player gets something from that is not said. */
	'song_for'
] as const;
/** The item unlocks the dye that has the same ID, so there is no other page to lead to. No kind of the export: there it is `unlocks` with the ID of the record. */
export const OWN_COLOUR = 'own_colour' as const;
export type LinkKind = (typeof SOURCE_KINDS)[number] | (typeof USE_LINK_KINDS)[number] | typeof OWN_COLOUR;
/** What these mean is known only from a pattern, or it says less than it seems: never confirmed. */
export const ONLY_CANDIDATES: readonly LinkKind[] = ['shop_section', 'dye_of_station', 'quest_of_its_gate'];
/** They name nothing: the kind says all, or with a level or a list. */
export const NAMES_NOTHING: readonly LinkKind[] = ['available_from_the_start', 'membership_opens', 'house_level_opens', 'chosen_from_list', OWN_COLOUR];
/** Read in the lists of the client: they say what is shown there, not what a player gets. */
export const LISTED_BY_CLIENT: readonly LinkKind[] = ['available_from_the_start', 'level_opens', 'house_level_opens', 'membership_opens', 'quest_of_its_gate', 'chosen_from_list'];
export const CHOICE_LISTS = ['gestures', 'gestures_with_a_friend', 'moods', 'badges'] as const;

/** What of a thing takes the dye. */
export const DYED = ['item', 'accent', 'part'] as const;

/** Names one thing, some to choose from, a condition, or only how many entries there are. */
export type ItemLink = {
	kind: LinkKind;
	target?: Target;
	choice?: Target[];
	/** Of a condition on what this item gives, or of the one that this item meets. */
	tags?: NonNullable<Tags>;
	/** So many published items meet the condition. The item gives one of these kinds, and nothing says which. */
	published?: number;
	/** So many entries of the game files, also of what is not published. No list of them exists. */
	entries?: number;
	/** This item is not named itself: it is listed as one that meets a condition. */
	byCondition?: true;
	quantity?: number;
	/** From which level on, of `target` or of the house of the player. */
	level?: number;
	/** Of `chosen_from_list`. */
	list?: (typeof CHOICE_LISTS)[number];
	colours?: (typeof DYED)[number];
	/** So many of these say the same. Absent: one. */
	times?: number;
};
/** One claim for each different setting of the item. Without a value: the client files name nothing of the kind. */
export type ItemLinks = {
	moreSources?: Claim<ItemLink[]>[] | null;
	moreUses?: Claim<ItemLink[]>[] | null;
};
/** Always candidates: the menu of the station has a category that the product fits. */
export type RecipeStations = { stations?: Claim<Target[]>[] | null };

/** A claim says at once why its links are open. These reasons are about some kinds only. */
const ABOUT: Partial<Record<ClaimReason, readonly LinkKind[]>> = {
	yield_only_selected_by_tags: ['acquire_recycle', 'acquire_collect'],
	shop_section_does_not_say_it_is_sold: ['shop_section'],
	quest_only_from_the_gate_of_the_item: ['quest_of_its_gate'],
	link_meaning_only_from_pattern: ['dye_of_station', 'step_of_tool', 'song_for']
};
/** How sure one kind of link in a claim is. */
export const linkSureness = ({ state, reasons }: Pick<Claim<unknown>, 'state' | 'reasons'>, kind: LinkKind) => ({
	state,
	reasons: reasons.filter((r) => ABOUT[r]?.includes(kind) ?? true)
});
