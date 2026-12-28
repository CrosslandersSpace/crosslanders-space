import type { Locale } from '../contracts/locales.ts';
import type { QuestionOnShelf, ShelfWord, SongOnShelf } from '../contracts/shelves.ts';
import type { Slot, Target } from '../contracts/web.ts';
import { targetDisplay } from '../contracts/links.ts';
import { groupDigits, quantityText } from '../display.ts';
import type { Word } from '../hints.ts';
import { messagesFor } from '../messages.ts';
import { pageContext, type PageContext } from '../page-context.ts';
import { waysTo, type Way } from '../songs/ways.ts';
import { readAllHearable } from './assets/songs.ts';
import type { AssetSource } from './assets/source.ts';
import { readQuestions } from './editorial/questions.ts';
import type { ArticleSource } from './editorial/source.ts';
import { readSongs } from './read-model/songs.ts';
import type { PageSource } from './read-model/source.ts';

/** As many questions as fit under what the resident says. */
const FEW = 6;
export const said = (word: Word | null, m: PageContext['m']): ShelfWord => (word ? { text: word.text, ...(word.fallback && { lang: word.fallback }) } : { text: m.unknown });
export const wordOfTarget = (target: Target, page: PageContext) => said(target.state === 'resolved' ? page.wordOf(target.ref) : null, page.m);

/** The first price in a few words, else how one gets it. All prices and sellers are on the page of the song. */
function inBrief(ways: Way[], page: PageContext): ShelfWord[] {
	const { m } = page;
	const { prices, others } = waysTo(ways);
	if (prices.length > 0) {
		const costs = prices.find((p) => p.costs?.length)?.costs;
		const isPlain = (slot: Slot) => slot.kind === 'target' && !slot.conditional && targetDisplay(slot.target, page.wordOf, page.pathOf).known;
		if (!costs) return [{ text: m.songs.priceUnknown }];
		if (!costs.every(isPlain)) return [{ text: m.songs.priceThere }];
		return costs.flatMap((slot, i) =>
			slot.kind === 'target' ? [{ text: i > 0 ? ' + ' : '' }, wordOfTarget(slot.target, page), { text: ` ${groupDigits(quantityText(slot.quantity, m), page.locale).map((p) => p.grouped ?? p.text).join('')}` }] : []
		).filter((w) => w.text !== '');
	}
	if (others.length > 0) return [{ text: [...new Set(others.map((o) => m.method[o.method]))].join(m.search.between) }];
	return [{ text: m.songs.wayUnknown }];
}

/** Only songs that can be heard: this is for listening. */
export async function readSongShelf(source: PageSource, assets: AssetSource, locale: Locale): Promise<SongOnShelf[]> {
	const hearable = new Set(await readAllHearable(assets));
	if (hearable.size === 0) return [];
	const { songs, texts } = await readSongs(source, '', locale);
	const page = pageContext(locale, messagesFor(locale).messages, texts);
	return songs
		.filter(({ ref }) => hearable.has(ref.id))
		.sort((a, b) => Number(page.nameOf(b.ref) !== null) - Number(page.nameOf(a.ref) !== null) || (page.nameOf(a.ref) ?? '').localeCompare(page.nameOf(b.ref) ?? '', locale))
		.map(({ ref, keys, acquisition }) => ({ id: ref.id, name: said(page.wordOf(ref), page.m), page: page.pathOf(ref)!, keys, get: inBrief(acquisition, page) }));
}

/** The first question of each topic, so that they are about different things. */
export async function readQuestionShelf(source: PageSource, articles: ArticleSource, locale: Locale): Promise<QuestionOnShelf[]> {
	const { topics, texts } = await readQuestions(articles, source, locale);
	const page = pageContext(locale, messagesFor(locale).messages, texts);
	return topics
		.flatMap(({ questions }) => {
			const first = questions.find((q) => q.summary.kind === 'text' && q.summary.confirmed);
			if (first?.summary.kind !== 'text') return [];
			const own = first.lang === locale ? {} : { lang: first.lang };
			return [
				{
					page: `/${locale}/community/questions#${first.id}`,
					question: { text: first.title, ...own },
					answer: first.summary.parts.map((p) => (typeof p === 'string' ? { text: p, ...own } : wordOfTarget(p.target, page)))
				}
			];
		})
		.slice(0, FEW);
}
