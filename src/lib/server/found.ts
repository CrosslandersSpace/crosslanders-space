import type { FoundIndex, FoundItem, FoundWord } from '../contracts/found.ts';
import { LOCALE_NAMES, type Locale } from '../contracts/locales.ts';
import type { LabelRef } from '../contracts/web.ts';
import type { Word } from '../hints.ts';
import { messagesFor } from '../messages.ts';
import { pageContext } from '../page-context.ts';
import { sameNameWords } from '../same-name.ts';
import type { ReadConditions } from '../search-address.ts';
import { readItems } from './read-model/item-page.ts';
import type { PageSource } from './read-model/source.ts';

/** More than a game has. */
const ALL = 1_000_000;

/** What the pages of the search say, all at once: it is the same search and the same words, only not cut into pages. */
export async function readFound(source: PageSource, conditions: ReadConditions, locale: Locale): Promise<FoundIndex> {
	const content = (await readItems(source, conditions, locale, { page: 1, release: null }, ALL))!;
	const { messages: m } = messagesFor(locale);
	const page = pageContext(locale, m, content.texts);
	const wordOf = ({ text, fallback, ours }: Word): FoundWord => ({ text, ...(ours ? { language: null } : fallback && { language: fallback }) });

	const categories: FoundWord[] = [];
	const places = new Map<string, number>();
	const placeOf = (label: LabelRef) => {
		const key = JSON.stringify(label);
		if (!places.has(key)) {
			const word = page.labelOf(label);
			places.set(key, categories.push('text' in word ? wordOf(word) : { text: m.gap[word.gap], language: null }) - 1);
		}
		return places.get(key)!;
	};
	const items = content.results.map(({ ref, match, twin, categories: labels, methods }): FoundItem => {
		const name = page.wordOf(ref);
		return {
			id: ref.id,
			...(name && !name.nameless && { name: wordOf(name) }),
			categories: labels.map(placeOf),
			...(match && { match: { words: m.search.foundAs(LOCALE_NAMES[match.locale]), text: match.text, language: match.locale } }),
			...(twin && { same: sameNameWords(m, ref.id, methods) })
		};
	});
	return { language: locale, categories, items };
}
