import type { AssetIndex } from '../../contracts/assets.ts';
import type { Locale } from '../../contracts/locales.ts';
import { ITEM_KINDS, type ItemKind } from '../../contracts/web.ts';
import { MAX_RESULTS } from '../../search-address.ts';
import type { Found, NameQuery } from './search.ts';
import type { PageSource } from './source.ts';
import { tilesFrom, type Tiles } from './tiles.ts';

type Sorts = Tiles['sorts'];
const placeOf = (kind: ItemKind | null | undefined) => (kind ? ITEM_KINDS.indexOf(kind) : ITEM_KINDS.length);
/** By kind, then by part; what has none is last of its kind. */
export function byPart(ids: string[], sorts: Sorts): string[] {
	const groups = [...Map.groupBy(ids, (id) => `${placeOf(sorts.get(id)?.kind)}|${sorts.get(id)?.part ?? ''}`)].map(([key, own]) => {
		const [kind, part] = key.split('|') as [string, string];
		return { kind: Number(kind), part: part === '' ? Infinity : Number(part), own };
	});
	const isLast = (part: number) => Number(part === Infinity);
	return groups.sort((a, b) => a.kind - b.kind || isLast(a.part) - isLast(b.part) || b.own.length - a.own.length || a.part - b.part).flatMap((g) => g.own);
}

/**
 * Items, for a reader who has not typed a name: first what has a picture, then the rest; both by the order of
 * ITEM_KINDS, and within a kind as the search has them. What has no kind is last of each. The store does not know
 * the pictures: it is asked for the order of all, and then for what tells two of the same name apart on this leaf.
 * `parted`: a list of one kind, of a set or of a dye. Then what is of one part stands together, the largest part first.
 */
export const picturedFirst = (source: PageSource, query: Omit<NameQuery, 'locale' | 'offset' | 'limit' | 'order'>, locale: Locale, pictures: AssetIndex['pictures'], parted = false) => async (offset: number, limit: number): Promise<Found> => {
	const all = await source.search.find({ ...query, locale, order: 'kind', offset: 0, limit: MAX_RESULTS, bare: true });
	const { yes = [], no = [] } = Object.groupBy(all.hits.map((hit) => hit.ref.id), (id) => (pictures[`item|${id}`]?.length ? 'yes' : 'no'));
	const ids = [...yes, ...no];
	const leaf = (parted ? byPart(ids, tilesFrom(await source.tiles()).sorts) : ids).slice(offset, offset + limit);
	const { hits } = await source.search.find({ ...query, locale, only: leaf, offset: 0, limit: leaf.length });
	const place = new Map(leaf.map((id, i) => [id, i]));
	return { total: all.total, hits: hits.sort((a, b) => place.get(a.ref.id)! - place.get(b.ref.id)!) };
};
