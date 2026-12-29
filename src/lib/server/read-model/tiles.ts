import { RARITIES } from '../../contracts/assets.ts';
import { languagesFor } from '../../contracts/locales.ts';
import type { Dye } from '../../contracts/details.ts';
import type { Acquisition, EntityRef, ItemKind, LabelRef, Quantity, Slot, Target, WebEntity, WebProjection } from '../../contracts/web.ts';
import { isStandIn } from '../../item-facts.ts';
import { meets } from '../../models/dyes.ts';
import type { ShopKey } from '../../search-address.ts';
import { takesDye } from './search.ts';

type DyeSetting = NonNullable<Dye['dyeing']['value']>;
/** The classes that tiles and their neighbours are told by. */
export const TILE_CLASSES = ['rarity', 'series', 'clothing_part', 'decor_category', 'resource_family'] as const;
/** Of these a thing has one: they stand as headings in a list. */
const PARTS: readonly string[] = ['clothing_part', 'decor_category', 'resource_family'];
/** What the store gives of an item for its tile. `buy`: its offers, in the order of the export. `dyeing`: the settings for dyes that have a value. */
export type TileRow = { id: string; kind: ItemKind | null; dyed: boolean; dyeing: DyeSetting[]; classes: { kind: (typeof TILE_CLASSES)[number]; label: LabelRef }[]; buy: Pick<Acquisition, 'via' | 'quantity' | 'costs' | 'gives'>[] };
/** `grades`: the English names of the labels of rarity. `merchants`: who sells, with the name that an English reader sees. */
export type TileRows = { items: TileRow[]; grades: { label: number; text: string }[]; merchants: { ref: EntityRef; name: string | null }[] };

type Cost = { target: Extract<Target, { state: 'resolved' }>; amount: number };
/**
 * What one offer asks for. `costs` empty: only for something that one chooses, or that meets a condition, so no amount can stand
 * on a tile. `others`: other offers ask for something else.
 */
export type TilePrice = { costs: Cost[]; quantity: Quantity; others: boolean };
export type Tile = {
	/** Of the thing itself, never of its recipe. null: no offer is known. */
	price: TilePrice | null;
	/** Of the recipe that makes it. */
	recipe: TilePrice | null;
	/** `step`: from 0, in the order of the names that the game has for them; null: it has another name. More than one: the release says several. */
	rarity: { label: LabelRef; step: number | null }[];
	series: LabelRef[];
	/** false: not stated. */
	dyed: boolean;
	shops: ShopKey[];
};
/** One name in the list of shops. Merchants that are called the same are one, by the lowest number of them. */
export type ShopChoice = { key: ShopKey; merchant: Target; total: number };
export type Tiles = {
	of: Map<string, Tile>;
	/** What it is, and what part of an outfit, of a room or of the harvest, as the number of the label. */
	sorts: Map<string, { kind: ItemKind | null; part: number | null }>;
	/** The things that take this dye by some setting of theirs, in the order of the export. Several conditions: any one is enough, as `dyesFor` has it. */
	takers(dye: string): string[];
	shops: ShopChoice[];
	/** Things by their price: coins first by their number, then each other currency for itself, then what has no price that could be compared. */
	byPrice(a: string, b: string, down: boolean): number;
	/** The rarest first; without one grade last. */
	byRarity(a: string, b: string): number;
};

const keyOf = ({ type, id }: EntityRef) => `${type}.${id}` as ShopKey;
/** null: something is asked for that one chooses, or that meets a condition. */
export const costsOf = (costs: Slot[] | null): Cost[] | null => {
	const plain = (costs ?? []).flatMap((c) => (c.kind === 'target' && c.target.state === 'resolved' && c.quantity.state === 'given' ? [{ target: c.target, amount: c.quantity.value }] : []));
	return costs !== null && costs.length > 0 && plain.length === costs.length ? plain : null;
};
const byNumber = (a: string, b: string) => Number(a) - Number(b);

