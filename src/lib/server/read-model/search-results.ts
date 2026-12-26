import type { Locale } from '../../contracts/locales.ts';
import {
	ACQUISITION_METHODS,
	type AcquisitionMethod,
	type LabelRef,
	type Target,
	type WebQuest
} from '../../contracts/web.ts';
import type { Place, ReadConditions } from '../../search-address.ts';
import { entityOf, published, type PageTexts, type Paging } from './read.ts';
import { sample } from './sample.ts';
import { createNameSearch, type Found, type NameHit, type NameQuery, type NameSearch } from './search.ts';

/** One line of a result, with what tells it apart from others of the same name. */
export type SearchResult = NameHit & {
	/** Of an item. */
	categories: LabelRef[];
	/** Of an item that shares its name. */
	methods: AcquisitionMethod[] | null;
	quest: {
		kind: WebQuest['questKind'];
		/** Of a quest that shares its name. */
		giver: Target | null;
	} | null;
};
/** What every page of results has. */
export type ResultPage = Pick<ReadConditions, 'tooLong' | 'ignored'> & {
	total: number;
	results: SearchResult[];
	paging: Paging;
	release: string;
	/** A later page of another release was asked for. This is the first one of the present release. */
	restarted: boolean;
	texts: PageTexts;
};
const RESULTS_PER_PAGE = 50;

let current: NameSearch | undefined;
/** Made with the first search and kept: the release does not change while the server runs. */
export const nameSearch = () =>
	(current ??= createNameSearch({ entities: published.entities, texts: sample.texts, labels: sample.labels }));

function resultOf(hit: NameHit): SearchResult {
	const entity = entityOf(hit.ref);
	if (!entity) throw new Error('the search and the pages are from different releases');
	const result: SearchResult = { ...hit, categories: [], methods: null, quest: null };
	if (entity.type === 'item') {
		const methods = new Set(entity.acquisition.map((a) => a.method));
		result.categories = entity.classification.map((c) => c.label).filter((l) => l.state === 'resolved');
		if (hit.twin) result.methods = ACQUISITION_METHODS.filter((m) => methods.has(m));
	} else if (entity.type === 'quest')
		result.quest = { kind: entity.questKind, giver: hit.twin ? entity.giver : null };
	return result;
}

/** `query` null: nothing is searched for. Returns null when there is no such page of results. */
export async function readResults(
	query: Omit<NameQuery, 'locale' | 'offset' | 'limit'> | null,
	locale: Locale,
	place: Place,
	search: NameSearch
): Promise<Pick<ResultPage, 'total' | 'results' | 'paging' | 'release' | 'restarted'> | null> {
	let { page } = place;
	const find = async (): Promise<Found> =>
		query
			? search.find({ ...query, locale, offset: (page - 1) * RESULTS_PER_PAGE, limit: RESULTS_PER_PAGE })
			: { release: place.release ?? '', total: 0, hits: [] };
	let found = await find();
	// In another release everything can be on another page: going on would repeat or skip results.
	const restarted = page > 1 && place.release !== null && place.release !== found.release;
	if (restarted) {
		page = 1;
		found = await find();
	}
	const { release, total, hits } = found;
	const pages = Math.max(1, Math.ceil(total / RESULTS_PER_PAGE));
	return page > pages
		? null
		: {
				release,
				restarted,
				total,
				results: hits.map(resultOf),
				paging: { page, pages }
			};
}
