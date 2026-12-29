import type { Locale } from '../contracts/locales.ts';
import type { ItemCard, ItemLeaf, ItemOnShelf, ItemRow, ShelfWord } from '../contracts/shelves.ts';
import type { AssetIndex } from '../contracts/assets.ts';
import { ITEM_KINDS, type ItemKind, type Slot, type Target } from '../contracts/web.ts';
import { viewById } from '../contracts/views.ts';
import { groupDigits, quantityText, slotText } from '../display.ts';
import { briefTitle, isKnown, isUse, isWay, shownOf } from '../item-brief.ts';
import { holdersOf, itemFacts, pieceText, type Fact, type Piece } from '../item-facts.ts';
import { iconOf } from '../item-icon.ts';
import { viewsOf } from '../models/views.ts';
import { messagesFor } from '../messages.ts';
import { pageContext, type PageContext } from '../page-context.ts';
import { MAX_RESULTS, type Conditions, type Place, type ReadConditions } from '../search-address.ts';
import { dyeColours } from './assets/dye-colours.ts';
import { readModelFacts, readPictures, readSmallPictures } from './assets/shown.ts';
import type { AssetSource } from './assets/source.ts';
import { itemQuery } from './read-model/item-page.ts';
import { readPage, textsOf } from './read-model/read.ts';
import { readResults, type ResultQuery } from './read-model/search-results.ts';
import type { Found, NameHit } from './read-model/search.ts';
import type { PageSource } from './read-model/source.ts';
import { said, wordOfTarget } from './shelves.ts';

/** Enough to scroll through, and few enough for a slow line. */
const LEAF = 60;
/** In pixels, as wide as they are drawn on a screen with fine dots. */
const [TILE, CARD] = [160, 400];

type Known = { id: string; kind: ItemKind | null | undefined; classes: Parameters<typeof iconOf>[1] };
const onShelf = ({ id, kind, classes }: Known, pictures: Awaited<ReturnType<typeof readPictures>>, page: PageContext): ItemOnShelf => {
	const ref = { type: 'item' as const, id };
	const picture = pictures[id]?.path;
	return { id, name: said(page.wordOf(ref), page.m), page: page.pathOf(ref)!, kind: iconOf(kind, classes), ...(picture && { picture }) };
};

/**
 * All items, for a reader who has not said what they look for: first what has a picture, then the rest; both by the order of
 * ITEM_KINDS, and within a kind as the search has them. What has no kind is last of each. Asks only for the kinds that the leaf needs.
 */
const picturedFirst = (source: PageSource, query: Omit<ResultQuery, 'shop' | 'colour' | 'order'>, locale: Locale, pictures: AssetIndex['pictures']) => async (offset: number, limit: number): Promise<Found> => {
	const ask = async (kind?: ItemKind) => (await source.search.find({ ...query, ...(kind && { kind }), locale, offset: 0, limit: MAX_RESULTS, bare: true })).hits;
	const all = await ask();
	const [first, rest]: [NameHit[], NameHit[]] = [[], []];
	const seen = new Set<string>();
	const put = (hits: NameHit[]) => {
		for (const hit of hits) {
			if (seen.has(hit.ref.id)) continue;
			seen.add(hit.ref.id);
			(pictures[`item|${hit.ref.id}`]?.length ? first : rest).push(hit);
		}
	};
	for (const kind of ITEM_KINDS) if (first.length < offset + limit) put(await ask(kind));
	if (first.length < offset + limit) put(all);
	return { total: all.length, hits: [...first, ...rest].slice(offset, offset + limit) };
};
const isFree = ({ text, categories, method, kind, use, side, dyed, colour, shop, order }: Conditions) => !text && categories.length === 0 && !method && !kind && !use && !side && !dyed && !colour && !shop && !order;

/** The same search as on the page of the items. The order is the same too, but for all items. null: there is no such leaf. */
export async function readItemLeaf(source: PageSource, assets: AssetSource, conditions: ReadConditions, place: Place, locale: Locale): Promise<ItemLeaf | null> {
	const { known, query, conditions: applied } = await itemQuery(source, conditions, () => dyeColours(assets));
	const pictured = query !== null && isFree(applied);
	const found = await readResults(source, query, locale, place, LEAF, pictured ? picturedFirst(source, query, locale, (await assets.index()).pictures) : undefined);
	if (!found) return null;
	const { results, total, paging, release } = found;
	const page = pageContext(locale, messagesFor(locale).messages, await textsOf(source, results.map(({ ref }) => ({ ref })), [], locale));
	const pictures = await readPictures(assets, results.map((r) => r.ref.id), TILE);
	const kindsOf = Map.groupBy(known, (c) => c.label);
	const items = results.map(({ ref, kind, categories }) => onShelf({ id: ref.id, kind, classes: categories.flatMap((l) => ('label' in l ? (kindsOf.get(l.label) ?? []) : []).map((c) => c.kind)) }, pictures, page));
	return { items, from: (paging.page - 1) * LEAF + 1, total, ...paging, release, ...(pictured && { pictured }) };
}

