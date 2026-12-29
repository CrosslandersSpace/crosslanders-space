import { BEGIN, END, unmarked } from '../languages/mark.ts';

/** A comment, a script or a style as a whole, a tag, or words. */
const PIECES = /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>|<\/?[a-zA-Z](?:"[^"]*"|'[^']*'|[^"'>])*>|<|[^<]+/g;
const VOID = /^<(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)\b/i;
/** These hold letters only. */
const LETTERS = /^<(option|textarea|title)\b/i;
/** Says that some words are English. It stays only on a page where that is so. */
const NOTICE = /<(p|li)\b[^>]*\sdata-partly\b[^>]*>[\s\S]*?<\/\1>/g;

/**
 * The page with `lang="en"` on every word that has no translation yet (`marked`), and without the signs. If an element
 * has nothing else in it, the element says it itself. In an attribute nothing can say it. The bottom of the page has
 * words of the law, which are English on purpose: they alone are no reason for the notice.
 */
export function inTheirLanguage(html: string): string {
	if (!html.includes(BEGIN)) return html.replace(NOTICE, '');
	const pieces = html.match(PIECES) ?? [];
	const isNote = (i: number) => pieces[i]?.startsWith('<!--');
	const open: { depth: number; letters: boolean }[] = [{ depth: 0, letters: false }];
	let seen = false;
	let bottom = false;
	/** Where the last tag stands, if nothing but notes came behind it. */
	let tag = -1;
	pieces.forEach((piece, i) => {
		if (isNote(i)) return;
		if (piece.startsWith('<') && piece !== '<') {
			pieces[i] = unmarked(piece);
			if (piece.startsWith('</')) {
				if (open.length > 1) open.pop();
				tag = -1;
			} else if (!/^<(script|style)\b/.test(piece) && !VOID.test(piece) && !piece.endsWith('/>')) {
				if (/^<footer\b/.test(piece)) bottom = true;
				open.push({ depth: 0, letters: LETTERS.test(piece) });
				tag = i;
			} else tag = -1;
			return;
		}
		const at = open.at(-1)!;
		if (at.depth === 0 && !piece.includes(BEGIN)) return void (tag = piece.trim() ? -1 : tag);
		const parts: { english: boolean; words: string }[] = [];
		for (const words of piece.split(/([\uFDD0\uFDD1])/)) {
			if (words === BEGIN) at.depth++;
			else if (words === END) at.depth = Math.max(0, at.depth - 1);
			else if (words) {
				const english = at.depth > 0 && words.trim() !== '';
				if (parts.at(-1)?.english === english) parts.at(-1)!.words += words;
				else parts.push({ english, words });
			}
		}
		if (!bottom && parts.some((p) => p.english)) seen = true;
		let next = i + 1;
		while (isNote(next)) next++;
		const alone = tag >= 0 && parts.every((p) => p.english || !p.words.trim()) && parts.some((p) => p.english) && pieces[next]?.startsWith('</') && !/\slang=/.test(pieces[tag]!);
		if (alone) pieces[tag] = pieces[tag]!.replace(/>$/, ' lang="en">');
		pieces[i] = parts.map(({ english, words }) => (english && !alone && !at.letters ? `<span lang="en">${words}</span>` : words)).join('');
		tag = -1;
	});
	const page = pieces.join('');
	return seen ? page : page.replace(NOTICE, '');
}
