import type { Locale } from '../../contracts/locales.ts';
import { ACQUISITION_METHODS, type AcquisitionMethod, type EntityRef, type LabelRef } from '../../contracts/web.ts';
import type { Conditions, ReadConditions } from '../../search-address.ts';
import { entityOf, published, textsFor, type PageTexts, type Paging } from './read.ts';
import { sample } from './sample.ts';
import { createItemSearch, type Category, type ItemHit, type ItemSearch } from './search.ts';

export type CategoryChoice = { key: string; kind: Category['kind']; name: LabelRef };
export type ItemResult = {
	ref: EntityRef;
	match: ItemHit['match'];
	categories: LabelRef[];
	/** Only for an item that shares its name with another one: more to tell them apart. */
	methods: AcquisitionMethod[] | null;
};
export type SearchContent = {
	kind: 'search';
	/** What was applied. Nothing is searched for if the text is too long. */
	conditions: Conditions;
	tooLong: boolean;
	ignored: boolean;
	categories: CategoryChoice[];
	total: number;
	/** Items without a name; only counted while no condition is set. */
	unnamed: number;
	results: ItemResult[];
	paging: Paging;
	texts: PageTexts;
};
const RESULTS_PER_PAGE = 50;

let current: ItemSearch | undefined;
/** Made with the first search and kept: the release does not change while the server runs. */
const itemSearch = () =>
	(current ??= createItemSearch({ entities: published.entities, texts: sample.texts, labels: sample.labels }));

/** null: there is no such page of results. */
export async function readItems(
	{ tooLong, ignored, ...read }: ReadConditions,
	locale: Locale,
	page: number,
	search: ItemSearch = itemSearch()
): Promise<SearchContent | null> {
	const known = await search.categories();
	const categories = known.map(({ key, kind, label }): CategoryChoice => ({
		key,
		kind,
		name: { state: 'resolved', label }
	}));
	const conditions = {
		...read,
		categories: read.categories.filter((c) => known.some(({ key }) => key === c))
	};
	const { total, hits } = tooLong
		? { total: 0, hits: [] }
		: await search.find({
				...conditions,
				locale,
				offset: (page - 1) * RESULTS_PER_PAGE,
				limit: RESULTS_PER_PAGE
			});
	const pages = Math.max(1, Math.ceil(total / RESULTS_PER_PAGE));
	if (page > pages) return null;
	const results = hits.map(({ id, match, twin }): ItemResult => {
		const ref: EntityRef = { type: 'item', id };
		const item = entityOf(ref);
		if (item?.type !== 'item') throw new Error('the search and the pages are from different releases');
		const methods = new Set(item.acquisition.map((a) => a.method));
		return {
			ref,
			match,
			categories: item.classification.map((c) => c.label).filter((l) => l.state === 'resolved'),
			methods: twin ? ACQUISITION_METHODS.filter((m) => methods.has(m)) : null
		};
	});
	const free = !tooLong && !conditions.text.trim() && conditions.categories.length === 0 && !conditions.method;
	return {
		kind: 'search',
		conditions,
		tooLong,
		ignored: ignored || conditions.categories.length < read.categories.length,
		categories,
		total,
		unnamed: free ? published.entities.filter((e) => e.type === 'item').length - total : 0,
		results,
		paging: { page, pages },
		texts: textsFor([results, categories], [], locale)
	};
}