const digits = (text: string, { locale }: PageContext) => groupDigits(text, locale).map((p) => p.grouped ?? p.text).join('');
type Small = Awaited<ReturnType<typeof readSmallPictures>>;
const thingWord = (target: Target, page: PageContext, small: Small): ShelfWord => {
	const picture = target.state === 'resolved' && target.ref.type === 'item' ? small[target.ref.id]?.path : undefined;
	return { ...wordOfTarget(target, page), ...(picture && { picture }) };
};
const slotWords = (slot: Slot, page: PageContext, small: Small): ShelfWord[] => [slot.kind === 'target' ? thingWord(slot.target, page, small) : { text: slotText(slot, page.m) }, { text: ` ${digits(quantityText(slot.quantity, page.m), page)}` }];
const between = (all: ShelfWord[][], sign: string) => all.flatMap((words, i) => (i > 0 ? [{ text: sign }, ...words] : words));

/** One piece in words. Things have the language of their name. */
function wordsOf(piece: Piece, { mark }: Fact, page: PageContext, small: Small): ShelfWord[] {
	const { m } = page;
	if (piece.kind === 'offer') {
		const { via, level, quantity, costs, gives } = piece.offer;
		return between(
			[
				...holdersOf(piece.offer).map(({ kind, target }): ShelfWord[] => [{ text: `${m.item.holder[kind]}: ` }, wordOfTarget(target, page)]),
				...(via.state === 'resolved' || !isKnown(piece.offer) ? [[via.state === 'resolved' ? wordOfTarget(via, page) : { text: m.gap[via.state] }]] : []),
				...(level === null ? [] : [[{ text: `${m.level} ${level}` }]]),
				...((quantity.state === 'given' ? quantity.value !== 1 : !mark) ? [[{ text: digits(quantityText(quantity, m), page) }]] : []),
				...(costs?.length ? [[...(gives ? [{ text: `${m.item.forRecipe}: ` }] : []), ...between(costs.map((c) => slotWords(c, page, small)), ' + ')]] : [])
			],
			m.search.between
		);
	}
	if (piece.kind === 'slot') return slotWords(piece.slot, page, small);
	if (piece.kind === 'thing' && piece.target.state === 'resolved')
		return [...(piece.preference ? [{ text: `${m.preference[piece.preference]}: ` }] : []), thingWord(piece.target, page, small), ...(piece.quantity ? [{ text: ` ${digits(quantityText(piece.quantity, m), page)}` }] : [])];
	return [{ text: digits(pieceText(piece, page), page) }];
}
const rowOf = (fact: Fact, page: PageContext, small: Small): ItemRow => ({
	title: briefTitle(fact.key, page.m),
	lines: shownOf(fact).filter((p) => p.kind !== 'open' || !fact.mark).map((p) => wordsOf(p, fact, page, small)),
	...(fact.mark && { mark: page.m.systems.mark[fact.mark.state] })
});

/** What the page of the item has at its top: how to get it and what it is for. null: no such item is shown. */
export async function readItemCard(source: PageSource, assets: AssetSource, id: string, locale: Locale): Promise<ItemCard | null> {
	const content = await readPage(source, viewById('I02V'), id, locale);
	if (content?.kind !== 'entity' || content.entity.type !== 'item') return null;
	const item = content.entity;
	const page = pageContext(locale, messagesFor(locale).messages, content.texts);
	const facts = itemFacts(item, page);
	const shown = [...facts.first, ...facts.second].filter((f) => f.short.length > 0);
	const small = await readSmallPictures(assets, content.texts.texts.flatMap(({ ref, field }) => (ref.type === 'item' && field === 'name' ? [ref.id] : [])));
	const model = await readModelFacts(assets, id);
	const { models: t } = page.m;
	const gaps = model?.differs.filter((d) => d !== 'surface_marks') ?? [];
	return {
		...onShelf({ id, kind: item.kind, classes: item.classification.map((c) => c.kind) }, await readPictures(assets, [id], CARD), page),
		rows: [...shown.filter(isWay), ...shown.filter(isUse)].map((f) => rowOf(f, page, small)),
		...(model && { model: { views: viewsOf(model, item.systems, page.m), note: [model.sample ? t.invented : t.note, ...(gaps.length > 0 ? [t.gaps(gaps.map((d) => t.differs[d]))] : [])].join(page.m.systems.space) } })
	};
}
