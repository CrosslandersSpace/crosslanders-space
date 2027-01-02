import type { Locale } from '../contracts/locales.ts';
import type { Target } from '../contracts/web.ts';
import { isMarked, marked, unmarked } from '../languages/mark.ts';
import type { Hint } from '../hints.ts';
import type { ShownArticle, ShownBlock } from '../server/editorial/show.ts';
import { piecesOf } from './pieces.ts';

/** Words with the names that stand in them. */
export type Spoken = string | { target: Target };
/** `title`: of the part that begins here. `quote`: words of the game. `sure`: false if it is not confirmed. */
export type Piece = { lang: Locale; title?: string | undefined } & ({ parts: Spoken[]; quote?: boolean; sure?: boolean; hint?: undefined; block?: undefined }
	/** A line of the game with a gap in it, or with a name that this site has put into one. */
	| { hint: Hint; /** The gaps are what the game fills in when it shows the text. */ filled?: boolean; block?: undefined; quote: true } | { /** No words, but data of the game. */ hint?: undefined; block: ShownBlock });

export const say = (text: string, lang: Locale, more: { quote?: boolean } = {}): Piece[] => {
	// Of a text that is still in English each piece is.
	const sign = isMarked(text) ? marked : (words: string) => words;
	return piecesOf<{ target: Target }>([isMarked(text) ? unmarked(text) : text], lang).map((parts) => ({ lang, parts: parts.map((p) => (typeof p === 'string' ? sign(p) : p)), ...more }));
};

export function sayHint(hint: Hint, locale: Locale, filled = false): Piece[] {
	const words = hint.parts.flatMap((p) => ('text' in p && !p.inferred ? [p] : []));
	const lang = words[0]?.fallback ?? locale;
	return words.length === hint.parts.length ? say(words.map((w) => w.text).join(''), lang, { quote: true }) : [{ lang, hint, filled, quote: true }];
}

export function ofBlocks(blocks: ShownBlock[], lang: Locale, title?: string): Piece[] {
	const pieces = blocks.flatMap((block): Piece[] => (block.kind === 'text' ? piecesOf(block.parts, lang).map((parts) => ({ lang, parts, sure: block.confirmed })) : [{ lang, block }]));
	return pieces.map((piece, i) => (i === 0 && title ? { ...piece, title } : piece));
}
/** An article as somebody tells it: what it is about, and then its parts. */
export const sayArticle = ({ lang, summary, sections }: ShownArticle): Piece[] => [...ofBlocks([summary], lang), ...(sections ?? []).flatMap((s) => ofBlocks(s.blocks, lang, s.title))];
