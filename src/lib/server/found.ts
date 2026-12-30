import type { FoundIndex, FoundItem, FoundWord } from '../contracts/found.ts';
import { LOCALE_NAMES, type Locale } from '../contracts/locales.ts';
import type { Word } from '../hints.ts';
import { unmarked } from '../languages/mark.ts';
import { messagesFor } from '../messages.ts';
import { pageContext } from '../page-context.ts';
import { categoryWords, sameNameWords } from '../same-name.ts';
import type { ReadConditions } from '../search-address.ts';
import type { AssetIndex } from '../contracts/assets.ts';
import type { DyeColours } from './assets/dye-colours.ts';
import { pictureOf } from './assets/shown.ts';
import { itemQuery, orderFor } from './read-model/item-page.ts';
import { textsOf } from './read-model/read.ts';
import { readResults } from './read-model/search-results.ts';
import type { PageSource } from './read-model/source.ts';

/** More than a game has. */
const ALL = 1_000_000;

/** What the pages of the search say, all at once: it is the same search and the same words, only not cut into pages.
 * It is the largest answer of the site, so everything is read for all of them at once. */
export async function readFound(source: PageSource, conditions: ReadConditions, locale: Locale, pictures: AssetIndex['pictures'] | null = null, coloursOf?: () => Promise<DyeColours>): Promise<FoundIndex> {
	const { query } = await itemQuery(source, conditions, coloursOf);
	const { results } = (await readResults(source, query, locale, { page: 1, release: null }, ALL, orderFor(source, query, locale, pictures)))!;
	// The page asks for the names of its 50 results. For thousands that would be most of the work.
	const names = results.length > 0 ? await source.allNames('item', locale) : [];
	const named = new Set(names.map((n) => n.id));
	const labels = [...new Map(results.flatMap((r) => r.categories).map((l) => [JSON.stringify(l), l])).values()];
	const texts = await textsOf(source, [labels, results.flatMap(({ ref }) => (named.has(ref.id) ? [] : { ref }))], [], locale);
	for (const { id, text, fallback } of names) texts.texts.push({ ref: { type: 'item', id }, part: null, field: 'name', text, fallback });
	const { messages: m } = messagesFor(locale);
	const page = pageContext(locale, m, texts);
	const wordOf = ({ text, fallback, ours }: Word): FoundWord => ({ text: unmarked(text), ...(ours ? { language: null } : fallback && { language: fallback }) });

	const categories: FoundWord[] = [];
	const places = new Map<string, number>();
	const placeOf = (word: ReturnType<typeof page.labelOf>) => {
		const key = JSON.stringify(word);
		if (!places.has(key)) {
			places.set(key, categories.push('text' in word ? wordOf(word) : { text: unmarked(m.gap[word.gap]), language: null }) - 1);
		}
		return places.get(key)!;
	};
	const items = results.map(({ ref, match, twin, categories: labels, methods }): FoundItem => {
		const name = page.wordOf(ref);
		const picture = pictures && pictureOf(pictures, ref.id, 160);
		return {
			id: ref.id,
			// That a name is withdrawn is said in our words, as on the page. Without a name at all the script has its own.
			...(name && (!name.nameless || texts.notShown.names.includes(ref.id)) && { name: wordOf(name) }),
			...(picture && { picture: picture.path }),
			// Its picture says what it is; two of one name are told apart by their words too.
			categories: twin ? categoryWords(page, labels).map(placeOf) : [],
			...(match && { match: { words: unmarked(m.search.foundAs(LOCALE_NAMES[match.locale])), text: match.text, language: match.locale } }),
			...(twin && { same: unmarked(sameNameWords(m, methods)) })
		};
	});
	return { language: locale, categories, items };
}
