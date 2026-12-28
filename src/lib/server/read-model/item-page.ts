import type { Locale } from '../../contracts/locales.ts';
import type { Surface } from '../../contracts/systems.ts';
import type { LabelRef } from '../../contracts/web.ts';
import type { ItemKind } from '../../contracts/web.ts';
import { readBack } from '../../back.ts';
import { viewById } from '../../contracts/views.ts';
import { notStatedKind, readConditions, readPlace, type Conditions, type Place, type ReadConditions } from '../../search-address.ts';
import { textsOf } from './read.ts';
import { readResults, type ResultPage } from './search-results.ts';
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

/** null: there is no such page of results. */
export async function readItems(
	source: PageSource,
	{ tooLong, ignored, ...read }: ReadConditions,
	locale: Locale,
	place: Place
): Promise<SearchContent | null> {
	const { known, kinds, sides, dyes, conditions, query } = await itemQuery(source, { ...read, tooLong });
	const found = await readResults(source, query, locale, place);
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

/** The list beside an item: the leaf that its address names (`from`), and otherwise the first one of its kind. */
export async function readBeside(source: PageSource, kind: ItemKind | null | undefined, params: URLSearchParams, locale: Locale): Promise<SearchContent> {
	const from = readBack(params);
	const asked = new URLSearchParams(from?.path === viewById('I01V').path ? from.query : kind ? { kind } : {});
	const first = { page: 1, release: null };
	return (await readItems(source, readConditions(asked), locale, readPlace(asked) ?? first)) ?? (await readItems(source, readConditions(asked), locale, first))!;
}
