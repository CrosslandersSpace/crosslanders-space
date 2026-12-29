import type { Locale } from '../contracts/locales.ts';

/** Words, or something that stands in them and is shown as a whole. */
export type Part<Thing> = string | Thing;

/** A piece ends before it has more letters than this. One long sentence stays whole. */
const LETTERS: Partial<Record<Locale, number>> = { ja: 95, ko: 110, 'zh-Hans': 85, 'zh-Hant': 85 };
const MOST_LETTERS = 210;
const MOST_SENTENCES = 3;
/** About so long is the name of a thing. */
const NAME = 7;
/** Behind the end of a sentence. Where words stand apart there has to be a space, so that "16.0.2" stays together. */
const ENDS = { apart: /(?<=[.!?…]["”’)\]»]?)(?=\s)/u, close: /(?<=[。！？!?][」』）)]?)(?![。！？!?」』）)\s]|$)/u };

/** Words in brackets are part of the sentence that goes on behind them. */
const goesOn = (before: string, after: string) => /[？?！!][」』）)]$/u.test(before) && /^[ぁ-んァ-ヶ、]/u.test(after);
function sentencesIn(text: string, locale: Locale): string[] {
	if (!['ja', 'zh-Hans', 'zh-Hant'].includes(locale)) return text.split(ENDS.apart);
	return text.split(ENDS.close).reduce<string[]>((all, words) => {
		if (all.length > 0 && goesOn(all.at(-1)!, words)) all[all.length - 1] += words;
		else all.push(words);
		return all;
	}, []);
}

/** A text in pieces that somebody says one after the other. Put together again they are the same text. */
export function piecesOf<Thing extends object>(parts: Part<Thing>[], locale: Locale): Part<Thing>[][] {
	const sentences: Part<Thing>[][] = [[]];
	for (const part of parts) {
		if (typeof part !== 'string') {
			sentences.at(-1)!.push(part);
			continue;
		}
		sentencesIn(part, locale).forEach((words, i) => {
			if (i > 0) sentences.push([]);
			if (words !== '') sentences.at(-1)!.push(words);
		});
		if (/[。！？!?.…]["”’)\]»」』）]?\s*$/u.test(part)) sentences.push([]);
	}
	const most = LETTERS[locale] ?? MOST_LETTERS;
	const long = (sentence: Part<Thing>[]) => sentence.reduce((sum, p) => sum + (typeof p === 'string' ? p.length : NAME), 0);
	const pieces: { parts: Part<Thing>[]; long: number; sentences: number }[] = [];
	for (const sentence of sentences.filter((s) => s.length > 0)) {
		const last = pieces.at(-1);
		if (last && last.sentences < MOST_SENTENCES && last.long + long(sentence) <= most) {
			last.parts.push(...sentence);
			last.long += long(sentence);
			last.sentences++;
		} else pieces.push({ parts: [...sentence], long: long(sentence), sentences: 1 });
	}
	return pieces.map((p) => p.parts);
}
