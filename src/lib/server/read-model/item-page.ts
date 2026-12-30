import type { Locale } from '../../contracts/locales.ts';
import { COLOURS, familyOf, type Colour } from '../../colours.ts';
import type { Surface } from '../../contracts/systems.ts';
import type { AssetIndex } from '../../contracts/assets.ts';
import type { ItemKind, LabelRef } from '../../contracts/web.ts';
import { readBack } from '../../back.ts';
import { viewById } from '../../contracts/views.ts';
import { MAX_RESULTS, notStatedKind, readConditions, readPlace, readSongsPlace, readText, type Conditions, type Place, type ReadConditions } from '../../search-address.ts';
import type { DyeColours } from '../assets/dye-colours.ts';
import { textsOf } from './read.ts';
import { picturedFirst } from './pictured.ts';
import { readSongs, type SongsContent } from './songs.ts';
import { readResults, RESULTS_PER_PAGE, type ResultPage } from './search-results.ts';
import type { Category, KindCount } from './search.ts';
import type { PageSource } from './source.ts';
import { tilesFrom, type ShopChoice, type Tile, type Tiles } from './tiles.ts';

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
	/** What is of one part stands together, if no order is asked for. */
	parted: boolean;
	/** The headings between the results: from which of them on, and of what. None: the list has no parts. */
	parts: { from: number; kind: ItemKind | null; name: LabelRef | null }[];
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
export async function itemQuery(source: PageSource, { text, categories, method, kind, use, side, dyed, takes, colour, shop, order, tooLong }: Omit<ReadConditions, 'ignored'>, coloursOf = noColours) {
	const known = await source.search.categories();
	const kinds = await source.search.kinds();
	const sides = await source.search.sides();
	const dyes = await source.search.dyes();
	const { shops, takers } = tilesFrom(await source.tiles());
	const taking = takes === undefined ? [] : takers(takes);
	const colours = asksForColours({ text, categories, method, ...(kind && { kind }), ...(colour && { colour }), ...(order && { order }) }) ? await coloursOf() : new Map<string, string>();
	const conditions: Conditions = { text, categories: categories.filter((c) => known.some(({ key }) => key === c) || (notStatedKind(c) !== null && known.some(({ kind }) => kind === notStatedKind(c)))), method, ...(kind && kinds.some((k) => k.kind === kind) && { kind }), ...(use && { use }), ...(side && sides.includes(side) && { side }), ...(dyed && dyes && { dyed }), ...(takes && taking.length > 0 && { takes }), ...(colour && [...colours.values()].some((shade) => familyOf(shade) === colour) && { colour }), ...(shop && shops.some(({ key }) => key === shop) && { shop }), ...(order && { order }) };
	return { known, kinds, sides, dyes, shops, colours, conditions, query: tooLong ? null : { ...conditions, colours, types: ['item' as const], ...(conditions.takes && { only: taking }) } };
}

/** What a tile says besides picture and name. */
export async function readTiles(source: PageSource, items: { ref: { id: string } }[]): Promise<Record<string, Tile>> {
	const { of } = tilesFrom(await source.tiles());
	return Object.fromEntries(items.flatMap(({ ref: { id } }) => (of.has(id) ? [[id, of.get(id)!]] : [])));
}

/** One kind, one set or what takes one dye has parts, but not one part alone. */
const isParted = ({ kind, categories, takes }: Pick<Conditions, 'kind' | 'categories' | 'takes'>) =>
	(kind !== undefined || takes !== undefined || categories.some((c) => c.startsWith('series:'))) && !categories.some((c) => /^(clothing_part|decor_category|resource_family):/.test(c));

/** Things that there are pictures of come first, unless a name, an order, a shop or a colour is asked for. undefined: as the search has them. */
export const orderFor = (source: PageSource, query: Awaited<ReturnType<typeof itemQuery>>['query'], locale: Locale, pictures: AssetIndex['pictures'] | null) => {
	if (!query || !pictures || query.text || query.order || query.shop || query.colour) return undefined;
	return picturedFirst(source, query, locale, pictures, isParted(query));
};

/** Where another part begins on this leaf. Without a named part there is nothing to tell apart. */
function partsIn(ids: string[], sorts: Tiles['sorts'], known: Category[]): SearchContent['parts'] {
	const parts = ids.map((id) => sorts.get(id) ?? { kind: null, part: null });
	const nameOf = (part: number | null): LabelRef | null => (part !== null && known.some((c) => c.label === part && !c.nameless) ? { state: 'resolved', label: part } : null);
	const all = parts.flatMap(({ kind, part }, from) => (from > 0 && parts[from - 1]!.kind === kind && parts[from - 1]!.part === part ? [] : [{ from, kind, name: nameOf(part) }]));
	return all.some((p) => p.name) ? all : [];
}

