/** What an item is, and ways that are only in tables that look like tests of the developers. */
import { describe, expect, it } from 'vitest';
import { ITEM_KINDS, type WebItem } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { kindOfItem } from '../../tools/importer/item-kind.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

async function load(change: (d: Fixture['datasets']) => void) {
	const f = fixture();
	change(f.datasets);
	return withPackage(f, (root) => importPackage(root));
}
const item = async (change: Parameters<typeof load>[0], id = '12') => {
	const { report, projection } = await load(change);
	expect(report.issues.map((i) => i.code)).not.toContain('unknown_field');
	return { projection: projection!, item: projection!.entities.find((e): e is WebItem => e.id === id && e.type === 'item')! };
};

describe('the kind of an item', () => {
	it('is one of ours, and what nobody has sorted yet is said to be another', () => {
		expect(kindOfItem('Clothing', 'Hat')).toBe('clothes');
		expect(kindOfItem('Clothing', 'Glider')).toBe('travel');
		expect(kindOfItem('Decoration', 'Chair')).toBe('furniture');
		for (const [catalog, category] of [['IntCatalog', 'IntCategory'], [null, 'Hat'], ['toString', 'constructor']] as const) expect(kindOfItem(catalog, category)).toBe('other');
	});
	it('comes from the export, whose own word stays out', async () => {
		const { item: one, projection } = await item(() => {});
		expect(one.kind).toBe('other');
		expect(JSON.stringify(projection)).not.toMatch(/IntCatalog|IntCategory/);
		const { item: silent } = await item((d) => delete d.items!.find((i) => i.id === 12)!.category);
		expect(silent).not.toHaveProperty('kind');
	});
	it('has a word in every language of the interface', () => {
		for (const m of Object.values(MESSAGES)) expect(new Set(ITEM_KINDS.map((k) => m.item.kinds[k])).size).toBe(ITEM_KINDS.length);
	});
});

describe('a way in a table that looks like a test', () => {
	const table_kind = { value: 'test', state: 'candidate', basis: 'name_of_the_table' };
	it('is counted and not listed', async () => {
		const { item: before } = await item(() => {});
		expect(before).not.toHaveProperty('testWays');
		const { item: after } = await item((d) => {
			const own = d.items!.find((i) => i.id === 12)!;
			const ways = own.acquisition as Record<string, unknown>[];
			ways.push({ ...ways[0]!, table_kind, held_by: [{ kind: 'bundle', ref: { dataset: 'items', id: 11 } }] });
			own.reward_table_ways = 'test_names_only';
		});
		expect(after.acquisition).toEqual(before.acquisition);
		expect(after.testWays).toBe(1);
	});
	it('leaves nothing if there is no other', async () => {
		const { item: one } = await item((d) => {
			for (const way of d.items!.find((i) => i.id === 12)!.acquisition as Record<string, unknown>[]) way.table_kind = table_kind;
		});
		expect(one.acquisition).toEqual([]);
		expect(one.testWays).toBeGreaterThan(0);
	});
});
