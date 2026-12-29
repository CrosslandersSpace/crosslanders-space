import type { Locale } from './locales.ts';

/** What the script of the front page puts into a place when it is opened. `lang`: only where it is not the language of the page. */
export type ShelfWord = { text: string; lang?: Locale; /** The address of a small picture of the thing. */ picture?: string };
export type SongOnShelf = {
	id: string;
	name: ShelfWord;
	/** The page of the song. */
	page: string;
	/** Its names in the form in which they are compared. */
	keys: string[];
	/** What it costs or how else one gets it, in a few words. */
	get: ShelfWord[];
};
export type Shelves = { songs: SongOnShelf[] };
