import type { Locale } from '../../contracts/locales.ts';
import type { Surface } from '../../contracts/systems.ts';
import type { AssetIndex } from '../../contracts/assets.ts';
import type { ItemKind, LabelRef } from '../../contracts/web.ts';
import { readBack } from '../../back.ts';
import { viewById } from '../../contracts/views.ts';
import { MAX_RESULTS, notStatedKind, readConditions, readPlace, type Conditions, type Place, type ReadConditions } from '../../search-address.ts';
import { textsOf } from './read.ts';
import { picturedFirst } from './pictured.ts';
import { readResults, RESULTS_PER_PAGE, type ResultPage } from './search-results.ts';
import type { Category, KindCount } from './search.ts';
import type { PageSource } from './source.ts';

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
	/** Items without a name, which come last; only counted while no condition is set. */
	unnamed: number;
	/** Items whose name is withdrawn; likewise. */
	notShown: number;
	/** Not listed, because their names are not for readers; counted likewise. */
	withheld: number;
};

/** What is searched for: only by categories that there are. `query` null: the text is too long. */
export async function itemQuery(source: PageSource, { text, categories, method, kind, use, side, dyed, order, tooLong }: Omit<ReadConditions, 'ignored'>) {
	const known = await source.search.categories();
	const kinds = await source.search.kinds();
	const sides = await source.search.sides();
	const dyes = await source.search.dyes();
	const conditions: Conditions = { text, categories: categories.filter((c) => known.some(({ key }) => key === c) || (notStatedKind(c) !== null && known.some(({ kind }) => kind === notStatedKind(c)))), method, ...(kind && kinds.some((k) => k.kind === kind) && { kind }), ...(use && { use }), ...(side && sides.includes(side) && { side }), ...(dyed && dyes && { dyed }), ...(order && { order }) };
	return { known, kinds, sides, dyes, conditions, query: tooLong ? null : { ...conditions, types: ['item' as const] } };
}

/** Things that there are pictures of come first, unless a name or an order is asked for. undefined: as the search has them. */
export const orderFor = (source: PageSource, query: Awaited<ReturnType<typeof itemQuery>>['query'], locale: Locale, pictures: AssetIndex['pictures'] | null) =>
	query && pictures && !query.text && !query.order ? picturedFirst(source, query, locale, pictures) : undefined;

/** null: there is no such page of results. */
export async function readItems(
	source: PageSource,
	{ tooLong, ignored, ...read }: ReadConditions,
	locale: Locale,
	place: Place,
	/** Of what there are pictures. */
	pictures: AssetIndex['pictures'] | null = null
): Promise<SearchContent | null> {
	const { known, kinds, sides, dyes, conditions, query } = await itemQuery(source, { ...read, tooLong });
	const found = await readResults(source, query, locale, place, undefined, orderFor(source, query, locale, pictures));
	if (!found) return null;
	const categories = known.map(({ key, kind, label, nameless }): CategoryChoice => ({
		key,
		kind,
		name: { state: nameless ? 'no_text' : 'resolved', label }
	}));
	const free = !tooLong && !conditions.text && conditions.categories.length === 0 && !conditions.method && !conditions.kind && !conditions.use && !conditions.side && !conditions.dyed;
	const all = free ? await source.names({ type: 'item' }, locale, 0, 0) : null;
	return {
		kind: 'search',
		conditions,
		tooLong,
		ignored: ignored || conditions.categories.length < read.categories.length || conditions.kind !== read.kind || conditions.side !== read.side || conditions.dyed !== read.dyed,
		categories,
		kinds,
		sides,
		dyes,
		...found,
		unnamed: all ? all.total - all.named - all.notShown.length : 0,
		notShown: all?.notShown.length ?? 0,
		withheld: all?.withheld ?? 0,
		texts: await textsOf(source, [found.results, categories], [], locale)
	};
}

/** The list beside an item: the leaf that its address names (`from`), and otherwise that of its kind on which it stands. */
export async function readBeside(source: PageSource, id: string, kind: ItemKind | null | undefined, params: URLSearchParams, locale: Locale, pictures: AssetIndex['pictures'] | null = null): Promise<SearchContent> {
	const from = readBack(params);
	const isNamed = from?.path === viewById('I01V').path;
	const asked = new URLSearchParams(isNamed ? from.query : kind ? { kind } : {});
	const conditions = readConditions(asked);
	const leaf = async (): Promise<Place> => {
		const { query } = await itemQuery(source, conditions);
		if (isNamed || !query) return readPlace(asked) ?? FIRST;
		const { hits } = await (orderFor(source, query, locale, pictures)?.(0, MAX_RESULTS) ?? source.search.find({ ...query, locale, offset: 0, limit: MAX_RESULTS, bare: true }));
		return { page: Math.floor(Math.max(0, hits.findIndex((h) => h.ref.id === id)) / RESULTS_PER_PAGE) + 1, release: null };
	};
	return (await readItems(source, conditions, locale, await leaf(), pictures)) ?? (await readItems(source, conditions, locale, FIRST, pictures))!;
}
const FIRST: Place = { page: 1, release: null };
