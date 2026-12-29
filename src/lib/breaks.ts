/** As much as one line of a small tile holds of characters as wide as they are high. */
const LINE = 7;
const LONG = new RegExp(`[\\u30a0-\\u30ff]{${LINE + 1},}`, 'g');
/** A piece this short alone on a line reads like a mistake. */
const SHORT = 3;
let words: Intl.Segmenter | undefined;

/**
 * A name in pieces between which a line may end: only a word in katakana that is longer than a line is taken apart, where one
 * word in it ends and the next begins. The browser finds all other places itself.
 */
export function breaksOf(name: string): string[] {
	const pieces: string[] = [];
	let from = 0;
	for (const { 0: run, index } of name.matchAll(LONG)) {
		words ??= new Intl.Segmenter('ja', { granularity: 'word' });
		let at = 0;
		for (const { segment, index: start } of words.segment(run)) {
			const end = start + segment.length;
			// The sign for a long vowel belongs to the letter before it.
			if (end - at < SHORT || run.length - end < SHORT || run[end] === 'ー') continue;
			pieces.push(name.slice(from, index + end));
			from = index + end;
			at = end;
		}
	}
	return [...pieces, name.slice(from)];
}
