import type { Locale } from './locales.ts';
import type { ArticleOnShelf, StepOnShelf } from './path-shelf.ts';
import type { ItemKind } from './web.ts';
import type { ModelViews } from '../models/views.ts';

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
export type QuestionOnShelf = { page: string; question: ShelfWord; answer: ShelfWord[] };
export type ItemOnShelf = { id: string; name: ShelfWord; page: string; kind: ItemKind; /** Its address; missing: there is none. */ picture?: string };
/** One leaf of the items that were asked for. `from`: the place of its first one among all of them, beginning with 1. */
export type ItemLeaf = { items: ItemOnShelf[]; from: number; total: number; page: number; pages: number; release: string; /** What has a picture comes first, by the order of the kinds. */ pictured?: true };
/** What the card says of an item. `lines`: each is one way or one use; `mark`: what is not certain about them. */
export type ItemRow = { title: string; lines: ShelfWord[][]; mark?: string };
export type ItemCard = ItemOnShelf & { rows: ItemRow[]; /** Of its 3D view: the words of the button, and what is said about it. */ model?: { open: string; note: string; views: ModelViews } };
export type Shelves = { songs: SongOnShelf[]; questions: QuestionOnShelf[]; items: ItemLeaf; start: StepOnShelf[]; world: ArticleOnShelf[] };
