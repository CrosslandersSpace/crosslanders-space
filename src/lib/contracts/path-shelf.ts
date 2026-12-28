import type { ShelfWord } from './shelves.ts';

/** One quest of the beginning, as the resident at the first steps tells it: only this one, so that nothing later is given away. */
export type StepOnShelf = {
	/** null: the guidance of the game has a line here, and names no quest. */
	name: ShelfWord | null;
	/** What to do, in the words of the game. null: it has none that can be shown whole. */
	todo: ShelfWord[] | null;
	/** Who gives it. */
	giver: ShelfWord | null;
	/** What somebody has to get together, each with its number. */
	needs: ShelfWord[][];
	/** The guidance speaks of the next day before this one. That it really takes a day is not confirmed. */
	waits: boolean;
	/** In any order with its neighbours. */
	together: boolean;
	/** The guide where it is the next one. */
	page: string;
};
/** An article about the world. `text`: its first words. */
export type ArticleOnShelf = { title: ShelfWord; text: ShelfWord[]; page: string };
