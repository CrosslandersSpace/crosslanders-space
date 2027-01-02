import { expect, it } from 'vitest';
import { waysOf } from '../../src/lib/book/ways.ts';
import type { Acquisition, Slot, Target } from '../../src/lib/contracts/web.ts';

type Item = Parameters<typeof waysOf>[0];
const who = (id: string): Target => ({ state: 'resolved', ref: { type: 'character', id } });
const cost = (value: number): Slot[] => [{ kind: 'target', target: { state: 'resolved', ref: { type: 'item', id: '9' } }, quantity: { state: 'given', value }, conditional: false, tags: null }] as unknown as Slot[];
const row = (more: Partial<Acquisition>): Acquisition => ({ method: 'buy', viaKind: 'not_given', via: { state: 'not_given' }, match: 'not_given', level: null, quantity: { state: 'not_given' }, costs: null, ...more }) as Acquisition;
const item = (groups: [string, Acquisition[]][], more: Partial<Item> = {}): Item => ({ kind: 'decor', acquisition: groups.map(([kind, rows]) => ({ kind, key: kind, rows, total: rows.length })), ...more }) as unknown as Item;
const soldBy = (id: string, more = {}) => ({ kind: 'shop' as const, at: who(id), ...more });

it('gives a seller the price of all shops only if the files call it that', () => {
	const seen = { offeredIn: [soldBy('1', { opening: { by: 'friend' as const, level: 3, with: who('1') } })] };
	const [common, other] = [true, undefined].map((anyShop) => waysOf(item([['buy', [row({ costs: cost(5), ...(anyShop && { anyShop: true }) })]]], seen)).buy);
	expect(common!.map((b) => [b.seller, b.costs])).toEqual([[{ who: '1', opening: { friend: 3, who: '1' } }, cost(5)]]);
	expect(other!.map((b) => [b.seller?.who, b.costs])).toEqual([['1', null], [undefined, cost(5)]]);
});

it('says of a seller with a price what was seen there, once', () => {
	const { buy } = waysOf(item([['buy', [row({ via: who('1'), costs: cost(2) }), row({ costs: cost(5), anyShop: true })]]], { offeredIn: [soldBy('1', { turns: true })] }));
	expect(buy.map((b) => [b.seller, b.costs])).toEqual([[{ who: '1', turns: true }, cost(2)], [undefined, cost(5)]]);
});

it('has each way to make it once, and what buys only the recipe apart', () => {
	const ways = waysOf(item([['craft', [row({ method: 'craft', costs: cost(1) }), row({ method: 'craft', costs: cost(1) }), row({ method: 'craft', costs: cost(4) }), row({ method: 'craft' })]], ['buy', [row({ gives: 'recipe', costs: cost(7) })]]]));
	expect([ways.made.map((r) => r.costs), ways.recipe.map((r) => r.costs), ways.buy]).toEqual([[cost(1), cost(4)], [cost(7)], []]);
});

it('names a level only where no other way does', () => {
	const at = (level: number) => ({ how: 'given' as const, of: { state: 'not_given' } as Target, with: who('1'), level, quantity: 1 });
	expect(waysOf(item([['level_reward', [row({ method: 'level_reward', via: who('1'), level: 2 })]]], { atLevels: [at(2), at(4)] })).levels).toEqual([{ level: 4, gives: true, who: '1' }]);
});
