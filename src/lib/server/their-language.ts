import type { Locale } from '../contracts/locales.ts';
import { BEGIN, END, languageOfSign, SIGNS, unmarked } from '../languages/mark.ts';

/** A comment, a script or a style as a whole, a tag, or words. */
const PIECES = /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>|<\/?[a-zA-Z](?:"[^"]*"|'[^']*'|[^"'>])*>|<|[^<]+/g;
const VOID = /^<(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)\b/i;
/** These hold letters only. */
const LETTERS = /^<(option|textarea|title)\b/i;
/** Says that some words are English. It stays only on a page where that is so. */
const NOTICE = /<(p|li)\b[^>]*\sdata-partly\b[^>]*>[\s\S]*?<\/\1>/g;

/** Words between two signs. `ours`: a word of the interface that is not translated. */
type Said = { lang: Locale; ours: boolean };
/**
 * The page with `lang="en"` on every word that has no translation yet (`marked`), with the language of every name that
 * is put together with other words (`inLanguage`), and without the signs. If an element
 * has nothing else in it, the element says it itself. In an attribute nothing can say it. The notice is there for words
 * in sight: not for the title of the window, for what is hidden or folded, or for the bottom of the page, whose words
 * of the law are English on purpose.
 */
export function inTheirLanguage(html: string): string {
	if (!SIGNS.test(html)) return html.replace(NOTICE, '');
	const pieces = html.match(PIECES) ?? [];
	const isNote = (i: number) => pieces[i]?.startsWith('<!--');
	/** `away`: not in sight when the page opens. `folded`: only its `summary` is. */
	const open: { said: Said[]; letters: boolean; away: boolean; folded: boolean }[] = [{ said: [], letters: false, away: false, folded: false }];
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
				const around = open.at(-1)!;
				const names = piece.replace(/"[^"]*"|'[^']*'/g, '');
				open.push({
					said: [],
					letters: LETTERS.test(piece),
					away: around.away || (around.folded && !/^<summary\b/.test(piece)) || /^<(title|template|dialog)\b/.test(piece) || /\shidden(?=[\s=>])/.test(names),
					folded: /^<details\b/.test(piece) && !/\sopen(?=[\s=>])/.test(names)
				});
				tag = i;
			} else tag = -1;
			return;
		}
		const at = open.at(-1)!;
		if (at.said.length === 0 && !SIGNS.test(piece)) return void (tag = piece.trim() ? -1 : tag);
		const parts: { said: Said | undefined; words: string }[] = [];
		for (const words of piece.split(SIGNS)) {
			if (words === BEGIN) at.said.push({ lang: 'en', ours: true });
			else if (words === END) at.said.pop();
			else if (SIGNS.test(words)) at.said.push({ lang: languageOfSign(words), ours: false });
			else if (words) {
				const said = words.trim() === '' ? undefined : at.said.at(-1);
				const last = parts.at(-1);
				if (last && last.said?.lang === said?.lang && last.said?.ours === said?.ours) last.words += words;
				else parts.push({ said, words });
			}
		}
		if (!bottom && !at.away && !at.folded && parts.some((p) => p.said?.ours)) seen = true;
		let next = i + 1;
		while (isNote(next)) next++;
		const [first] = parts.flatMap((p) => (p.words.trim() ? [p.said?.lang] : []));
		const alone = tag >= 0 && first && parts.every((p) => p.said?.lang === first || !p.words.trim()) && pieces[next]?.startsWith('</') && !/\slang=/.test(pieces[tag]!);
		if (alone) pieces[tag] = pieces[tag]!.replace(/>$/, ` lang="${first}">`);
		pieces[i] = parts.map(({ said, words }) => (said && !alone && !at.letters ? `<span lang="${said.lang}">${words}</span>` : words)).join('');
		tag = -1;
	});
	const page = pieces.join('');
	return seen ? page : page.replace(NOTICE, '');
}
