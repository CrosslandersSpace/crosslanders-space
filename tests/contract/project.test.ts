import { describe, expect, it } from 'vitest';
import type { EntityType, WebEntity, WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { plainText, textProblem } from '../../tools/importer/project.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

async function load(change: (f: Fixture) => void = () => {}) {
	const f = fixture();
	change(f);
	return withPackage(f, (root) => importPackage(root));
}
async function accepted(change?: (f: Fixture) => void): Promise<WebProjection> {
	const { report, projection } = await load(change);
	expect(report.issues.filter((i) => i.level !== 'warning')).toEqual([]);
	return projection!;
}
function get<T extends EntityType>(p: WebProjection, type: T, id: string) {
	return p.entities.find((e) => e.type === type && e.id === id) as Extract<WebEntity, { type: T }>;
}
const ref = (type: EntityType, id: string) => ({ state: 'resolved', ref: { type, id } });

describe('references', () => {
	it('keep the stated reference state and only give a resolved one an ID', async () => {
		const level = get(await accepted(), 'progression', '51').levels[1]!;
		expect(level.unlocks).toEqual([ref('item', '12'), { state: 'unavailable' }, { state: 'unresolved' }]);
		expect(level.quests).toEqual([ref('quest', '31')]);
	});

	it('without a stated state follow from the ID and the package', async () => {
		const p = await accepted();
		const lamp = get(p, 'item', '12');
		expect(lamp.acquisition.map((a) => a.via)).toEqual([ref('character', '21'), { state: 'unavailable' }]);
		const quest = get(p, 'quest', '31');
		expect(quest.giver).toEqual({ state: 'unresolved' });
		expect(get(p, 'quest', '32').giver).toEqual({ state: 'not_given' });
		expect(quest.objectives.map((o) => o.target)).toEqual([
			ref('item', '12'),
			{ state: 'unresolved' },
			{ state: 'not_given' }
		]);
		expect(p.shops[0]!.merchant).toEqual({ state: 'unresolved' });
	});

	it('never keep an ID that came with an unresolved state', async () => {
		const p = await accepted((f) => (f.datasets.progressions![0]!.levels[1].unlock_refs[1].item_id = 12));
		expect(get(p, 'progression', '51').levels[1]!.unlocks[1]).toEqual({ state: 'unavailable' });
	});

	it.each([
		['is not in the package', 997, 'resolved_reference_is_missing'],
		['has no ID', null, 'resolved_reference_is_missing'],
		['is another type', 31, 'reference_to_wrong_type']
	])('are rejected when "resolved" %s', async (_name, id, code) => {
		const { report } = await load((f) => (f.datasets.collections![0]!.items[0].item_id = id));
		expect(report.status).toBe('rejected');
		expect(report.issues[0]!.code).toBe(code);
	});

	it('do not attach a progression that names another character', async () => {
		const p = await accepted((f) => (f.datasets.characters![1]!.progressions = ['int_progression']));
		expect(get(p, 'character', '22').progressions).toEqual([]);
	});
});

describe('quantities', () => {
	it('that are missing stay unknown and never become 1', async () => {
		const p = await accepted();
		expect(get(p, 'collection', '61').rewards!.map((r) => r.quantity)).toEqual([
			{ state: 'given', value: 5 },
			{ state: 'not_given' },
			{ state: 'not_given' }
		]);
		expect(get(p, 'item', '12').acquisition[0]!.quantity).toEqual({ state: 'not_given' });
		expect(p.shops[0]!.stock[0]!.quantity).toEqual({ state: 'not_given' });
		expect(get(p, 'recipe', '41').outputQuantity).toEqual({ state: 'not_given' });
	});

	it('distinguish unknown points from zero', async () => {
		const levels = get(await accepted(), 'progression', '51').levels;
		expect(levels.map((l) => l.points)).toEqual([{ state: 'not_given' }, { state: 'given', value: 0 }]);
	});

	it.each([
		[null, 'given'],
		[1, 'not_given']
	])('of %s cannot be stated as %s', async (quantity, state) => {
		const { report } = await load((f) =>
			Object.assign(f.datasets.collections![0]!.rewards[0], { quantity, quantity_state: state })
		);
		expect(report.issues[0]!.code).toBe('quantity_contradicts_its_state');
	});
});

describe('conditions', () => {
	it('separate one item, a choice and a condition', async () => {
		const amount = { state: 'given', value: 2 };
		expect(get(await accepted(), 'item', '12').acquisition[0]!.costs).toEqual([
			{ kind: 'target', target: ref('item', '11'), conditional: false, quantity: amount },
			{ kind: 'choice', options: 2, quantity: amount },
			{ kind: 'condition', quantity: amount }
		]);
	});

	it('keep missing gift information apart from an empty preference', async () => {
		const p = await accepted();
		expect(get(p, 'character', '22').gifts).toBeNull();
		expect(get(p, 'character', '21').gifts).toEqual([
			{ preference: 'favorite', direct: [ref('item', '12')], candidates: [ref('item', '12')], conditional: false },
			{ preference: 'like', direct: [], candidates: [ref('item', '11'), { state: 'unavailable' }], conditional: true },
			{ preference: 'dislike', direct: [], candidates: [], conditional: false }
		]);
	});

	it('of completion say nothing where the export says nothing', async () => {
		const p = await accepted();
		expect(get(p, 'quest', '31').completionRequires).toHaveLength(1);
		expect(get(p, 'quest', '32').completionRequires).toBeNull();
	});
});

describe('internal names', () => {
	it('are nowhere in the projection', async () => {
		const json = JSON.stringify(await accepted());
		expect(json).not.toMatch(/int[A-Z_]|Int[A-Z_]|unlock_secret/);
		// The older fields with internal names have no counterpart.
		expect(json).not.toContain('IntQuest');
		expect(json).not.toContain('"unlock"');
	});

	it('stop the import if a later change lets one through', async () => {
		const p = await accepted();
		get(p, 'item', '12').id = 'int_lamp';
		expect(() => assertPublic(p)).toThrow('internal_text_in_projection');
	});

	it('are replaced by the public owner of a text', async () => {
		const en = (await accepted()).texts.filter((t) => t.locale === 'en');
		const quest = { type: 'quest', id: '31' };
		expect(en).toContainEqual({ ref: quest, part: { kind: 'objective', position: 0 }, field: 'hint', locale: 'en', text: 'Bring a lamp' });
		expect(en).toContainEqual({ ref: { type: 'progression', id: '51' }, part: { kind: 'level', position: 2 }, field: 'title', locale: 'en', text: 'Good neighbour' });
		expect(en).toContainEqual({ ref: { type: 'item', id: '12' }, part: { kind: 'classification', position: 0 }, field: 'label', locale: 'en', text: 'Common' });
		expect(en.map((t) => t.text)).not.toContain('Term');
	});

	it('are withheld when they stand in for a text', async () => {
		const { report, projection } = await load((f) => (f.datasets['localization/en']![0]!.text = 'int_pebble'));
		expect(report.withheldTexts.looks_like_internal_name).toBe(1);
		expect(projection!.texts.some((t) => t.text === 'int_pebble')).toBe(false);
	});

	it('are not repeated in error reports', async () => {
		const { report } = await load((f) => (f.datasets.items![1]!.max_stack = 'int_secret_value'));
		expect(report.status).toBe('rejected');
		expect(JSON.stringify(report)).not.toContain('int_secret_value');
	});
});

describe('texts', () => {
	it('lose game markup and keep their words', () => {
		expect(plainText('A <I>bright</> <B>lamp</> <Image.Star />')).toBe('A bright lamp');
		expect(plainText('3 < 5')).toBe('3 < 5');
	});
	it.each([
		['', 'empty'],
		['[TEMP] later', 'marked_unfinished'],
		['Talk to {someName}', 'unfilled_placeholder'],
		['Sit_Chair_01', 'looks_like_internal_name'],
		['Lamp', null]
	])('%j → %s', (text, problem) => expect(textProblem(text)).toBe(problem));
});
