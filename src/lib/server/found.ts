import type { FoundIndex, FoundItem, FoundWord } from '../contracts/found.ts';
import { LOCALE_NAMES, type Locale } from '../contracts/locales.ts';
import type { Word } from '../hints.ts';
import { unmarked } from '../languages/mark.ts';
import { messagesFor } from '../messages.ts';
import { pageContext } from '../page-context.ts';
import { categoryWords, sameNameWords, setFirst } from '../same-name.ts';
import type { ReadConditions } from '../search-address.ts';
import type { AssetIndex } from '../contracts/assets.ts';
import type { DyeColours } from './assets/dye-colours.ts';
import { pictureOf } from './assets/shown.ts';
import { itemQuery, orderFor } from './read-model/item-page.ts';
import { textsOf } from './read-model/read.ts';
import { readResults } from './read-model/search-results.ts';
import type { PageSource } from './read-model/source.ts';
import { tilesFrom, type Tile } from './read-model/tiles.ts';
import { quantityText } from '../display.ts';
import { iconOf } from '../item-icon.ts';

/** More than a game has. */
const ALL = 1_000_000;

/** What the pages of the search say, all at once: it is the same search and the same words, only not cut into pages.
 * It is the largest answer of the site, so everything is read for all of them at once. */
export async function readFound(source: PageSource, conditions: ReadConditions, locale: Locale, pictures: AssetIndex['pictures'] | null = null, coloursOf?: () => Promise<DyeColours>): Promise<FoundIndex> {
	const { query, colours, known } = await itemQuery(source, conditions, coloursOf);
	const { results } = (await readResults(source, query, locale, { page: 1, release: null }, ALL, orderFor(source, query, locale, pictures)))!;
	// The page asks for the names of its 50 results. For thousands that would be most of the work.
	const names = results.length > 0 ? await source.allNames('item', locale) : [];
	const named = new Set(names.map((n) => n.id));
	const labels = [...new Map(results.flatMap((r) => r.categories).map((l) => [JSON.stringify(l), l])).values()];
	const { of: tiles } = tilesFrom(await source.tiles());
	const own = results.flatMap((r) => tiles.get(r.ref.id) ?? []);
	const coinsOf = [...new Map(own.flatMap((t) => t.price?.costs.map((c) => [c.target.ref.id, { ref: c.target.ref }] as const) ?? [])).values()];
	const gradesOf = [...new Map(own.flatMap(({ rarity }) => (rarity.length === 1 && rarity[0]!.step ? [[JSON.stringify(rarity[0]!.label), { label: rarity[0]!.label, step: rarity[0]!.step }] as const] : []))).values()];
	const texts = await textsOf(source, [labels, coinsOf, gradesOf, results.flatMap(({ ref }) => (named.has(ref.id) ? [] : { ref }))], [], locale);
	for (const { id, text, fallback } of names) texts.texts.push({ ref: { type: 'item', id }, part: null, field: 'name', text, fallback });
	const { messages: m } = messagesFor(locale);
	const page = pageContext(locale, m, texts);
	const wordOf = ({ text, fallback, ours }: Word): FoundWord => ({ text: unmarked(text), ...(ours ? { language: null } : fallback && { language: fallback }) });

	const categories: FoundWord[] = [];
	const placesOf = new Map<string, number>();
	const placeOf = (word: ReturnType<typeof page.labelOf>) => {
		const key = JSON.stringify(word);
		if (!placesOf.has(key)) {
			placesOf.set(key, categories.push('text' in word ? wordOf(word) : { text: unmarked(m.gap[word.gap]), language: null }) - 1);
		}
		return placesOf.get(key)!;
	};
	const places = { coin: new Map(coinsOf.map(({ ref }, i) => [ref.id, i])), grade: new Map(gradesOf.map(({ label }, i) => [JSON.stringify(label), i])) };
	const footOf = ({ price, rarity }: Tile): Pick<FoundItem, 'costs' | 'pieces' | 'grade'> => ({
		...(price && price.costs.length > 0 && { costs: price.costs.map(({ target, amount }): [number, number] => [places.coin.get(target.ref.id)!, amount]) }),
		...(price && price.costs.length > 0 && price.quantity.state === 'given' && price.quantity.value !== 1 && { pieces: unmarked(quantityText(price.quantity, m)) }),
		...(rarity.length === 1 && rarity[0]!.step && { grade: places.grade.get(JSON.stringify(rarity[0]!.label))! })
	});
	const items = results.map(({ ref, kind, match, twin, categories: labels, methods }): FoundItem => {
		const name = page.wordOf(ref);
		const picture = pictures && pictureOf(pictures, ref.id, 160);
		const tile = tiles.get(ref.id);
		return {
			id: ref.id,
			// That a name is withdrawn is said in our words, as on the page. Without a name at all the script has its own.
			...(name && (!name.nameless || texts.notShown.names.includes(ref.id)) && { name: wordOf(name) }),
			...(picture && { picture: picture.path }),
			...(!picture && (colours.has(ref.id) ? { shade: colours.get(ref.id)! } : { kind: iconOf(kind, labels.flatMap((l) => ('label' in l ? known.filter((c) => c.label === l.label).map((c) => c.kind) : []))) })),
			...(tile && footOf(tile)),
			// Its picture says what it is; two of one name are told apart by their words too.
			categories: twin ? categoryWords(page, setFirst(labels, tile?.series)).map(placeOf) : [],
			...(match && { match: { words: unmarked(m.search.foundAs(LOCALE_NAMES[match.locale])), text: match.text, language: match.locale } }),
			...(twin && { same: unmarked(sameNameWords(m, methods)) })
		};
	});
	const coins = coinsOf.map(({ ref }) => {
		const picture = pictures && pictureOf(pictures, ref.id, 128);
		// As on the page: a large one would weigh more than all else of the row.
		return { name: unmarked(page.nameOf(ref) ?? m.unknown), ...(picture && picture.width <= 256 && { picture: picture.path }) };
	});
	const grades = gradesOf.map(({ label, step }) => {
		const word = page.labelOf(label);
		return { step, ...('text' in word && { name: unmarked(word.text) }) };
	});
	return { language: locale, numbers: unmarked(m.tag), between: unmarked(m.search.between), categories, coins, grades, items };
}
