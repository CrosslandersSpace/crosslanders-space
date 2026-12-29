import type { AssetIndex } from '../../contracts/assets.ts';
import type { Locale } from '../../contracts/locales.ts';
import { MAX_RESULTS } from '../../search-address.ts';
import type { Found, NameQuery } from './search.ts';
import type { PageSource } from './source.ts';

/**
 * Items, for a reader who has not typed a name: first what has a picture, then the rest; both by the order of
 * ITEM_KINDS, and within a kind as the search has them. What has no kind is last of each. The store does not know
 * the pictures: it is asked for the order of all, and then for what tells two of the same name apart on this leaf.
 */
export const picturedFirst = (source: PageSource, query: Omit<NameQuery, 'locale' | 'offset' | 'limit' | 'order' | 'only'>, locale: Locale, pictures: AssetIndex['pictures']) => async (offset: number, limit: number): Promise<Found> => {
	const all = await source.search.find({ ...query, locale, order: 'kind', offset: 0, limit: MAX_RESULTS, bare: true });
	const { yes = [], no = [] } = Object.groupBy(all.hits, ({ ref }) => (pictures[`item|${ref.id}`]?.length ? 'yes' : 'no'));
	const leaf = [...yes, ...no].slice(offset, offset + limit).map((hit) => hit.ref.id);
	const { hits } = await source.search.find({ ...query, locale, only: leaf, offset: 0, limit: leaf.length });
	const place = new Map(leaf.map((id, i) => [id, i]));
	return { total: all.total, hits: hits.sort((a, b) => place.get(a.ref.id)! - place.get(b.ref.id)!) };
};
