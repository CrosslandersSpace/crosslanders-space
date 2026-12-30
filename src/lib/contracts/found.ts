import type { Locale } from './locales.ts';
import type { ItemKind } from './web.ts';

/** `language`: only if it is not that of the answer. null: words of this site, in the language of its interface. */
export type FoundWord = { text: string; language?: Locale | null };
/** One item with everything that the search says about it. */
export type FoundItem = {
	id: string;
	/** Missing: there is no name in any language. */
	name?: FoundWord;
	/** The address of its picture, if there is one. */
	picture?: string;
	/** The colour of a dye without a picture. */
	shade?: string;
	/** What it is, where there is neither. */
	kind?: ItemKind;
	/** What it costs: places in the list of all currencies, and how many of each. */
	costs?: [coin: number, amount: number][];
	/** How many one gets for it, if not one. */
	pieces?: string;
	/** Its place in the list of all grades, if it has a star. */
	grade?: number;
	/** Places in the list of all categories. Only of one that shares its name: of the others the picture says it. */
	categories: number[];
	/** Found by a name in another language. */
	match?: FoundWord & { words: string };
	/** What tells it apart from another one with the same name. */
	same?: string;
};
/**
 * Everything that a search for items finds, in its order. It depends on the search alone, so that asking for it
 * says nothing about what a reader has noted.
 */
export type FoundIndex = {
	language: Locale;
	/** How numbers are written. */
	numbers: string;
	/** Between several words in one line. */
	between: string;
	categories: FoundWord[];
	coins: { name: string; picture?: string }[];
	grades: { step: number; name?: string }[];
	items: FoundItem[];
};
