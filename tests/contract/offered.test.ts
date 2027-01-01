/** What was read in shops and at benches of the running game, and the levels that list a thing. */
import { describe, expect, it } from 'vitest';
import type { WebItem } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

type Row = Record<string, unknown>;
const good = (item_id: number | null, over: Row = {}): Row => ({ item_id, reference_state: item_id === null ? 'unresolved' : 'resolved', key: 'int_good', opened_by: null, option: 0, quantity: 1, stock: 1, rotates: false, ...over });
const reading = (name: string, over: Row = {}) => ({
	name, kind: 'shop', of: { character_id: 21, item_id: null, reference_state: 'resolved' }, shop_ref: null, friendship: { progression_id: 51, reference_state: 'resolved' }, bench_basis: null,
	read_on: ['2026-01-05'], game_version: '1.2.3', state: 'read_in_game', reasons: ['not_all_goods'], goods: [good(11)] as Row[], ...over
});
async function load(readings: ReturnType<typeof reading>[], change: (f: Fixture) => void = () => {}) {
	const f = fixture();
	f.datasets.game_readings = readings;
	for (const item of f.datasets.items!) {
		const at = readings.flatMap((r) => r.goods.flatMap((g, position) => (g.item_id === item.id ? [{ reading: r.name, position }] : [])));
		if (at.length > 0) item.in_game_readings = at;
	}
	change(f);
	return withPackage(f, (root) => importPackage(root));
}
const itemOf = ({ projection }: Awaited<ReturnType<typeof load>>, id = '11') => projection!.entities.find((e) => e.id === id) as WebItem;
const to = (type: string, id: string) => ({ state: 'resolved', ref: { type, id } });
const opened = (kind: string, more: Row = {}) => ({ goods: [good(11, { opened_by: { kind, ...more } })] });

