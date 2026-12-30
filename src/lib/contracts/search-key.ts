/** Printable ASCII with single spaces inside. */
const PLAIN = /^[!-~]+(?: [!-~]+)*$/;

/**
 * A text without differences in width, compatibility forms, case and spaces, as Unicode defines them (its case
 * folding makes ß equal to ss). The addresses of categories are made of it, so it must not change.
 */
export function plainKey(text: string): string {
	// Most names: nothing but case can differ.
	if (PLAIN.test(text)) return text.toLowerCase();
	return text
		.normalize('NFKC')
		.toLowerCase()
		.replaceAll('ß', 'ss')
		.replaceAll('ς', 'σ')
		.normalize('NFKC')
		.replace(/[\p{Cc}\s]+/gu, ' ')
		.trim();
}

/** Letters that Unicode does not take apart into a letter and an accent. */
const LETTERS: Record<string, string> = { ı: 'i', ł: 'l', ø: 'o', đ: 'd', æ: 'ae', œ: 'oe' };
/** Scripts that put no spaces between words. */
const UNSPACED = '\\p{Script=Han}\\p{Script=Katakana}\\p{Script=Hiragana}ー';
const SPACE_INSIDE = new RegExp(`(?<=[${UNSPACED}]) (?=[${UNSPACED}])`, 'gu');
const STARTS_UNSPACED = new RegExp(`^[${UNSPACED}]`, 'u');

/**
 * The form in which names and queries are compared; it is never shown. The import and the search must both use this
 * function. What people leave out or type in another way is made equal: accents of Latin letters, hiragana and
 * katakana, forms of quotes and hyphens, the middle dot, and spaces between characters that need none.
 *
 * Voiced and small kana, the long-vowel mark and variants of ideographs stay different: they tell words apart
 * (ブーツ, ブツ). `near.ts` suggests such names instead of calling them found.
 */
export function searchKey(text: string): string {
	const plain = plainKey(text);
	if (PLAIN.test(plain)) return plain;
	const key = plain
		.normalize('NFD')
		.replace(/(\p{Script=Latin})\p{Mn}+/gu, '$1')
		.normalize('NFC')
		.replace(/[ıłøđæœ]/g, (c) => LETTERS[c]!)
		.replace(/[ぁ-ゖゝゞ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
		.replace(/[‘’‚‛ʼ′]/g, "'")
		.replace(/[“”„‟«»″]/g, '"')
		.replace(/[‐‑‒–—―−─]/g, '-')
		.replace(/(?<=[ァ-ヶー])-/g, 'ー')
		// The middle dot, and the soft hyphens of a long name that was copied from a page.
		.replace(/[・·\u00ad]/g, '')
		.replace(SPACE_INSIDE, '')
		.trim();
	// Nothing but a middle dot.
	return key || plain;
}

/** A text in a script without spaces: every part of a name can be a word there. */
export const isUnspaced = (key: string) => STARTS_UNSPACED.test(key);
