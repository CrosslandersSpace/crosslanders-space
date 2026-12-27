import type { Locale } from './locales.ts';

/** `language`: only if it is not that of the answer. null: words of this site, in the language of its interface. */
export type FoundWord = { text: string; language?: Locale | null };
/** One item with everything that the search says about it. */
export type FoundItem = {
	id: string;
	/** Missing: there is no name in any language. */
	name?: FoundWord;
	/** Places in the list of all categories. */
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
export type FoundIndex = { language: Locale; categories: FoundWord[]; items: FoundItem[] };
