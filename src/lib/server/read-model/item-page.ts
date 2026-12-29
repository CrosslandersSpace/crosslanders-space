import type { Locale } from '../../contracts/locales.ts';
import { COLOURS, familyOf, type Colour } from '../../colours.ts';
import type { Surface } from '../../contracts/systems.ts';
import type { LabelRef } from '../../contracts/web.ts';
import { notStatedKind, type Conditions, type Place, type ReadConditions } from '../../search-address.ts';
import type { DyeColours } from '../assets/dye-colours.ts';
import { textsOf } from './read.ts';
import { readResults, type ResultPage } from './search-results.ts';
import type { Category, KindCount } from './search.ts';
import type { PageSource } from './source.ts';
import { tilesFrom, type ShopChoice, type Tile } from './tiles.ts';

export type CategoryChoice = { key: string; kind: Category['kind']; name: LabelRef };
export type SearchContent = ResultPage & {
	kind: 'search';
	/** What was applied. Nothing is searched for if the text is too long. */
	conditions: Conditions;
	categories: CategoryChoice[];
	/** What the items are, with how many there are of each. None: this release does not say it. */
	kinds: KindCount[];
	/** What one can choose from. None: this release does not have it. */
	sides: Surface[];
	/** Whether one can ask for what takes a dye; likewise. */
	dyes: boolean;
	/** Who sells something. */
	shops: ShopChoice[];
	/** Of the dyes, with how many there are of each. Only while dyes are asked for. */
	colours: { colour: Colour; total: number }[];
	/** `#rrggbb` of the dyes in the results; likewise. */
	shades: Record<string, string>;
	/** Of the results, by their numbers. */
	tiles: Record<string, Tile>;
	/** Items without a name, which come last; only counted while no condition is set. */
	unnamed: number;
	/** Items whose name is withdrawn; likewise. */
	notShown: number;
	/** Not listed, because their names are not for readers; counted likewise. */
	withheld: number;
};

type ColoursOf = () => Promise<DyeColours>;
const noColours: ColoursOf = async () => new Map();

/** `coloursOf`: only asked while dyes are looked for, because the materials are a large file. */
const asksForColours = ({ kind, colour, order }: Conditions) => kind === 'dye' || colour !== undefined || order === 'colour';

/** What is searched for: only by categories that there are. `query` null: the text is too long. */
export async function itemQuery(source: PageSource, { text, categories, method, kind, use, side, dyed, colour, shop, order, tooLong }: Omit<ReadConditions, 'ignored'>, coloursOf = noColours) {
	const known = await source.search.categories();
	const kinds = await source.search.kinds();
	const sides = await source.search.sides();
	const dyes = await source.search.dyes();
	const { shops } = tilesFrom(await source.tiles());
	const colours = asksForColours({ text, categories, method, ...(kind && { kind }), ...(colour && { colour }), ...(order && { order }) }) ? await coloursOf() : new Map<string, string>();
	const conditions: Conditions = { text, categories: categories.filter((c) => known.some(({ key }) => key === c) || (notStatedKind(c) !== null && known.some(({ kind }) => kind === notStatedKind(c)))), method, ...(kind && kinds.some((k) => k.kind === kind) && { kind }), ...(use && { use }), ...(side && sides.includes(side) && { side }), ...(dyed && dyes && { dyed }), ...(colour && [...colours.values()].some((shade) => familyOf(shade) === colour) && { colour }), ...(shop && shops.some(({ key }) => key === shop) && { shop }), ...(order && { order }) };
	return { known, kinds, sides, dyes, shops, colours, conditions, query: tooLong ? null : { ...conditions, colours, types: ['item' as const] } };
}

/** What a tile says besides picture and name. */
export async function readTiles(source: PageSource, items: { ref: { id: string } }[]): Promise<Record<string, Tile>> {
	const { of } = tilesFrom(await source.tiles());
	return Object.fromEntries(items.flatMap(({ ref: { id } }) => (of.has(id) ? [[id, of.get(id)!]] : [])));
}

/** null: there is no such page of results. */
export async function readItems(
	source: PageSource,
	{ tooLong, ignored, ...read }: ReadConditions,
	locale: Locale,
	place: Place,
	coloursOf?: ColoursOf
): Promise<SearchContent | null> {
	const { known, kinds, sides, dyes, shops, colours, conditions, query } = await itemQuery(source, { ...read, tooLong }, coloursOf);
	const found = await readResults(source, query, locale, place);
	if (!found) return null;
	const categories = known.map(({ key, kind, label, nameless }): CategoryChoice => ({
		key,
		kind,
		name: { state: nameless ? 'no_text' : 'resolved', label }
	}));
	const free = !tooLong && !conditions.text && conditions.categories.length === 0 && !conditions.method && !conditions.kind && !conditions.use && !conditions.side && !conditions.dyed && !conditions.colour && !conditions.shop;
	const all = free ? await source.names({ type: 'item' }, locale, 0, 0) : null;
	const tiles = await readTiles(source, found.results);
	const families = Map.groupBy(colours.values(), familyOf);
	return {
		kind: 'search',
		conditions,
		tooLong,
		ignored: ignored || conditions.categories.length < read.categories.length || conditions.kind !== read.kind || conditions.side !== read.side || conditions.dyed !== read.dyed || conditions.colour !== read.colour || conditions.shop !== read.shop,
		categories,
		kinds,
		sides,
		dyes,
		shops,
		colours: COLOURS.flatMap((colour) => (families.has(colour) ? { colour, total: families.get(colour)!.length } : [])),
		shades: Object.fromEntries(found.results.flatMap(({ ref: { id } }) => (colours.has(id) ? [[id, colours.get(id)!]] : []))),
		tiles,
		...found,
		unnamed: all ? all.total - all.named - all.notShown.length : 0,
		notShown: all?.notShown.length ?? 0,
		withheld: all?.withheld ?? 0,
		texts: await textsOf(source, [found.results, categories, shops, tiles], [], locale)
	};
}
