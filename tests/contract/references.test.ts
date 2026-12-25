import { describe, expect, it } from 'vitest';
import type { EntityType, WebEntity, WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage, withReferences, type Fixture } from '../fixtures/package.ts';

async function load(change: (f: Fixture) => void = () => {}) {
	const f = fixture();
	withReferences(f);
	change(f);
	return withPackage(f, (root) => importPackage(root));
}
async function accepted(change?: (f: Fixture) => void): Promise<WebProjection> {
	const { report, projection } = await load(change);
	expect(report.issues.map((i) => i.code)).toEqual(
		expect.not.arrayContaining(['unknown_field', 'unknown_value'])
	);
	expect(report.status).toBe('accepted');
	return projection!;
}
function get<T extends EntityType>(p: WebProjection, type: T, id: string) {
	return p.entities.find((e) => e.type === type && e.id === id) as Extract<WebEntity, { type: T }>;
}
const label = (p: WebProjection) => {
	const found = p.labels.find((l) => l.text === 'Common')!.label;
	return { state: 'resolved', label: found };
};
const item = (id: string) => ({ state: 'resolved', ref: { type: 'item', id } });

describe('conditions', () => {
	it('carry labels by role and the published matches', async () => {
		const p = await accepted();
		expect(get(p, 'item', '12').acquisition[0]!.costs![2]).toEqual({
			kind: 'condition',
			tags: [
				{ role: 'any', ...label(p) },
				{ role: 'no', state: 'no_text' }
			],
			matches: [item('11')],
			quantity: { state: 'given', value: 2 }
		});
	});

	it('distinguish no published match from matches that are not given', async () => {
		const costs = (p: WebProjection) => get(p, 'item', '12').acquisition[0]!.costs![2];
		const empty = await accepted((f) => (f.datasets.items![1]!.acquisition[0].costs[2].matches = []));
		expect(costs(empty)).toMatchObject({ matches: [] });
		const { projection } = await withPackage(fixture(), (root) => importPackage(root));
		expect(costs(projection!)).toMatchObject({ kind: 'condition', tags: null, matches: null });
	});

	it('are the same label wherever the same tag occurs', async () => {
		const p = await accepted();
		expect(get(p, 'item', '12').classification[0]!.label).toEqual(label(p));
		expect(p.labels.filter((l) => l.locale === 'ja')).toHaveLength(1);
	});

	const reject: [string, string, (f: Fixture) => void][] = [
		['lose a part', 'tag_references_do_not_match_tags', (f) => f.datasets.items![1]!.acquisition[0].costs[2].tag_refs.pop()],
		['match an item that is not published', 'resolved_reference_is_missing', (f) => f.datasets.items![1]!.acquisition[0].costs[2].matches.push(998)],
		['refer to a label without a text', 'resolved_reference_is_missing', (f) => (f.datasets.items![1]!.acquisition[0].costs[2].tag_refs[0].tag = 'int_other')]
	];
	it.each(reject)('are rejected when they %s', async (_name, code, change) => {
		const { report } = await load(change);
		expect(report.issues[0]).toMatchObject({ level: 'rejected', code });
	});
});

