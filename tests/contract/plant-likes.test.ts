/** What a plant likes, some things that are so, and the way back from such a thing. */
import { describe, expect, it } from 'vitest';
import type { WebItem, WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { spread } from '../../tools/importer/plant-likes.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

type Row = Record<string, unknown>;
const tag = (name: string, role = 'all'): Row => ({ role, tag: name, reference_state: 'resolved' });
const like = (points: number, ...tag_refs: Row[]): Row => ({ points, tag_refs });
const mood = (highest: number | null, ...likes: Row[]): Row => ({ config_items: 1, highest, likes });
/** Thing 11 is a plant with this. Thing 12 and some new ones have these tags. */
async function load(happiness: unknown, labels: Record<number, string[]> = { 12: ['int_glow'] }) {
	const f = fixture();
	const { items } = f.datasets;
	const lamp = items!.find((i) => i.id === 12)!;
	if (happiness !== undefined) items!.find((i) => i.id === 11)!.happiness = happiness;
	for (const [id, own] of Object.entries(labels)) {
		if (id !== '12') {
			items!.push({ ...structuredClone(lamp), id: Number(id), config_names: [`int_${id}`], classification: [] });
			f.datasets['localization/en']!.push({ dataset: 'items', id: Number(id), field: 'name', key: `Int${id}`, text: `Lamp ${id}` });
		}
		items!.find((i) => i.id === Number(id))!.labels = own;
	}
	for (const [locale, text] of [['en', 'Light'], ['ja', '光']] as const) f.datasets[`localization/${locale}`]!.push({ dataset: 'tags', id: 'int_glow', field: 'name', key: 'IntGlow', text });
	return withPackage(f as Fixture, (root) => importPackage(root));
}
const itemOf = (p: WebProjection | null, id: string) => p!.entities.find((e) => e.type === 'item' && e.id === id) as WebItem;
const to = (id: string) => ({ state: 'resolved', ref: { type: 'item', id } });
const nameOf = (p: WebProjection | null, label: number) => p!.labels.find((l) => l.label === label && l.locale === 'en')?.text;

describe('what a plant likes', () => {
	it('comes with its highest Happiness and with things that are so, and leads back from them', async () => {
		const { report, projection: p } = await load([mood(5, like(1, tag('int_glow')))]);
		expect(report.status, JSON.stringify(report.issues)).toBe('accepted');
		expect(report.issues.map((i) => i.code)).not.toContain('unknown_field');
		const { plant } = itemOf(p, '11');
		expect(plant).toEqual({ highest: 5, likes: [{ tags: [{ role: 'all', state: 'resolved', label: expect.any(Number) }], examples: [to('12')] }] });
		expect(nameOf(p, (plant!.likes[0]!.tags![0] as { label: number }).label)).toBe('Light');
		expect(itemOf(p, '12').likedBy).toEqual({ total: 1, examples: [to('11')] });
		expect(itemOf(p, '11')).not.toHaveProperty('likedBy');
		expect(() => assertPublic(p!)).not.toThrow();
		expect(JSON.stringify(p)).not.toMatch(/int_glow|int_label/);
	});
	it('makes a category of a tag that has none, so that the list can be narrowed by it, and of no other tag', async () => {
		const usesOf = (p: WebProjection | null) => itemOf(p, '12').classification.filter((c) => c.kind === 'decor_utility').length;
		expect(usesOf((await load([mood(5, like(1, tag('int_glow')))], { 12: ['int_glow', 'int_label'] })).projection)).toBe(1);
		// The rarity of thing 12 is this tag already.
		expect(usesOf((await load([mood(5, like(1, tag('int_tag')))], { 12: ['int_tag'] })).projection)).toBe(0);
		expect(usesOf((await load(undefined)).projection)).toBe(0);
	});
	it('takes a few of many, from the first to the last', async () => {
		const many = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i === 0 ? 12 : 900 + i, ['int_glow']]));
		const { projection: p } = await load([mood(5, like(1, tag('int_glow')))], many);
		expect(itemOf(p, '11').plant!.likes[0]!.examples).toEqual([to('12'), to('902'), to('904'), to('906')]);
		expect([spread([1, 2, 3]), spread([1, 2, 3, 4, 5]), spread([])]).toEqual([[1, 2, 3], [1, 2, 3, 4], []]);
	});
	it('needs all parts of a condition', async () => {
		const { projection: p } = await load([mood(5, like(1, tag('int_glow'), tag('int_tag', 'no')))], { 12: ['int_glow', 'int_tag'], 901: ['int_glow'] });
		expect(itemOf(p, '11').plant!.likes[0]!.examples).toEqual([to('901')]);
		expect(itemOf(p, '12')).not.toHaveProperty('likedBy');
	});
	it('says what takes points as what it dislikes, and does not lead back from that', async () => {
		const { projection: p } = await load([mood(5, like(-1, tag('int_glow')))]);
		expect(itemOf(p, '11').plant!.likes).toMatchObject([{ disliked: true, examples: [to('12')] }]);
		expect(itemOf(p, '12')).not.toHaveProperty('likedBy');
	});
	it('says only what holds for all settings of a plant', async () => {
		const { projection: p } = await load([mood(3, like(1, tag('int_glow')), like(1, tag('int_tag'))), mood(4, like(1, tag('int_glow')))]);
		expect(itemOf(p, '11').plant).toMatchObject({ highest: null, likes: [{ examples: [to('12')] }] });
		expect(itemOf(p, '11').plant!.likes).toHaveLength(1);
	});
	it('is absent where the export says nothing, also in one from before the field', async () => {
		for (const none of [undefined, null, []]) {
			const { report, projection: p } = await load(none);
			expect(report.status).toBe('accepted');
			for (const id of ['11', '12']) for (const field of ['plant', 'likedBy']) expect(itemOf(p, id)).not.toHaveProperty(field);
		}
	});
	it.each([['points that count nothing', like(0, tag('int_glow'))], ['nothing that is liked', like(1)]])('is not taken with %s', async (_, wrong) => {
		expect((await load([mood(5, wrong)])).report.status).not.toBe('accepted');
	});
});