it('keeps that a thing is made at a station of its own, and not its name', async () => {
	const result = await load([reading('int_shop', { goods: [good(12)] })], (f) => {
		const [stone] = f.datasets.items as { id: number; acquisition: Row[] }[];
		const way = (method: string, station: string | null) => ({ method, via_kind: null, via: null, via_id: null, match: null, level: null, quantity: null, reward_table: null, station, costs: [] });
		stone!.acquisition = [way('craft', 'int_festival_bench'), way('craft', null), way('buy', 'int_trader')];
	});
	expect(result.report.status).toBe('accepted');
	expect(itemOf(result).acquisition.map((a) => a.ownStation)).toEqual([true, undefined, undefined]);
	expect(JSON.stringify(result.projection)).not.toMatch(/int_/);
});
describe('what was read in shops', () => {
	it('stands at the thing, with who sells it and whether it changes', async () => {
		const result = await load([reading('int_shop', { goods: [good(12), good(11, { rotates: true })] })]);
		expect(result.report.status).toBe('accepted');
		expect(itemOf(result).offeredIn).toEqual([{ kind: 'shop', at: to('character', '21'), turns: true }]);
		expect(itemOf(result, '12').offeredIn).toEqual([{ kind: 'shop', at: to('character', '21') }]);
		expect(itemOf(result).seenInGame).toEqual([{ what: 'sold_here', of: to('character', '21'), answers: [{ value: true, inFiles: null, state: 'confirmed_observation', reported: { year: 2026, month: 1, day: 5 } }] }]);
		expect(JSON.stringify(result.projection)).not.toMatch(/int_/);
		expect(() => assertPublic(result.projection!)).not.toThrow();
	});
	it('says no condition of a place whose thing changes', async () => {
		const opened_by = { kind: 'friend_level', level: 5 };
		const result = await load([reading('int_shop', { goods: [good(11, { rotates: true, opened_by }), good(12, { opened_by })] })], (f) => Object.assign(f.datasets.progressions![0]!, { character_id: 21 }));
		expect(itemOf(result).offeredIn).toEqual([{ kind: 'shop', at: to('character', '21'), turns: true }]);
		expect(itemOf(result, '12').offeredIn).toMatchObject([{ opening: { by: 'friend', level: 5 } }]);
	});
	it('has what stood there on other days, each with its own days', async () => {
		const goods = [good(12, { rotates: true })];
		const earlier = [{ read_on: ['2026-01-03', '2026-01-04'], goods: [good(11, { rotates: true })] }];
		const result = await load([reading('int_shop', { goods, earlier })], (f) => (f.datasets.items!.find((i) => i.id === 11)!.in_game_readings = [{ reading: 'int_shop', position: 0, earlier: 0 }]));
		expect(result.report.status).toBe('accepted');
		expect(itemOf(result).offeredIn).toEqual([{ kind: 'shop', at: to('character', '21'), turns: true }]);
		const days = (id: string) => itemOf(result, id).seenInGame![0]!.answers.map((a) => a.reported!.day);
		expect([days('11'), days('12')]).toEqual([[3, 4], [5]]);
	});
	it('names a machine without a record, and gives no answer about it', async () => {
		const result = await load([reading('vending_int', { of: { item_id: null, reference_state: 'unavailable' }, friendship: null })]);
		expect(itemOf(result).offeredIn).toEqual([{ kind: 'shop', at: { state: 'unavailable' }, machine: true }]);
		expect(itemOf(result)).not.toHaveProperty('seenInGame');
	});
	it('says which quest brings a thing there, and that one buys it once', async () => {
		const quest = (quest_id: number | null, reference_state: string) => load([reading('int_shop', { goods: [good(11, { told: { told_on: '2026-01-05', state: 'confirmed_observation', bought_once: true, added_by_quest: { quest_id, reference_state } } }), good(12)] })]);
		const result = await quest(31, 'resolved');
		expect(result.report.status).toBe('accepted');
		expect(itemOf(result).offeredIn).toEqual([{ kind: 'shop', at: to('character', '21'), quest: to('quest', '31'), once: true }]);
		expect(itemOf(result, '12').offeredIn).toEqual([{ kind: 'shop', at: to('character', '21') }]);
		expect(itemOf(await quest(null, 'unavailable')).offeredIn).toEqual([{ kind: 'shop', at: to('character', '21'), once: true }]);
	});
	it('leaves out a bench that is only likely', async () => {
		const bench = (basis: string) => load([reading('int_bench', { kind: 'bench', of: { item_id: 12, reference_state: 'resolved' }, friendship: null, bench_basis: basis, reasons: [], goods: [{ item_id: 11, reference_state: 'resolved', key: 'int_good', opened_by: null }] })]);
		expect(itemOf(await bench('counts_match')).offeredIn).toEqual([{ kind: 'bench', at: to('item', '12') }]);
		expect(itemOf(await bench('counts_match'))).not.toHaveProperty('seenInGame');
		expect(itemOf(await bench('candidate'))).not.toHaveProperty('offeredIn');
	});
	it.each<[string, Row, unknown]>([
		['a level of the friendship with who sells it', { kind: 'friend_level', level: 2 }, { by: 'friend', level: 2, with: to('character', '21') }],
		['a level of a friendship', { kind: 'unlock', key: 'int_unlock', progression_id: 51, level: 1 }, { by: 'friend', level: 1, with: to('character', '21') }],
		['something without a level', { kind: 'unlock', key: 'int_unlock', progression_id: null, level: null }, { by: 'other' }],
		['a rank of the home', { kind: 'house_rank', level: 4 }, { by: 'home', level: 4 }],
		['a place of the club', { kind: 'club_place' }, { by: 'club' }],
		['something that the game does not say', { kind: 'not_said' }, { by: 'other' }]
	])('says that it opens with %s', async (_, { kind, ...more }, opening) => {
		const result = await load([reading('int_shop', opened(String(kind), more))], (f) => Object.assign(f.datasets.progressions![0]!, { character_id: 21 }));
		expect(itemOf(result).offeredIn![0]!.opening).toEqual(opening);
	});
	it('has the levels that list a thing', async () => {
		const result = await load([reading('int_shop', { goods: [good(12)] })], (f) => {
			f.datasets.items![0]!.listed_at_levels = [{ progression_id: 51, level: 2, how: 'given', quantity: 3 }, { progression_id: 51, level: 2, how: 'given', quantity: 3 }];
			Object.assign(f.datasets.progressions![0]!, { kind: 'character', kind_state: 'given', kind_sources: ['manager'], character_id: 21 });
		});
		expect(itemOf(result).atLevels).toEqual([{ how: 'given', of: to('progression', '51'), with: to('character', '21'), level: 2, quantity: 3 }]);
	});
	it.each<[string, string, Row, ((f: Fixture) => void)?]>([
		['held for a new kind of condition', 'held', opened('int_new')],
		['held for a new field of a good', 'held', { goods: [good(11, { int_new: 1 })] }],
		['held for a new way to know the bench', 'held', { bench_basis: 'int_new' }],
		['rejected for a rank without its number', 'rejected', opened('house_rank')],
		['rejected for a place that has another thing', 'rejected', {}, (f) => (f.datasets.items![0]!.in_game_readings = [{ reading: 'int_shop', position: 5 }])],
		['rejected for another day that it does not have', 'rejected', {}, (f) => (f.datasets.items![0]!.in_game_readings = [{ reading: 'int_shop', position: 0, earlier: 0 }])],
		['rejected for a day that is none', 'rejected', { read_on: ['2026-02-30'] }]
	])('is %s', async (_, status, over, change) => {
		const { report } = await load([reading('int_shop', over)], change);
		expect(report.status).toBe(status);
	});
});