const isTileClass = (kind: string): kind is (typeof TILE_CLASSES)[number] => (TILE_CLASSES as readonly string[]).includes(kind);
export function tileRowsIn(entities: WebEntity[], { labels, texts }: Pick<WebProjection, 'labels' | 'texts'>): TileRows {
	const items = entities.flatMap((e): TileRow[] =>
		e.type !== 'item'
			? []
			: [
					{
						id: e.id,
						kind: e.kind ?? null,
						dyed: takesDye(e),
						dyeing: (e.systems?.dye ?? []).flatMap((d) => d.dyeing.value ?? []),
						classes: e.classification.flatMap(({ kind, label }) => (isTileClass(kind) ? { kind, label } : [])),
						buy: e.acquisition.filter((a) => a.method === 'buy' && !isStandIn(a, e.kind)).map(({ via, quantity, costs, gives }) => ({ via, quantity, costs, ...(gives && { gives }) }))
					}
				]
	);
	const grades = new Set(items.flatMap((i) => i.classes.flatMap(({ kind, label }) => (kind === 'rarity' && 'label' in label ? label.label : []))));
	const sellers = new Map(items.flatMap((i) => i.buy.flatMap(({ via }) => (via.state === 'resolved' ? [[keyOf(via.ref), via.ref] as const] : []))));
	const names = Map.groupBy(texts.filter((t) => t.field === 'name' && t.part === null && sellers.has(keyOf(t.ref))), (t) => keyOf(t.ref));
	return {
		items,
		grades: labels.flatMap(({ label, locale, text }) => (locale === 'en' && grades.has(label) ? { label, text } : [])),
		merchants: [...sellers].map(([key, ref]) => ({ ref, name: languagesFor('en').flatMap((l) => names.get(key)?.find((n) => n.locale === l)?.text ?? [])[0] ?? null }))
	};
}

