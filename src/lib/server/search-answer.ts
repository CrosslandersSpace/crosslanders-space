import type { Locale } from '../contracts/locales.ts';
import { searchKey } from '../contracts/search-key.ts';
import { viewById } from '../contracts/views.ts';
import { ITEM_KINDS } from '../contracts/web.ts';
import { isStandIn } from '../item-facts.ts';
import { SHOP_WORDS } from '../where-words.ts';
import type { AssetSource } from './assets/source.ts';
import { readSmallPictures } from './assets/shown.ts';
import { readPage, textsOf } from './read-model/read.ts';
import type { SearchResult } from './read-model/search-results.ts';
import type { SiteSearchContent } from './read-model/site-search.ts';
import type { PageSource } from './read-model/source.ts';
import { facesOf, readCard } from './small-card.ts';

/**
 * What the typed word means: the first result, if its name is that word and no other thing of its kind has the name.
 * Of people with one name it is the one with a portrait, if only one has any; the others are said of it in one fold.
 * It is then said at once, above the others. null: the results are only a choice, or there is nothing to say of it yet.
 */
export const readAnswer = async (source: PageSource, assets: AssetSource, content: SiteSearchContent, locale: Locale) =>
	(await readNamed(source, assets, content, locale)) ?? (await readShopsOf(source, assets, content, locale));
export type Answer = NonNullable<Awaited<ReturnType<typeof readAnswer>>>;

async function readNamed(source: PageSource, assets: AssetSource, { results, paging, conditions, asked, texts }: SiteSearchContent, locale: Locale) {
	const wanted = searchKey(asked ?? conditions.text);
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
		if (!card || (!card.picture && !card.item.stands?.length && !card.item.acquisition.some((group) => group.rows.some((a) => !isStandIn(a, card.item.kind))))) return null;
		return { of: 'item' as const, id, card };
	}
	if (type !== 'character') return null;
	const content = await readPage(source, viewById('G05'), id, locale);
	if (content?.kind !== 'entity' || content.entity.type !== 'character') return null;
	const loved = (content.entity.gifts ?? []).flatMap((g) => (g.preference === 'favorite' ? g.direct : [])).flatMap((t) => (t.state === 'resolved' ? [t.ref] : []));
	const gifts = [...new Map(loved.map((ref) => [ref.id, ref])).values()];
	const face = (await facesOf(assets, [id]))[id] ?? null;
	const { stands } = content.entity;
	if (!face && gifts.length === 0 && !stands?.length) return null;
	// Nothing tells them from the one with the face, so they do not stand among the results as if they were somebody else.
	const own = results.find((r) => r.ref.type === type && r.ref.id === id)!;
	const others = results.filter((r) => r !== own && r.ref.type === type && nameOf(r) === nameOf(own)).map((r) => r.ref);
	return { of: 'character' as const, id, others, texts: content.texts, face, stands, gifts, small: await readSmallPictures(assets, gifts.map((g) => g.id)) };
}

/** Who mostly sells what the typed shop is called by, and stands somewhere. A shop of which no place is known answers nothing. */
async function readShopsOf(source: PageSource, assets: AssetSource, { paging, conditions, asked }: SiteSearchContent, locale: Locale) {
	const wanted = searchKey(asked ?? conditions.text);
	if (wanted === '' || conditions.type !== null || paging.page > 1) return null;
	const isCalled = (words: Partial<Record<Locale, string>>) => [locale, ...(locale === 'es-ES' ? (['es'] as const) : []), 'en' as const].some((l) => words[l]?.split(', ').some((w) => searchKey(w) === wanted));
	const kind = ITEM_KINDS.find((k) => SHOP_WORDS[k] && isCalled(SHOP_WORDS[k]));
	if (!kind) return null;
	const sold = new Map<string, { of: number; all: number }>();
	for (const item of (await source.tiles()).items)
		for (const { via } of item.buy) {
			if (via.state !== 'resolved' || via.ref.type !== 'character') continue;
			const { of, all } = sold.get(via.ref.id) ?? { of: 0, all: 0 };
			sold.set(via.ref.id, { of: of + Number(item.kind === kind), all: all + 1 });
		}
	const sellers = await source.entities([...sold].filter(([, { of, all }]) => of * 2 > all).map(([id]) => ({ type: 'character', id })));
	const placed = sellers.flatMap((e) => (e.type === 'character' && e.stands?.length ? [{ ref: { type: e.type, id: e.id }, stands: e.stands }] : []));
	if (placed.length === 0) return null;
	const faces = await facesOf(assets, placed.map(({ ref }) => ref.id));
	return { of: 'shops' as const, kind, people: placed.map((p) => ({ ...p, face: faces[p.ref.id] ?? null })), texts: await textsOf(source, [placed], [], locale) };
}
