import type { AssetIndex } from '../../contracts/assets.ts';
import type { Locale } from '../../contracts/locales.ts';
import { ITEM_KINDS, type ItemKind } from '../../contracts/web.ts';
import { MAX_RESULTS } from '../../search-address.ts';
import type { DyeColours } from '../assets/dye-colours.ts';
import type { Found, NameQuery } from './search.ts';
import type { PageSource } from './source.ts';
import { tilesFrom, type Tiles } from './tiles.ts';

type Sorts = Tiles['sorts'];
const placeOf = (kind: ItemKind | null | undefined) => (kind ? ITEM_KINDS.indexOf(kind) : ITEM_KINDS.length);
/** By kind, then by part; what has none is last of its kind, and after it a part in which nothing can be seen (`seen`). */
export function byPart(ids: string[], sorts: Sorts, seen: (id: string) => boolean = () => true): string[] {
	const groups = [...Map.groupBy(ids, (id) => `${placeOf(sorts.get(id)?.kind)}|${sorts.get(id)?.part ?? ''}`)].map(([key, own]) => {
		const [kind, part] = key.split('|') as [string, string];
		return { kind: Number(kind), part: part === '' ? Infinity : Number(part), blank: Number(!own.some(seen)), own };
	});
	const isLast = (part: number) => Number(part === Infinity);
	return groups.sort((a, b) => a.kind - b.kind || a.blank - b.blank || isLast(a.part) - isLast(b.part) || b.own.length - a.own.length || a.part - b.part).flatMap((g) => g.own);
}

/**
 * Items, for a reader who has not typed a name: first what has a picture (or, of a dye, its colour), then the rest; both by the order of
 * ITEM_KINDS, and within a kind as the search has them. What has no kind is last of each. The store does not know
 * the pictures: it is asked for the order of all, and then for what tells two of the same name apart on this leaf.
 * `parted`: a list of one kind, of a set or of a dye. Then what is of one part stands together, the largest part first.
 * The order of all is asked for once, however many leaves are read. `ids`: that order alone.
 */
export const picturedFirst = (source: PageSource, { colours, ...query }: Omit<NameQuery, 'locale' | 'offset' | 'limit' | 'order'> & { colours?: DyeColours }, locale: Locale, pictures: AssetIndex['pictures'], parted = false) => {
	const seen = (id: string) => (pictures[`item|${id}`]?.length ?? 0) > 0 || colours?.has(id) === true;
	const order = async () => {
		const { total, hits } = await source.search.find({ ...query, locale, order: 'kind', offset: 0, limit: MAX_RESULTS, bare: true });
		const { yes = [], no = [] } = Object.groupBy(hits.map((hit) => hit.ref.id), (id) => (seen(id) ? 'yes' : 'no'));
		const ids = [...yes, ...no];
		return { total, ids: parted ? byPart(ids, tilesFrom(await source.tiles()).sorts, seen) : ids };
	};
	let made: ReturnType<typeof order> | undefined;
	const all = () => (made ??= order());
	const leafOf = async (offset: number, limit: number): Promise<Found> => {
		const { total, ids } = await all();
		const leaf = ids.slice(offset, offset + limit);
		const { hits } = await source.search.find({ ...query, locale, only: leaf, offset: 0, limit: leaf.length });
		const place = new Map(leaf.map((id, i) => [id, i]));
		return { total, hits: hits.sort((a, b) => place.get(a.ref.id)! - place.get(b.ref.id)!) };
	};
	return Object.assign(leafOf, { ids: async () => (await all()).ids });
};
