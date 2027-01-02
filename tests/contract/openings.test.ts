/** What levels and quests unlock, and what opens a thing. */
import { describe, expect, it } from 'vitest';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { withItemLinks } from '../fixtures/item-links.ts';
import { feature, gate, inQuest, withOpenings } from '../fixtures/openings.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

type Change = (d: Fixture['datasets']) => void;
async function load(change: Change = () => {}, prepare = withOpenings) {
	const f = fixture();
	prepare(f);
	change(f.datasets);
	return withPackage(f, (root) => importPackage(root));
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each test looks at the fields of its own record
const get = (p: WebProjection | null, id: string) => p!.entities.find((e) => e.id === id) as unknown as Record<string, any>;
const to = (type: string, id: string) => ({ state: 'resolved', ref: { type, id } });
const unlocksOf = (p: WebProjection | null) => get(p, '51').levels[1].unlocks;

describe('an unlock', () => {
	it('is read without an unknown field or reason, and nothing internal is left', async () => {
		const { report, projection } = await load();
		expect(report.status).toBe('accepted');
		for (const code of ['unknown_field', 'unknown_reason']) expect(report.issues.map((i) => i.code)).not.toContain(code);
		expect(JSON.stringify(projection)).not.toMatch(/\bint_|"option":7/);
		expect(() => assertPublic(projection!)).not.toThrow();
	});
	it('of a level is an item, or a feature with its name and what comes with it', async () => {
		const { projection } = await load();
		const [item, stall, quiet] = unlocksOf(projection);
		expect(item).toEqual(to('item', '12'));
		expect(stall).toEqual({
			state: 'unavailable',
			feature: {
				name: { state: 'resolved', label: expect.any(Number) },
				opens: [
					{ what: 'shop_items', count: 4 },
					{ what: 'recipes', count: 2, station: to('item', '12'), recipes: { state: 'candidate', refs: [to('recipe', '41'), { state: 'unavailable' }] } },
					{ what: 'resource_trades', count: 1 }
				],
				use: null
			}
		});
		expect(projection!.labels).toContainEqual({ label: stall.feature.name.label, locale: 'en', text: 'Reed Stall' });
		expect(quiet.feature).toEqual({ name: { state: 'no_text', label: expect.any(Number) }, opens: [], use: 'follow_player' });
	});
	it('of a quest is a candidate, and a feature without a name is the same one everywhere', async () => {
		const { projection } = await load();
		const { name } = unlocksOf(projection)[2].feature;
		expect(get(projection, '32').opens).toMatchObject({
			state: 'candidate',
			reasons: ['quest_lists_the_unlock_not_said_to_give_it'],
			value: [{ as: 'step', stage: 1, unlock: { state: 'unresolved', feature: { name } } }, { as: 'reward', stage: null, unlock: to('item', '11') }]
		});
		expect(get(projection, '31').opens).toBeNull();
		expect(get(projection, '21').openedBy[0].value.needs).toEqual({ name });
	});
	it('says of a thing and of a person what opens them, or that nothing says it', async () => {
		const { projection } = await load();
		const { name } = unlocksOf(projection)[1].feature;
		expect(get(projection, '11').openedBy).toEqual([
			{ state: 'confirmed_source', reasons: [], value: { what: 'use', needs: { name }, by: [{ opener: { target: to('progression', '51'), level: 2 }, state: 'confirmed_source' }] } },
			{ state: 'candidate', reasons: [], value: { what: 'use', by: [{ opener: { target: to('progression', '51'), level: 1 }, state: 'candidate' }] } },
			{ state: 'candidate', reasons: [], value: { what: 'use', needs: { item: to('item', '12') }, by: [] } }
		]);
		expect(get(projection, '21').openedBy).toMatchObject([
			{ value: { what: 'give_gifts', by: [{ opener: { target: to('quest', '32'), stage: 1, as: 'step' }, state: 'candidate' }] } },
			{ reasons: ['opener_not_in_client_config'], value: { what: 'menu_option', by: [] } }
		]);
		expect(get(projection, '12').openedBy).toBeNull();
	});
	it('is missing where an older export has no such field', async () => {
		const { projection } = await load(undefined, withItemLinks);
		for (const id of ['11', '21']) expect(get(projection, id)).not.toHaveProperty('openedBy');
		expect(get(projection, '32')).not.toHaveProperty('opens');
		expect(unlocksOf(projection)[1]).toEqual({ state: 'unavailable' });
	});
});

describe('a contradiction', () => {
	const cases: [string, Change][] = [
		['a feature that is an item', (d) => (d.progressions![0]!.levels[1].unlock_refs[0].feature = feature('int_x', {}, false))],
		['a name that no language has', (d) => (d.progressions![0]!.levels[1].unlock_refs[1].feature = feature('int_x'))],
		['a name that is not said', (d) => (d.progressions![0]!.levels[1].unlock_refs[1].feature.name_ref = null)],
		['fewer recipes than are counted', (d) => (d.progressions![0]!.levels[1].unlock_refs[1].feature.opens[1].count = 3)],
		['two things that are needed', (d) => (d.items![0]!.opened_by[2].feature = { key: 'int_x', name_ref: null })],
		['a quest that does not say how it names it', (d) => (d.characters![0]!.opened_by[0].by = [inQuest({ basis: undefined })])],
		['a level without its number', (d) => (d.items![0]!.opened_by = [gate('use', [{ kind: 'progression_level', progression_id: 51, reference_state: 'resolved', state: 'candidate' }])])]
	];
	it.each(cases)('%s is refused', async (_, change) => {
		expect((await load(change)).report.status).toBe('rejected');
	});
	it('a quest that is said to give it is held, and so is a word that nobody knows', async () => {
		expect((await load((d) => (d.quests![1]!.unlocks.state = 'confirmed_source'))).report.status).toBe('held');
		expect((await load((d) => (d.items![0]!.opened_by[0].what = 'whistle'))).report.status).toBe('held');
	});
});