/** null: there is no such page of results. */
export async function readItems(
	source: PageSource,
	{ tooLong, ignored, ...read }: ReadConditions,
	locale: Locale,
	place: Place,
	/** Of what there are pictures. */
	pictures: AssetIndex['pictures'] | null = null,
	coloursOf?: ColoursOf,
	/** The order of the same list, where it has been read already. */
	ordered?: ReturnType<typeof orderFor>
): Promise<SearchContent | null> {
	const { known, kinds, sides, dyes, shops, colours, conditions, query } = await itemQuery(source, { ...read, tooLong }, coloursOf);
	const order = ordered ?? orderFor(source, query, locale, pictures);
	const found = await readResults(source, query, locale, place, undefined, order);
	if (!found) return null;
	const categories = known.map(({ key, kind, label, nameless }): CategoryChoice => ({
		key,
		kind,
		name: { state: nameless ? 'no_text' : 'resolved', label }
	}));
	const parts = order && isParted(conditions) ? partsIn(found.results.map((r) => r.ref.id), tilesFrom(await source.tiles()).sorts, known) : [];
	const free = !tooLong && !conditions.text && conditions.categories.length === 0 && !conditions.method && !conditions.kind && !conditions.use && !conditions.side && !conditions.dyed && !conditions.takes && !conditions.colour && !conditions.shop;
	const all = free ? await source.names({ type: 'item' }, locale, 0, 0) : null;
	const tiles = await readTiles(source, found.results);
	const families = Map.groupBy(colours.values(), familyOf);
	return {
		kind: 'search',
		conditions,
		tooLong,
		ignored: ignored || conditions.categories.length < read.categories.length || conditions.kind !== read.kind || conditions.side !== read.side || conditions.dyed !== read.dyed || conditions.takes !== read.takes || conditions.colour !== read.colour || conditions.shop !== read.shop,
		categories,
		kinds,
		sides,
		dyes,
		shops,
		colours: COLOURS.flatMap((colour) => (families.has(colour) ? { colour, total: families.get(colour)!.length } : [])),
		shades: Object.fromEntries(found.results.flatMap(({ ref: { id } }) => (colours.has(id) ? [[id, colours.get(id)!]] : []))),
		parted: isParted(conditions),
		parts,
		tiles,
		...found,
		unnamed: all ? all.total - all.named - all.notShown.length : 0,
		notShown: all?.notShown.length ?? 0,
		withheld: all?.withheld ?? 0,
		texts: await textsOf(source, [found.results, categories, shops, parts, tiles, conditions.takes && { target: { state: 'resolved', ref: { type: 'item', id: conditions.takes } } }], [], locale)
	};
}

/** The list beside an item: the leaf that its address names (`from`), also that of the songs, and otherwise that of its kind on which it stands. */
export async function readBeside(source: PageSource, id: string, kind: ItemKind | null | undefined, params: URLSearchParams, locale: Locale, pictures: AssetIndex['pictures'] | null = null, coloursOf?: ColoursOf): Promise<SearchContent | SongsContent> {
	const from = readBack(params);
	const isNamed = from?.path === viewById('I01V').path;
	const asked = new URLSearchParams(isNamed ? from.query : kind ? { kind } : {});
	if (isNamed && readSongsPlace(asked)) return readSongs(source, readText(asked).text, locale);
	const conditions = readConditions(asked);
	let order: ReturnType<typeof orderFor>;
	const leaf = async (): Promise<Place> => {
		const { query } = await itemQuery(source, conditions);
		if (isNamed || !query) return readPlace(asked) ?? FIRST;
		// Without a list that the address names there is only the kind.
		order = orderFor(source, query, locale, pictures);
		const ids = order ? await order.ids() : (await source.search.find({ text: '', categories: [], method: null, ...(query.kind && { kind: query.kind }), types: query.types, locale, offset: 0, limit: MAX_RESULTS, bare: true })).hits.map((h) => h.ref.id);
		return { page: Math.floor(Math.max(0, ids.indexOf(id)) / RESULTS_PER_PAGE) + 1, release: null };
	};
	const place = await leaf();
	return (await readItems(source, conditions, locale, place, pictures, coloursOf, order)) ?? (await readItems(source, conditions, locale, FIRST, pictures, coloursOf, order))!;
}
const FIRST: Place = { page: 1, release: null };
