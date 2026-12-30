import { describe, expect, it } from 'vitest';
import type { LabelRef, Slot } from '../../src/lib/contracts/web.ts';
import { readConditions, searchQuery, type Conditions } from '../../src/lib/search-address.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { readItems } from '../../src/lib/server/read-model/item-page.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { dyeColours } from '../../src/lib/server/assets/dye-colours.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import { byColour, familyOf } from '../../src/lib/colours.ts';
import { colourOf } from '../../tools/assets/colour.ts';
import { strip } from '../../src/lib/models/make.ts';
import { byPart } from '../../src/lib/server/read-model/pictured.ts';
import { tilesOf, type TileRow } from '../../src/lib/server/read-model/tiles.ts';

const to = (type: 'item' | 'character', id: number) => ({ state: 'resolved', ref: { type, id: String(id) } }) as const;
const COINS = 900;
const GEMS = 901;
const SHELLS = 902;
const cost = (currency: number, amount: number): Slot => ({ kind: 'target', target: to('item', currency), conditional: false, tags: null, quantity: { state: 'given', value: amount } });
const choice: Slot = { kind: 'choice', options: 2, items: [to('item', 1), to('item', 2)], quantity: { state: 'given', value: 1 } };
type Offer = TileRow['buy'][number];
const offer = (costs: Slot[] | null, seller?: number, more: Partial<Offer> = {}): Offer => ({ via: seller ? to('character', seller) : { state: 'not_given' }, quantity: { state: 'not_given' }, costs, ...more });
const label = (n: number): LabelRef => ({ state: 'resolved', label: n });
const row = (id: number, buy: Offer[], grades: number[] = []): TileRow => ({ id: String(id), kind: null, dyed: false, dyeing: [], classes: grades.map((n) => ({ kind: 'rarity', label: label(n) })), buy });
const made = (items: TileRow[]) =>
	tilesOf({
		items,
		grades: [{ label: 1, text: 'Common' }, { label: 2, text: 'Epic' }, { label: 3, text: 'Invented grade' }],
		merchants: [{ ref: { type: 'character', id: '12' }, name: 'Invented Seller' }, { ref: { type: 'character', id: '7' }, name: 'Invented Seller' }, { ref: { type: 'character', id: '8' }, name: null }, { ref: { type: 'character', id: '9' }, name: null }]
	});
const amounts = (costs: { target: { ref: { id: string } }; amount: number }[] = []) => costs.map((c) => [Number(c.target.ref.id), c.amount]);

