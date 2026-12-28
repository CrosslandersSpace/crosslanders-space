/**
 * The conversations of a quest, for readers who want to read them again. Like `web.ts`: every string outside of the
 * texts is an ID or a word of a closed list. The texts are stored apart, by quest and language, because they are large
 * and only the page of this one quest needs them.
 */
import { languagesFor, type Locale } from './locales.ts';
import type { LabelRef, Target } from './web.ts';

/** What stands in a text for something that only the game can fill in or draw. `gap`: nothing says what it is. */
export const PIECES = ['player_name', 'player_forms', 'button', 'picture', 'gap'] as const;
/** `forms`: the original has several, by the gender that the player has chosen. Which is for which is not said here. */
export type DialoguePiece = string | { is: 'player_forms'; forms: string[] } | { is: Exclude<(typeof PIECES)[number], 'player_forms'> };
export type DialogueText = string | DialoguePiece[];

/** `label`: what the dialogue calls the speaker. It can be another word than the name of the person, on purpose. */
export type DialogueSpeaker = { player: true } | (Target & { label: LabelRef | null });

/** How the game goes on behind a line. `not_confirmed`: it jumps, and where to is not read. */
export const LINE_ENDS = ['next_line', 'end', 'block', 'choice', 'not_confirmed'] as const;
type Said = {
	/** Number of the text. null: the line has none. */
	text: number | null;
	/** Place in `speakers`. null: the line does not say who speaks. */
	speaker: number | null;
	/** It starts something that the game files only name. */
	effect?: true;
};
/** `to`: number of a block. null: where it leads is not read. */
export type DialogueOption = Said & { to: number | null };
export type DialogueLine = Said &
	({ after: 'next_line' | 'end' | 'not_confirmed' } | { after: 'block'; to: number } | { after: 'choice'; options: DialogueOption[] }) & {
		/** It stands behind a jump, and nothing leads to it. */
		notReached?: true;
	};
/** Blocks are found by their number. Their place in the list is no order. */
export type DialogueVersion = {
	/** null: the game files do not prove with which one it begins. */
	start: number | null;
	/** null: the lines are not in the game files. */
	blocks: DialogueLine[][] | null;
};
export type Conversation = {
	/** Position of the objective that it belongs to. */
	objective: number;
	/** null: not stated. */
	stage: number | null;
	/** Whether it is the only one of its stage. If not, nothing says which comes first. */
	ordered: boolean;
	/** If there are several, nothing says which one a player gets. */
	versions: DialogueVersion[];
};
export type WebDialogue = {
	/** ID of the quest. */
	quest: string;
	speakers: DialogueSpeaker[];
	/** How many texts there are. Their numbers hold only within this quest and release. */
	texts: number;
	conversations: Conversation[];
};
/** All texts of a quest in one language. null: this language has no such text that can be shown. */
export type DialogueTextRow = { quest: string; locale: Locale; texts: (DialogueText | null)[] };

/** `fallback`: the language it is in, if it is not that of the reader. */
export type ShownDialogueText = { text: DialogueText; fallback: Locale | null };

/** Each text for itself in the first language that has it. null: none has. */
export function chooseTexts(rows: DialogueTextRow[], count: number, locale: Locale): (ShownDialogueText | null)[] {
	const byLocale = new Map(rows.map((r) => [r.locale, r.texts]));
	const languages = languagesFor(locale);
	return Array.from({ length: count }, (_, n) => {
		const found = languages.find((l) => byLocale.get(l)?.[n] != null);
		return found === undefined ? null : { text: byLocale.get(found)![n]!, fallback: found === locale ? null : found };
	});
}
