import type { AssetIndex } from '../../contracts/assets.ts';
import type { Locale } from '../../contracts/locales.ts';
import { ITEM_KINDS, type ItemKind } from '../../contracts/web.ts';
import { MAX_RESULTS } from '../../search-address.ts';
import type { Found, NameHit, NameQuery } from './search.ts';
import type { PageSource } from './source.ts';

/**
 * Items, for a reader who has not typed a name: first what has a picture, then the rest; both by the order of
 * ITEM_KINDS, and within a kind as the search has them. What has no kind is last of each. Asks only for the kinds that the leaf needs.
 */
export const picturedFirst = (source: PageSource, query: Omit<NameQuery, 'locale' | 'offset' | 'limit' | 'order' | 'only'>, locale: Locale, pictures: AssetIndex['pictures']) => async (offset: number, limit: number): Promise<Found> => {
	const ask = async (kind?: ItemKind) => (await source.search.find({ ...query, ...(kind && { kind }), locale, offset: 0, limit: MAX_RESULTS, bare: kind !== undefined })).hits;
	/** With what tells two of the same name apart. The others only say the order. */
	const all = await ask();
	const full = new Map(all.map((hit) => [hit.ref.id, hit]));
	const [first, rest]: [NameHit[], NameHit[]] = [[], []];
	const seen = new Set<string>();
	const put = (hits: NameHit[]) => {
		for (const hit of hits) {
			if (seen.has(hit.ref.id)) continue;
			seen.add(hit.ref.id);
			(pictures[`item|${hit.ref.id}`]?.length ? first : rest).push(full.get(hit.ref.id) ?? hit);
		}
	};
	if (!query.kind) for (const kind of ITEM_KINDS) if (first.length < offset + limit) put(await ask(kind));
	if (first.length < offset + limit) put(all);
	return { total: all.length, hits: [...first, ...rest].slice(offset, offset + limit) };
};