describe('the tiles of the items', () => {
	const items = [
		row(1, [offer([cost(COINS, 500), cost(GEMS, 1)]), offer([cost(COINS, 300)]), offer([cost(GEMS, 2)])], [2]),
		row(2, [offer([cost(COINS, 40)], 12), offer([cost(COINS, 40)], 7)], [1]),
		row(3, [offer([cost(GEMS, 5)], 7)], [3]),
		row(4, [offer([cost(GEMS, 1)], 8)], [1, 2]),
		row(5, []),
		row(6, [offer([choice])]),
		row(7, [offer([cost(COINS, 9)], undefined, { gives: 'recipe' })]),
		row(8, [offer([cost(SHELLS, 1)])]),
		row(9, [offer([cost(COINS, 500), cost(GEMS, 1)]), offer(null)]),
		row(10, [offer([cost(COINS, 500)])])
	];
	const tiles = made(items);
	const of = (id: number) => tiles.of.get(String(id))!;

	it('have the lowest price in coins, and say that there are others', () => {
		expect(amounts(of(1).price?.costs)).toEqual([[COINS, 300]]);
		expect(of(1).price!.others).toBe(true);
		expect(amounts(of(2).price?.costs)).toEqual([[COINS, 40]]);
		expect(of(2).price!.others).toBe(false);
		expect(amounts(of(9).price?.costs)).toEqual([[COINS, 500], [GEMS, 1]]);
	});

	it('have what a known shop asks before the price that no known shop asks', () => {
		const { price } = made([row(1, [offer([cost(COINS, 1)]), offer([cost(COINS, 70)], 7), offer([cost(COINS, 80)], 12)])]).of.get('1')!;
		expect(amounts(price?.costs)).toEqual([[COINS, 70]]);
		expect(price!.others).toBe(true);
	});
	it('never take the price of a recipe, a missing one or one to choose for a number', () => {
		expect(of(5)).toMatchObject({ price: null, recipe: null });
		expect(of(7).price).toBeNull();
		expect(amounts(of(7).recipe?.costs)).toEqual([[COINS, 9]]);
		expect(of(6).price).toMatchObject({ costs: [], others: false });
	});

	it('stand by coins, then by each other currency for itself, and last without a price', () => {
		const sorted = (down: boolean) => items.map((i) => i.id).sort((a, b) => tiles.byPrice(a, b, down)).map(Number);
		expect(sorted(false)).toEqual([2, 1, 10, 9, 4, 3, 8, 5, 6, 7]);
		expect(sorted(true)).toEqual([10, 9, 1, 2, 3, 4, 8, 5, 6, 7]);
	});

	it('have a step only for a grade with a name that the game orders, and stand by it only with one grade', () => {
		expect(of(1).rarity).toEqual([{ label: label(2), step: 3 }]);
		expect(of(3).rarity).toEqual([{ label: label(3), step: null }]);
		expect(of(4).rarity).toHaveLength(2);
		expect(items.map((i) => i.id).sort(tiles.byRarity).slice(0, 3)).toEqual(['1', '2', '3']);
	});

	it('take merchants with one name for one shop, and never those without a name', () => {
		expect(tiles.shops.map(({ key, total }) => [key, total])).toEqual([['character.7', 2], ['character.8', 1]]);
		expect(of(2).shops).toEqual(['character.7']);
	});
});

describe('the list of the items', () => {
	const none: Conditions = { text: '', categories: [], method: null };
	const seller = sample.entities.find((e) => e.type === 'character' && sample.texts.some((t) => t.ref.type === 'character' && t.ref.id === e.id && t.field === 'name'))!.id;
	const sold = { ...sample, entities: sample.entities.map((e) => (e.type === 'item' && e.id === '1' ? { ...e, acquisition: [...e.acquisition, { method: 'buy' as const, viaKind: 'merchant' as const, match: 'not_given' as const, level: null, ...offer([cost(2, 30)], Number(seller)) }] } : e)) };
	const read = async (more: Partial<Conditions>, page = 1) => (await readItems(createMemorySource(sold), { ...none, ...more, tooLong: false, ignored: false }, 'en', { page, release: null }))!;

	it('is the same in every order, each thing once', async () => {
		const plain = await read({});
		for (const order of ['name', 'price', 'price-down', 'rarity'] as const) {
			const { results, total } = await read({ order });
			expect(total).toBe(plain.total);
			expect(new Set(results.map((r) => r.ref.id)).size).toBe(results.length);
		}
	});

	it('has a tile for each result, with words for all in it', async () => {
		const { results, tiles, shops, texts } = await read({ order: 'price' });
		expect(Object.keys(tiles).sort()).toEqual(results.map((r) => r.ref.id).sort());
		expect(shops.length).toBeGreaterThan(0);
		for (const { merchant } of shops) expect(merchant.state === 'resolved' && texts.texts.some((t) => t.ref.type === merchant.ref.type && t.ref.id === merchant.ref.id)).toBe(true);
	});

	it('can be of one shop, and says when there is no such shop', async () => {
		const { shops } = await read({});
		const { conditions, results, tiles, total } = await read({ shop: shops[0]!.key });
		expect(conditions.shop).toBe(shops[0]!.key);
		expect(total).toBe(shops[0]!.total);
		expect(results.every((r) => tiles[r.ref.id]!.shops.includes(shops[0]!.key))).toBe(true);
		expect(await read({ shop: 'item.999999' })).toMatchObject({ ignored: true, conditions: none });
	});

	it('can be of the dyes of one colour, and stand by colour', async () => {
		const coloursOf = async () => new Map([['1', '#274879'], ['2', '#c28497'], ['3', '#8fb7ff']]);
		const three = { ...sample, entities: [...sample.entities, { ...sample.entities.find((e) => e.type === 'item')!, id: '3' }], texts: [...sample.texts, { ref: { type: 'item' as const, id: '3' }, part: null, field: 'name' as const, locale: 'en' as const, text: 'Invented Dye' }] };
		const get = async (more: Partial<Conditions>, from: Parameters<typeof readItems>[5] = coloursOf) => (await readItems(createMemorySource(three), { ...none, ...more, tooLong: false, ignored: false }, 'en', { page: 1, release: null }, null, from))!;
		const ids = ({ results }: Awaited<ReturnType<typeof get>>) => results.map((r) => r.ref.id);
		const blue = await get({ colour: 'blue' });
		expect(ids(blue).sort()).toEqual(['1', '3']);
		expect(blue.shades).toEqual({ 1: '#274879', 3: '#8fb7ff' });
		expect(blue.colours).toEqual([{ colour: 'blue', total: 2 }, { colour: 'pink', total: 1 }]);
		expect(ids(await get({ order: 'colour' })).slice(0, 3)).toEqual(['3', '1', '2']);
		expect(await get({ colour: 'green' })).toMatchObject({ ignored: true, conditions: none });
		// Nobody waits for the materials who does not look for dyes.
		expect((await get({ order: 'price' }, async () => { throw new Error('asked'); })).colours).toEqual([]);
		expect([...(await dyeColours(sampleAssets))]).toEqual([['1', '#274879']]);
	});

	it('has its orders and its shop in the address', () => {
		const address = '?colour=teal&shop=character.7&order=price-down';
		const conditions = readConditions(new URLSearchParams(address));
		expect(conditions).toMatchObject({ colour: 'teal', shop: 'character.7', order: 'price-down', ignored: false });
		expect(searchQuery(conditions)).toBe(address);
		for (const wrong of ['shop=character.x', 'shop=7', 'order=size', 'colour=beige']) expect(readConditions(new URLSearchParams(wrong)), wrong).toMatchObject({ ignored: true });
	});
});

