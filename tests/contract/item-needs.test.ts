/** What a thing takes after it is there, and the numbers that the game puts into its text. */
import { describe, expect, it } from 'vitest';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import type { WebItem, WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

type Row = Record<string, unknown>;
const NOTHING = { item_id: null, reference_state: null, choice: null, tag_refs: [], matches: null };
const one = (item_id: number, quantity: number): Row => ({ ...NOTHING, item_id, reference_state: 'resolved', quantity });
const any = (matches: number[], quantity: number): Row => ({ ...NOTHING, tag_refs: [{ role: 'all', tag: 'int_tag', reference_state: 'resolved' }], matches, quantity });
const takes = (goal: string, ...parts: Row[]): Row => ({ config_items: 1, goals: [{ goal, parts }] });
async function load(change: (d: Fixture['datasets']) => void) {
	const f = fixture();
	change(f.datasets);
	return withPackage(f, (root) => importPackage(root));
}
const itemOf = (p: WebProjection | null, id: string) => p!.entities.find((e) => e.type === 'item' && e.id === id) as WebItem;
const to = (id: string) => ({ state: 'resolved', ref: { type: 'item', id } });
const given = (value: number) => ({ state: 'given', value });

describe('what a thing takes', () => {
	it('is all that its list has: a thing, or one of those that meet a condition, each with its number', async () => {
		const { report, projection } = await load((d) => (d.items![0]!.takes = [takes('repair_storm_damage', one(12, 100), any([11, 12], 4))]));
		expect(report.status, JSON.stringify(report.issues)).toBe('accepted');
		expect(report.issues.map((i) => i.code)).not.toContain('unknown_field');
		expect(itemOf(projection, '11').needs).toEqual([
			{
				goal: 'repair_storm_damage',
				slots: [
					{ kind: 'target', target: to('12'), conditional: false, tags: [], quantity: given(100) },
					{ kind: 'condition', tags: [{ role: 'all', state: 'resolved', label: expect.any(Number) }], matches: [to('11'), to('12')], quantity: given(4) }
				]
			}
		]);
		expect(() => assertPublic(projection!)).not.toThrow();
	});
	it('is said once for settings that are alike, and for each that differs', async () => {
		const { projection } = await load((d) => (d.items![0]!.takes = [takes('tree_medicine', one(12, 1)), takes('tree_medicine', one(12, 1)), takes('tree_medicine', one(12, 2))]));
		expect(itemOf(projection, '11').needs!.map((n) => n.slots[0]!.quantity)).toEqual([given(1), given(2)]);
	});
	it('leads from a material to each thing once, apart from what is no repair', async () => {
		const { projection } = await load((d) => {
			d.items![0]!.takes = [takes('repair_storm_damage', one(12, 100), any([11, 12], 4)), takes('extend_life', one(11, 1))];
		});
		const found = referencesOf(projection!.entities).filter((r) => r.kind === 'repair' || r.kind === 'care');
		expect(found.map((r) => [r.kind, r.from.id, r.to.id, r.condition]).sort((a, b) => String(b).localeCompare(String(a)))).toEqual([
			['repair', '11', '12', null],
			['repair', '11', '11', null],
			['care', '11', '11', null]
		]);
	});
	it('is absent where the export says nothing, also in one from before the field', async () => {
		for (const change of [() => {}, (d: Fixture['datasets']) => void (d.items![0]!.takes = null)]) expect(itemOf((await load(change)).projection, '11')).not.toHaveProperty('needs');
	});
	it.each([
		['nothing at all', { ...NOTHING, quantity: 1 }],
		['two things at once', { ...any([12], 1), item_id: 12, reference_state: 'resolved' }],
		['no number', one(12, 0)],
		['a condition without what meets it', { ...any([12], 1), matches: null }],
		['what meets no condition', { ...one(12, 1), matches: [12] }],
		['something that is not in the package', any([999], 1)]
	])('is not taken with %s', async (_, part) => {
		expect((await load((d) => (d.items![0]!.takes = [takes('repair_storm_damage', part)]))).report.status).not.toBe('accepted');
	});
	it('is not taken without a material, or for something unknown', async () => {
		for (const wrong of [takes('repair_storm_damage'), takes('int_goal', one(12, 1))]) expect((await load((d) => (d.items![0]!.takes = [wrong]))).report.status).not.toBe('accepted');
	});
});

describe('a number in a description', () => {
	const numbers = (...all: [string, number, boolean][]) => [{ config_items: 1, numbers: all.map(([name, value, in_text]) => ({ name, value, in_text })) }];
	const load12 = (text_numbers: unknown) =>
		load((d) => {
			d.items!.find((i) => i.id === 12)!.text_numbers = text_numbers;
			for (const [locale, text] of [['en', 'Gives {reward} reeds, {chance} times.'], ['ja', '葦を{reward}本。']] as const)
				d[`localization/${locale}`] = [
					...d[`localization/${locale}`]!.filter((t) => t.dataset !== 'items' || t.id !== 12 || t.field !== 'description'),
					{ dataset: 'items', id: 12, field: 'description', key: 'IntKey_items', text }
				];
		});
	const textOf = (p: WebProjection | null, locale: string) => {
		const is = (t: { ref: { id: string }; field: string; locale: string }) => t.ref.id === '12' && t.field === 'description' && t.locale === locale;
		return p!.texts.find(is)?.text ?? p!.templates.find(is)?.segments;
	};
	it('stands there in every language, and a gap of another name stays one', async () => {
		const { report, projection } = await load12(numbers(['reward', 40, true]));
		expect(report.status, JSON.stringify(report.issues)).toBe('accepted');
		expect([textOf(projection, 'ja'), textOf(projection, 'en')]).toEqual(['葦を40本。', ['Gives 40 reeds, ', null, ' times.']]);
	});
	it.each([
		['the game does not put it there', numbers(['reward', 40, false], ['chance', 5, false])],
		['two settings differ', [...numbers(['reward', 40, true]), ...numbers(['reward', 80, true])]],
		['the export has none', undefined]
	])('stays a gap if %s', async (_, all) => {
		expect(textOf((await load12(all)).projection, 'ja')).toEqual(['葦を', null, '本。']);
	});
});

describe('what the game says at a thing with a number', () => {
	const texts = (...all: [string, [string, number][]][]) => [{ config_items: 1, texts: all.map(([text_key, numbers]) => ({ text_key, numbers: numbers.map(([name, value]) => ({ name, value })) })) }];
	/** Things 11 and 12 rest for so many days. */
	const rest = (first: unknown, second?: unknown) =>
		load((d) => {
			d.items!.find((i) => i.id === 11)!.inspect_numbers = first;
			d.items!.find((i) => i.id === 11)!.inspect_texts = [{ config_items: 1, texts: ['IntRest', 'IntHum'].map((text_key) => ({ text_key, reference_state: 'resolved' })) }];
			d.items!.find((i) => i.id === 12)!.inspect_numbers = second;
			d.glossary!.push(...['IntRest', 'IntHum'].map((key) => ({ key, group: 'IntGroup' })));
			for (const [locale, ...words] of [['en', 'It rests {IntDays} days, {IntOther}.', 'It hums.'], ['ja', '{IntDays}日休む。{IntOther}', 'うなる。']] as const)
				d[`localization/${locale}`]!.push(...['IntRest', 'IntHum'].map((id, i) => ({ dataset: 'glossary', id, field: 'text', key: id, text: words[i] })));
		});
	const said = (p: WebProjection | null, id: string, locale: string) =>
		(itemOf(p, id).said ?? []).map((l) => (l.state === 'resolved' ? p!.labels.find((x) => x.label === l.label && x.locale === locale)?.text : l.state));
	it('has the number of that very thing in every language, and another gap stays one', async () => {
		const { report, projection: p } = await rest(texts(['IntRest', [['IntDays', 6]]]), texts(['IntRest', [['IntDays', 14]]]));
		expect(report.status, JSON.stringify(report.issues)).toBe('accepted');
		expect(report.issues.map((i) => i.code)).not.toContain('unknown_field');
		expect([said(p, '11', 'en'), said(p, '12', 'en')]).toEqual([[expect.stringMatching(/^It rests 6 days, /)], [expect.stringMatching(/^It rests 14 days, /)]]);
		expect(said(p, '11', 'ja')[0]).toMatch(/^6日休む。/);
		expect(JSON.stringify(p)).not.toMatch(/IntDays|IntOther|IntRest/);
		expect(() => assertPublic(p!)).not.toThrow();
	});
	it('is not said a second time without it', async () => {
		const { projection: p } = await rest(texts(['IntRest', [['IntDays', 6]]]));
		const words = itemOf(p, '11').inspectTexts!.map((l) => (l.state === 'resolved' ? p!.labels.find((x) => x.label === l.label && x.locale === 'en')?.text : l.state));
		expect(words).toEqual(['It hums.']);
	});
	it('is left out if it only counts to nothing, and kept if one number is more', async () => {
		expect(said((await rest(texts(['IntRest', [['IntDays', 0]]]))).projection, '11', 'en')).toEqual([]);
		expect(said((await rest(texts(['IntRest', [['IntDays', 0], ['IntOther', 2]]]))).projection, '11', 'en')).toEqual(['It rests 0 days, 2.']);
	});
	it('is absent where the export says nothing, and what one reads there stays', async () => {
		const { projection: p } = await rest(undefined);
		expect(itemOf(p, '11')).not.toHaveProperty('said');
		expect(itemOf(p, '11').inspectTexts).toHaveLength(2);
	});
	it('is not taken without a number', async () => {
		expect((await rest(texts(['IntRest', []]))).report.status).not.toBe('accepted');
	});
});
