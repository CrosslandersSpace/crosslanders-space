import type { Locale } from '../../contracts/locales.ts';
import {
	ACQUISITION_METHODS,
	type AcquisitionMethod,
	type ItemKind,
	type LabelRef,
	type Target,
	type WebQuest
} from '../../contracts/web.ts';
import { MAX_RESULTS, type Place, type ReadConditions } from '../../search-address.ts';
import type { Surface } from '../../contracts/systems.ts';
import { entityKey } from './lists.ts';
import type { PageTexts, Paging } from './read.ts';
import type { NearName } from './near.ts';
import type { Found, NameHit, NameQuery } from './search.ts';
import type { PageSource, ResultFacts } from './source.ts';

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

/** `query` null: nothing is searched for. Returns null when there is no such page of results. */
export async function readResults(
	source: PageSource,
	query: Omit<NameQuery, 'locale' | 'offset' | 'limit'> | null,
	locale: Locale,
	place: Place,
	size = RESULTS_PER_PAGE,
	/** For another order than that of the search. */
	find = (offset: number, limit: number): Promise<Found> => source.search.find({ ...query!, locale, offset, limit })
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