describe('the colour of a dye', () => {
	const row = strip([[200, 40, 40], [1, 2, 3], [1, 2, 3], [1, 2, 3], [40, 60, 200]]);
	it('is the first one of its strip, for clothing the fifth, with a pattern the mean of that', () => {
		expect(colourOf(Buffer.from(row), null)).toBe('#c82828');
		expect(colourOf(Buffer.from(row), null, true)).toBe('#283cc8');
		expect(colourOf(Buffer.from(row), Buffer.from(strip([[0, 100, 0], [100, 200, 50]])))).toBe('#329619');
		expect(colourOf(Buffer.from('no picture at all'), null)).toBeNull();
	});
	it('has the family that people would name, and stands by it from light to dark', () => {
		const families = { '#c82828': 'red', '#e88a2a': 'orange', '#f0d040': 'yellow', '#4c9a3c': 'green', '#2c8c86': 'teal', '#3c64c8': 'blue', '#7c4cb4': 'purple', '#ee9cbc': 'pink', '#6a4428': 'brown', '#ffffff': 'white', '#7c7c7c': 'grey', '#000000': 'black' };
		expect(Object.fromEntries(Object.keys(families).map((c) => [c, familyOf(c)]))).toEqual(families);
		expect(['#000000', '#3c64c8', '#a0b8ff', '#c82828'].sort(byColour)).toEqual(['#c82828', '#a0b8ff', '#3c64c8', '#000000']);
	});
});

describe('the parts of a list of one kind', () => {
	const sorts = new Map(['1', '2', '3', '4', '5', '6'].map((id, i) => [id, { kind: i < 5 ? ('dye' as const) : ('other' as const), part: [7, 7, 8, null, null, 9][i]! }]));
	const ids = ['1', '2', '3', '4', '5', '6'];
	it('stand by their size, and without a name last', () => {
		expect(byPart(ids, sorts)).toEqual(['1', '2', '3', '4', '5', '6']);
	});
	it('come last of their kind if nothing in them can be seen', () => {
		expect(byPart(ids, sorts, (id) => ['3', '5'].includes(id))).toEqual(['3', '4', '5', '1', '2', '6']);
	});
});
