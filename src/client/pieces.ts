import type { PieceIndex } from '../lib/contracts/pieces.ts';

/** Ways and dyes of all items. The request is the same for every reader, whatever is on a board. */
let known: Promise<PieceIndex | null> | null = null;
export function loadPieces(): Promise<PieceIndex | null> {
	known ??= fetch(`/${document.documentElement.lang}/pieces`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
		.then((answer) => (answer.ok ? (answer.json() as Promise<PieceIndex>) : null))
		.catch(() => null)
		.then((index) => {
			// The next one may try again.
			if (!index) known = null;
			return index;
		});
	return known;
}