describe('quests', () => {
	it('keep what is unknown, not read, not given and none apart', async () => {
		const p = await accepted();
		expect(get(p, 'quest', '31')).toMatchObject({
			acceptCondition: 'not_read',
			repeatRule: 'unknown',
			errandGroup: label(p)
		});
		expect(get(p, 'quest', '32')).toMatchObject({ acceptCondition: 'unknown', errandGroup: null });
		const { projection } = await withPackage(fixture(), (root) => importPackage(root));
		expect(get(projection!, 'quest', '31')).toMatchObject({
			acceptCondition: 'not_given',
			repeatRule: 'not_given',
			errandGroup: { state: 'not_given' }
		});
	});

	it('name objective kinds in our words and an unnamed code as unknown', async () => {
		const objectives = get(await accepted(), 'quest', '31').objectives;
		expect(objectives.map((o) => o.kind)).toEqual(['deliver', 'unknown', 'talk']);
		expect(objectives.map((o) => o.targetMatches)).toEqual([null, [], null]);
		expect(objectives[1]!.targetTags).toHaveLength(1);
	});

	it('keep every state of a hint argument', async () => {
		const p = await accepted();
		const objectives = get(p, 'quest', '31').objectives;
		expect(objectives[0]!.hintArgs).toEqual([
			{ ...item('12'), basis: 'inferred' },
			{ ...label(p), basis: 'inferred' }
		]);
		expect(objectives[1]!.hintArgs!.map((a) => a.state)).toEqual([
			'several',
			'no_text',
			'unavailable',
			'unresolved',
			'not_given',
			'unknown'
		]);
		expect(objectives[2]!.hintArgs).toBeNull();
	});

	it.each([['said'], ['not said'], ['null']])('mark hint arguments as inferred when it is %s', async (how) => {
		const p = await accepted((f) => {
			for (const a of f.datasets.quests![0]!.objectives[0].hint_args)
				if (how !== 'not said') a.basis = how === 'said' ? 'inferred' : null;
		});
		const args = get(p, 'quest', '31').objectives[0]!.hintArgs!;
		expect(args.map((a) => 'basis' in a && a.basis)).toEqual(['inferred', 'inferred']);
	});

	it('hold a claim that an argument is confirmed', async () => {
		const { report } = await load((f) => (f.datasets.quests![0]!.objectives[0].hint_args[0].basis = 'confirmed'));
		expect(report.status).toBe('held');
	});

	it('hold a state nobody defined', async () => {
		const { report } = await load((f) => (f.datasets.quests![0]!.objectives[1].hint_args[0].reference_state = 'maybe'));
		expect(report.status).toBe('held');
	});
});

describe('hints with gaps', () => {
	it('are templates by position, never texts', async () => {
		const p = await accepted();
		const of = (locale: string, position: number) =>
			p.templates.find((t) => t.locale === locale && t.part!.position === position)!.segments;
		expect(of('en', 0)).toEqual(['Bring ', 0, ' of the ', 1, ' sort']);
		expect(of('ja', 0)).toEqual([1, 'の', 0, 'を届ける']);
		expect(p.texts.some((t) => t.field === 'hint')).toBe(false);
	});

	it('of an older package have gaps nothing is known about', async () => {
		const f = fixture();
		f.datasets['localization/en']![4]!.text = 'Bring {thingName}';
		const { report, projection } = await withPackage(f, (root) => importPackage(root));
		expect(report.status).toBe('accepted');
		expect(projection!.templates[0]!.segments).toEqual(['Bring ', null]);
	});

	it('report a gap that has no argument', async () => {
		const { report } = await load((f) => (f.datasets.quests![0]!.objectives[0].hint_args.length = 1));
		expect(report.issues.map((i) => i.code)).toContain('gap_without_argument');
	});

	it('cannot pass the guard as a finished text', async () => {
		const p = await accepted();
		p.texts[0]!.text = 'Bring {thingName}';
		expect(() => assertPublic(p)).toThrow('invalid_text_row');
	});
});

it('recipe output follows its state', async () => {
	const output = async (value: number | null, state: string) => {
		const { report, projection } = await load((f) =>
			Object.assign(f.datasets.recipes![0]!, { output_quantity: value, output_quantity_state: state })
		);
		return projection ? get(projection, 'recipe', '41').outputQuantity : report.issues[0]!.code;
	};
	expect(await output(null, 'not_given')).toEqual({ state: 'not_given' });
	expect(await output(3, 'given')).toEqual({ state: 'given', value: 3 });
	expect(await output(null, 'given')).toBe('quantity_contradicts_its_state');
	expect(await output(1, 'not_given')).toBe('quantity_contradicts_its_state');
});

it('no internal name is in the projection', async () => {
	const json = JSON.stringify(await accepted());
	expect(json).not.toMatch(/\bint_|\bInt[A-Z]|unlock_secret|thingName|kindName|gap[a-f]/);
});