export function tilesOf({ items, grades, merchants }: TileRows): Tiles {
	const offers = new Map(items.map(({ id, buy }) => [id, buy.map((offer) => ({ ...offer, plain: costsOf(offer.costs) }))]));
	// The coins of the game are not named in the release: they are what most things are sold for.
	const uses = new Map<string, number>();
	for (const all of offers.values()) for (const id of new Set(all.flatMap((o) => o.plain?.map((c) => c.target.ref.id) ?? []))) uses.set(id, (uses.get(id) ?? 0) + 1);
	const rank = new Map([...uses].sort(([a, n], [b, m]) => m - n || byNumber(a, b)).map(([id], i) => [id, i]));
	const rankOf = (c: Cost) => rank.get(c.target.ref.id)!;
	const compare = (a: Cost[], b: Cost[], down = false): number => {
		const [left, right] = [a, b].map((costs) => [...costs].sort((x, y) => rankOf(x) - rankOf(y))) as [Cost[], Cost[]];
		for (const [i, c] of left.entries()) {
			const other = right[i];
			if (!other) return 1;
			const currency = rankOf(c) - rankOf(other);
			if (currency !== 0) return currency;
			if (c.amount !== other.amount) return down ? other.amount - c.amount : c.amount - other.amount;
		}
		return left.length - right.length;
	};
	type Offer = NonNullable<ReturnType<typeof offers.get>>[number];
	const priceOf = (all: Offer[]): TilePrice | null => {
		if (all.length === 0) return null;
		// What a known shop asks. The price for any shop is another one, and no known shop asks it.
		const named = all.filter((o) => o.via.state === 'resolved' && o.plain);
		const best = (named.length > 0 ? named : all).filter((o) => o.plain).sort((a, b) => compare(a.plain!, b.plain!))[0];
		const asked = new Set(all.map((o) => JSON.stringify([o.costs, o.quantity])));
		return { costs: best?.plain ?? [], quantity: (best ?? all[0]!).quantity, others: asked.size > 1 };
	};

	const nameOf = new Map(merchants.map(({ ref, name }) => [keyOf(ref), name]));
	const refOf = new Map(merchants.map(({ ref }) => [keyOf(ref), ref]));
	const sorted = [...refOf.keys()].sort((a, b) => byNumber(refOf.get(a)!.id, refOf.get(b)!.id) || (a < b ? -1 : 1));
	const oneOf = new Map(sorted.map((key) => [key, sorted.find((o) => o === key || (nameOf.get(key) !== null && nameOf.get(o) === nameOf.get(key)))!]));

	const gradeOf = new Map(grades.map(({ label, text }) => [label, (RARITIES as readonly string[]).indexOf(text.toLowerCase())]));
	const of = new Map(
		items.map(({ id, dyed, classes }): [string, Tile] => {
			const all = offers.get(id)!;
			const step = (label: LabelRef) => ('label' in label ? (gradeOf.get(label.label) ?? -1) : -1);
			return [
				id,
				{
					price: priceOf(all.filter((o) => !o.gives)),
					recipe: priceOf(all.filter((o) => o.gives)),
					rarity: classes.filter((c) => c.kind === 'rarity').map(({ label }) => ({ label, step: step(label) < 0 ? null : step(label) })),
					series: classes.filter((c) => c.kind === 'series').map((c) => c.label),
					dyed,
					shops: [...new Set(all.flatMap(({ via }) => (via.state === 'resolved' ? (oneOf.get(keyOf(via.ref)) ?? []) : [])))]
				}
			];
		})
	);
	const total = new Map<ShopKey, number>();
	for (const { shops } of of.values()) for (const key of shops) total.set(key, (total.get(key) ?? 0) + 1);

	const grade = (id: string) => {
		const { rarity = [] } = of.get(id) ?? {};
		return rarity.length === 1 ? (rarity[0]!.step ?? -1) : -1;
	};
	const known = (id: string) => of.get(id)?.price?.costs ?? [];
	const labelOf = (label: LabelRef) => ('label' in label ? label.label : null);
	const conditions = items.flatMap(({ id, dyeing }) => {
		const all = dyeing.flatMap((d) => [...d.accepts, ...d.accent, ...d.parts.flatMap((p) => p.accepts)]);
		return all.length > 0 ? [{ id, all }] : [];
	});
	const takers = new Map<string, string[]>();
	return {
		of,
		sorts: new Map(items.map(({ id, kind, classes }) => [id, { kind, part: classes.flatMap((c) => (PARTS.includes(c.kind) ? (labelOf(c.label) ?? []) : []))[0] ?? null }])),
		takers: (dye) => {
			if (!takers.has(dye)) {
				const own = items.find((i) => i.id === dye)?.dyeing.flatMap((d) => d.dye ?? []) ?? null;
				const isDye = items.some((i) => i.id === dye && i.dyeing.some((d) => d.dye !== null));
				const labels = [...new Set((own ?? []).flatMap((l) => labelOf(l) ?? []))];
				takers.set(dye, isDye ? conditions.filter(({ all }) => all.some((c) => meets({ id: dye, labels }, c))).map(({ id }) => id) : []);
			}
			return takers.get(dye)!;
		},
		shops: sorted.flatMap((key) => (total.has(key) ? [{ key, merchant: { state: 'resolved', ref: refOf.get(key)! } as const, total: total.get(key)! }] : [])),
		byPrice: (a, b, down) => {
			const [left, right] = [known(a), known(b)];
			if (left.length === 0 || right.length === 0) return Number(left.length === 0) - Number(right.length === 0) || byNumber(a, b);
			return compare(left, right, down) || byNumber(a, b);
		},
		byRarity: (a, b) => grade(b) - grade(a) || byNumber(a, b)
	};
}

const made = new WeakMap<TileRows, Tiles>();
/** Once for the rows of a release, which are the same object for all requests. */
export function tilesFrom(rows: TileRows): Tiles {
	if (!made.has(rows)) made.set(rows, tilesOf(rows));
	return made.get(rows)!;
}
