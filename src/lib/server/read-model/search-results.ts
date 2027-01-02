import type { Locale } from '../../contracts/locales.ts';
import {
	ACQUISITION_METHODS,
	type AcquisitionMethod,
	type ItemKind,
	type LabelRef,
	type Target,
	type WebQuest
} from '../../contracts/web.ts';
import { MAX_RESULTS, type Conditions, type Place, type ReadConditions } from '../../search-address.ts';
import type { Surface } from '../../contracts/systems.ts';
import { byColour, familyOf } from '../../colours.ts';
import type { DyeColours } from '../assets/dye-colours.ts';
import { entityKey } from './lists.ts';
import type { PageTexts, Paging } from './read.ts';
import type { NearName } from './near.ts';
import type { Found, NameHit, NameQuery } from './search.ts';
import type { PageSource, ResultFacts } from './source.ts';
import { tilesFrom } from './tiles.ts';

/** One line of a result, with what tells it apart from others of the same name. */
export type SearchResult = NameHit & {
	/** Of an item, if the release says it. */
	kind: ItemKind | null;
	categories: LabelRef[];
	/** Of an item that shares its name. */
	methods: AcquisitionMethod[] | null;
	quest: {
		/** The name of this field tells which words the page needs. */
		questKind: WebQuest['questKind'];
		/** Of a quest that shares its name. */
		giver: Target | null;
	} | null;
};
/** What every page of results has. */
export type ResultPage = Pick<ReadConditions, 'tooLong' | 'ignored'> & {
	total: number;
	results: SearchResult[];
	/** If nothing was found: names that are written nearly like the text. Only the side holds for them too, not the other conditions. */
	near: NearName[];
	paging: Paging;
	release: string;
	/** A later page of another release was asked for. This is the first one of the present release. */
	restarted: boolean;
	texts: PageTexts;
};
export const RESULTS_PER_PAGE = 50;

function resultOf(hit: NameHit, facts: ResultFacts | undefined): SearchResult {
	if (!facts) throw new Error('found something that is not in the release');
	const { kind, categories, methods, quest } = facts;
	return {
		...hit,
		kind,
		categories,
		methods: hit.twin && hit.ref.type === 'item' ? ACQUISITION_METHODS.filter((m) => methods.includes(m)) : null,
		quest: quest && { questKind: quest.questKind, giver: hit.twin ? quest.giver : null }
	};
}

/** Of the things with a suggested name those on this side: the search for the name keeps it. */
const onSide = (source: PageSource, side: Surface, locale: Locale) => async () => {
	const { hits } = await source.search.find({ text: '', types: ['item'], categories: [], method: null, side, locale, offset: 0, limit: MAX_RESULTS, bare: true });
	return new Set(hits.map((h) => h.ref.id));
};

/** With the conditions and orders that only the tiles know. */
export type ResultQuery = Omit<NameQuery, 'locale' | 'offset' | 'limit' | 'order'> & Pick<Conditions, 'shop' | 'colour' | 'order'> & { colours?: DyeColours };
async function findArranged(source: PageSource, { shop, colour, order, colours = new Map(), ...query }: ResultQuery, locale: Locale, offset: number, limit: number): Promise<Found> {
	const byName = order === 'name' && { order };
	if (!shop && !colour && (!order || byName)) return source.search.find({ ...query, ...byName, locale, offset, limit });
	const tiles = tilesFrom(await source.tiles());
	const among = query.only && new Set(query.only);
	const inShop = (id: string) => (!shop || (tiles.of.get(id)?.shops.includes(shop) ?? false)) && (!among || among.has(id));
	const only = colour ? [...colours].flatMap(([id, shade]) => (familyOf(shade) === colour && inShop(id) ? id : [])) : shop && [...tiles.of.keys()].filter(inShop);
	const asked = { ...query, ...(only && { only }), locale };
	const shades = (a: string, b: string) => {
		const [one, other] = [colours.get(a), colours.get(b)];
		return one && other ? byColour(one, other) || Number(a) - Number(b) : Number(!one) - Number(!other) || Number(a) - Number(b);
	};
	if (!order || byName) return source.search.find({ ...asked, ...byName, offset, limit });
	const all = await source.search.find({ ...asked, offset: 0, limit: MAX_RESULTS, bare: true });
	const ids = all.hits.map((h) => h.ref.id).sort(order === 'rarity' ? tiles.byRarity : order === 'colour' ? shades : (a, b) => tiles.byPrice(a, b, order === 'price-down'));
	const page = ids.slice(offset, offset + limit);
	const { hits } = await source.search.find({ ...asked, only: page, offset: 0, limit: page.length });
	const place = new Map(page.map((id, i) => [id, i]));
	return { total: all.total, hits: hits.sort((a, b) => place.get(a.ref.id)! - place.get(b.ref.id)!) };
}

/** `query` null: nothing is searched for. Returns null when there is no such page of results. */
export async function readResults(
	source: PageSource,
	query: ResultQuery | null,
	locale: Locale,
	place: Place,
	size = RESULTS_PER_PAGE,
	/** For another order than that of the search. */
	find = (offset: number, limit: number): Promise<Found> => findArranged(source, query!, locale, offset, limit)
): Promise<Pick<ResultPage, 'total' | 'results' | 'near' | 'paging' | 'release' | 'restarted'> | null> {
	const { release } = source.search;
	// In another release everything can be on another page: going on would repeat or skip results.
	const restarted = query !== null && place.page > 1 && place.release !== null && place.release !== release;
	const page = restarted ? 1 : place.page;
	const { total, hits }: Found = query
		? await find((page - 1) * size, size)
		: { total: 0, hits: [] };
	const pages = Math.max(1, Math.ceil(total / size));
	if (page > pages) return null;
	const near = query && query.text !== '' && total === 0 ? await source.search.near({ text: query.text, types: query.types, locale, ...(query.side && { fits: onSide(source, query.side, locale) }) }) : [];
	const facts = new Map((await source.resultFacts(hits.map((h) => h.ref))).map((f) => [entityKey(f.ref), f]));
	return {
		release,
		restarted,
		total,
		near,
		results: hits.map((hit) => resultOf(hit, facts.get(entityKey(hit.ref)))),
		paging: { page, pages }
	};
}
