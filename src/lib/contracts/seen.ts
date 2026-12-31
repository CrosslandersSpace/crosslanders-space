/**
 * What somebody saw in the running game, as answers to closed questions beside what the game files say. The rules of
 * `web.ts` hold here too. An answer is about its own record, and there only about the entry, the thing and the level
 * that it names: it says nothing about any other. A question without an answer is open, not a "no".
 */
import type { LIMIT_MEANINGS } from './recorded.ts';
import type { LabelRef, Target } from './web.ts';

/** The questions of each kind of record. Every page has a place for each of its own. */
export const SEEN = {
	item: [
		'works_as_text_says',
		'on_floor',
		'on_wall',
		'on_ceiling',
		'on_table',
		'at_waystation',
		'footprint_width',
		'footprint_depth',
		'same_speed_as',
		'stated_source',
		'one_player_can_harvest',
		'more_with_two_players',
		'can_be_gifted',
		'can_be_sold',
		'back_next_day',
		'can_be_given',
		'points_added',
		'sold_here'
	],
	/** `other_song_counts`: whether somebody who plays another song counts, where the quest asks to play with others. */
	quest: ['other_song_counts', 'target_number', 'shown_number', 'learned_recipe', 'offered_right_after', 'offered', 'shown_in_game', 'usable_as_member'],
	recipe: ['shown_at_station'],
	collection: ['reward_quantity'],
	landmark: ['discovered_by', 'is_there'],
	progression: ['level_points', 'between_players', 'unlocked', 'given'],
	tournament: ['awarded_quantity'],
	guild_role: ['proposals_per_day', 'stashes_per_day', 'storage_deletes_per_day']
} as const;
export type SeenWhat = (typeof SEEN)[keyof typeof SEEN][number];
export const SEEN_WHAT = Object.values(SEEN).flat() as readonly SeenWhat[];

export const DISCOVERED_BY = ['entering_area', 'interacting'] as const;
/** The screen has no number. */
export const NO_NUMBER = 'not_shown';
/** `words`: of the game, as somebody saw them. In which language is not known. */
export type SeenValue = boolean | number | typeof NO_NUMBER | (typeof DISCOVERED_BY)[number] | { words: string } | { recipe: Target };

export const SEEN_STATES = ['confirmed_observation', 'conflict'] as const;
export type SeenAnswer = {
	value: SeenValue;
	/** What the game files say to the same question. null: nothing. */
	inFiles: SeenValue | null;
	state: (typeof SEEN_STATES)[number];
	/** The day of the report. When it was seen is not known. */
	reported: { year: number; month: number; day: number };
};
export type SeenFact = {
	what: SeenWhat;
	/** The entry of the list of this record that it is about, by its place from 0: an objective, a size, a recipe, a reward (for a tournament the place and then its entry). */
	place?: number[];
	/** The other thing that it is about. */
	of?: Target;
	level?: number;
	/** The text of the item that it is about. */
	text?: LabelRef;
	/** They need not agree. */
	answers: SeenAnswer[];
	/** An answer is about some of the settings of the item only. */
	partly?: true;
};
/** `holding_limit`: the most that a player can hold; `one_stack`: the size of one stack. */
export type InferredWhat = SeenWhat | (typeof LIMIT_MEANINGS)[number];
/** Somebody saw it of another record that the game treats alike. Nobody saw it of this one, so it stays open here. */
export type InferredFact = { what: InferredWhat; value: boolean | number; seenOf: Target | null };
export type SeenInGame = {
	/** Absent: nobody reported anything of this record. */
	seenInGame?: SeenFact[];
	inferredFromGame?: InferredFact[];
};
