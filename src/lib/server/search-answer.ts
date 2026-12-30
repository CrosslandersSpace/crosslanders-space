import type { Locale } from '../contracts/locales.ts';
import { searchKey } from '../contracts/search-key.ts';
import { viewById } from '../contracts/views.ts';
import { isStandIn } from '../item-facts.ts';
import type { AssetSource } from './assets/source.ts';
import { readSmallPictures } from './assets/shown.ts';
import { readPage } from './read-model/read.ts';
import type { SearchResult } from './read-model/search-results.ts';
import type { SiteSearchContent } from './read-model/site-search.ts';
import type { PageSource } from './read-model/source.ts';
import { facesOf, readCard } from './small-card.ts';

/**
 * What the typed word means: the first result, if its name is that word and no other thing of its kind has the name.
 * Of people with one name it is the one with a portrait, if only one has any; the others are said of it in one fold.
 * It is then said at once, above the others. null: the results are only a choice, or there is nothing to say of it yet.
 */
export async function readAnswer(source: PageSource, assets: AssetSource, { results, paging, conditions, texts }: SiteSearchContent, locale: Locale) {
	const wanted = searchKey(conditions.text);
	const nameOf = ({ ref }: SearchResult) => texts.texts.find((t) => t.field === 'name' && t.ref.type === ref.type && t.ref.id === ref.id)?.text;
	const isMeant = (r: SearchResult) =>
		[r.match?.text, nameOf(r)].some((name) => name !== undefined && searchKey(name) === wanted);
	const [first] = results;
	if (!first || paging.page > 1 || !isMeant(first)) return null;
	const { type } = first.ref;
	let { id } = first.ref;
	if (first.twin) {
		if (type !== 'character') return null;
		const seen = Object.keys(await facesOf(assets, results.filter((r) => r.ref.type === type && isMeant(r)).map((r) => r.ref.id)));
		if (seen.length !== 1) return null;
		id = seen[0]!;
	}
	if (type === 'item') {
		const card = await readCard(source, assets, id, locale);
		if (!card || (!card.picture && !card.item.acquisition.some((group) => group.rows.some((a) => !isStandIn(a, card.item.kind))))) return null;
		return { of: 'item' as const, id, card };
	}
	if (type !== 'character') return null;
	const content = await readPage(source, viewById('G05'), id, locale);
	if (content?.kind !== 'entity' || content.entity.type !== 'character') return null;
	const loved = (content.entity.gifts ?? []).flatMap((g) => (g.preference === 'favorite' ? g.direct : [])).flatMap((t) => (t.state === 'resolved' ? [t.ref] : []));
	const gifts = [...new Map(loved.map((ref) => [ref.id, ref])).values()];
	const face = (await facesOf(assets, [id]))[id] ?? null;
	if (!face && gifts.length === 0) return null;
	// Nothing tells them from the one with the face, so they do not stand among the results as if they were somebody else.
	const own = results.find((r) => r.ref.type === type && r.ref.id === id)!;
	const others = results.filter((r) => r !== own && r.ref.type === type && nameOf(r) === nameOf(own)).map((r) => r.ref);
	return { of: 'character' as const, id, others, texts: content.texts, face, gifts, small: await readSmallPictures(assets, gifts.map((g) => g.id)) };
}
export type Answer = NonNullable<Awaited<ReturnType<typeof readAnswer>>>;
