import { describe, expect, it } from 'vitest';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import type { EntityType, WebEntity, WebProjection } from '../../src/lib/contracts/web.ts';
import { holdersIn } from '../../src/lib/server/read-model/outline.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage, withReferences, withValues, type Fixture } from '../fixtures/package.ts';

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

describe('values of objectives', () => {
	const load = (change: (f: Fixture) => void = () => {}) => {
		const f = fixture();
		withValues(f);
		change(f);
		return withPackage(f, (root) => importPackage(root));
	};
	const goals = async () => {
		const { report, projection } = await load();
		expect(report.status).toBe('accepted');
		expect(report.issues.map((i) => i.code)).toEqual(expect.not.arrayContaining(['unknown_field', 'unknown_value']));
		assertPublic(projection!);
		return { projection: projection!, objectives: get(projection!, 'quest', '32').objectives };
	};
	const given = (value: number) => ({ state: 'given', value });

	it('put numbers into a hint, inferred, and keep an unknown unit apart', async () => {
		const { projection, objectives } = await goals();
		expect(objectives[0]!.hintArgs).toEqual([
			{ state: 'resolved', basis: 'inferred', value: 25, unit: 'not_applicable' },
			{ state: 'resolved', basis: 'inferred', value: 350, unit: 'unknown' }
		]);
		expect(projection.templates.find((t) => t.ref.id === '32')!.segments).toEqual(['Gather ', 0, ' heavier than ', 1]);
	});

	it('keep every state, relation and subject', async () => {
		const { projection, objectives } = await goals();
		const [stat, serenade, photo, offering] = objectives;
		const whole = { subject: null };
		expect(stat).toMatchObject({
			things: [{ slot: 'place', ...whole, relation: 'is', target: { state: 'unresolved' } }],
			numbers: [
				{ slot: 'quantity', ...whole, quantity: given(25), unit: 'not_applicable' },
				{ slot: 'quality', ...whole, quantity: given(350), unit: 'unknown' }
			]
		});
		expect(serenade!.things).toEqual([
			{ slot: 'counterpart', ...whole, relation: 'is', target: { state: 'resolved', ref: { type: 'character', id: '21' } } },
			{ slot: 'song', ...whole, relation: 'one_of', target: item('11') },
			{ slot: 'song', ...whole, relation: 'one_of', target: { state: 'unavailable' } },
			{ slot: 'emote', ...whole, relation: 'all', label: label(projection) }
		]);
		expect(photo!.things).toEqual([
			{ slot: 'subject', subject: 0, relation: 'is', target: { state: 'no_text' } },
			{ slot: 'subject', subject: 1, relation: 'any', label: { state: 'no_text' } },
			{ slot: 'subject', subject: 1, relation: 'no', label: { state: 'unavailable' } },
			{ slot: 'subject', subject: 1, relation: 'no', label: { state: 'unresolved' } }
		]);
		expect(photo!.numbers!.map((n) => n.quantity)).toEqual([{ state: 'not_given' }, given(2)]);
		expect(offering).toMatchObject({ things: [], numbers: [] });
		expect(JSON.stringify(projection)).not.toMatch(/int_|IntKey/);
	});

	it('say what is used, dyed and where, and how many players', async () => {
		const { projection, objectives } = await goals();
		const alone = { subject: null, relation: 'is' };
		const tag = label(projection);
		expect(objectives.slice(4).map((o) => [o.kind, o.things, o.numbers])).toEqual([
			['dye', [{ slot: 'dye', subject: null, relation: 'any', label: tag }, { slot: 'station', ...alone, target: item('12') }], []],
			['minigame', [{ slot: 'object', ...alone, target: { state: 'unresolved' } }], []],
			['special_condition', [], [{ slot: 'players', subject: null, quantity: given(5), unit: 'not_applicable' }]],
			['interact', [{ slot: 'item', ...alone, target: item('12') }], [{ slot: 'quantity', subject: null, quantity: given(3), unit: 'not_applicable' }]],
			['statistic', [{ slot: 'use', subject: null, relation: 'one_of', target: item('11') }, { slot: 'use', subject: null, relation: 'all', label: tag }], []],
			['contribute', [{ slot: 'sink', subject: null, relation: 'no', label: tag }], []],
			['event', [{ slot: 'event_subject', ...alone, target: { state: 'unavailable' } }], []]
		]);
	});
	const entry = (how: string, item_id: number | null, by: string, reference_state = 'resolved', ...more: string[]) =>
		({ how, item_id, reference_state, state: 'confirmed_source', reasons: [by, ...more] });
	const withNamed = (...all: unknown[]) => (f: Fixture) => void (f.datasets.quests![1]!.objectives[0].named_items = all);
	it('name items beside their target, each in its own way', async () => {
		const { report, projection } = await load(
			withNamed(
				entry('counterpart', 12, 'item_named_by_the_objective'),
				entry('counterpart', null, 'item_named_by_the_objective', 'unresolved', 'item_without_crosslanders_id'),
				entry('handed_out', 11, 'item_named_by_reward_entry'),
				entry('handed_out', 12, 'item_meets_tag_condition_of_reward_entry'),
				entry('handed_out', null, 'item_named_by_reward_entry', 'unavailable', 'item_not_published')
			)
		);
		expect(report.issues.filter((i) => i.level !== 'warning')).toEqual([]);
		expect(report.issues.map((i) => i.code)).not.toContain('unknown_field');
		assertPublic(projection!);
		const { objectives } = get(projection!, 'quest', '32');
		expect(objectives[0]!.named).toEqual([
			{ as: 'counterpart', target: item('12') },
			{ as: 'counterpart', target: { state: 'unresolved' } },
			{ as: 'handed_out', target: item('11') },
			{ as: 'handed_out', target: item('12'), listed: true },
			{ as: 'handed_out', target: { state: 'unavailable' } }
		]);
		// Nothing to say is no list.
		for (const o of objectives.slice(1)) expect(o).not.toHaveProperty('named');
	});
	it.each<[string, string, string, ReturnType<typeof entry>]>([
		['a new way', 'held', 'unknown_value', entry('lent', 12, 'item_named_by_the_objective')],
		['a new reason', 'held', 'unknown_value', entry('counterpart', 12, 'item_named_by_the_objective', 'resolved', 'item_guessed')],
		['another state', 'held', 'unknown_value', { ...entry('counterpart', 12, 'item_named_by_the_objective'), state: 'candidate' }],
		['an ID that is not resolved', 'rejected', 'reference_contradicts_its_state', entry('counterpart', 12, 'item_named_by_the_objective', 'unresolved', 'item_without_crosslanders_id')],
		['a state without its reason', 'rejected', 'reference_contradicts_its_state', entry('counterpart', null, 'item_named_by_the_objective', 'unresolved')],
		['an item that is not there', 'rejected', 'resolved_reference_is_missing', entry('counterpart', 9999, 'item_named_by_the_objective')],
		['a way that its reason does not have', 'rejected', 'value_contradicts_its_state', entry('counterpart', 12, 'item_named_by_reward_entry')]
	])('do not let %s of a named item pass', async (_, status, code, wrong) => {
		const { report } = await load(withNamed(wrong));
		expect(report.issues.map((i) => i.code)).toContain(code);
		expect(report.status).toBe(status);
	});
	it.each<[string, string, string, (goals: Fixture['datasets'][string]) => void]>([
		['a new slot', 'held', 'unknown_value', (o) => (o[4]!.value_targets[0].slot = 'colour')],
		['a new kind of number', 'held', 'unknown_value', (o) => (o[6]!.value_numbers[0].slot = 'minutes')],
		['a known thing of a minigame', 'held', 'unknown_value', (o) => Object.assign(o[5]!.value_targets[0], { reference_state: 'resolved', ref: { dataset: 'items', id: 11, field: 'name' } })],
		['a choice of things of a minigame', 'held', 'unknown_value', (o) => (o[5]!.value_targets[0].relation = 'one_of')],
		['a unit of players', 'held', 'unknown_value', (o) => (o[6]!.value_numbers[0].unit_state = 'unknown')],
		['a number of players that is not stated', 'rejected', 'invalid_field', (o) => Object.assign(o[6]!.value_numbers[0], { state: 'not_given', value: null })],
		['players of a photo', 'rejected', 'invalid_field', (o) => (o[6]!.value_numbers[0].subject = 0)]
	])('do not let %s pass', async (_, status, code, change) => {
		const { report } = await load((f) => change(f.datasets.quests![1]!.objectives));
		expect(report.status).toBe(status);
		expect(report.issues.map((i) => i.code)).toContain(code);
	});
	it('find a quest by what it names itself, never by a tag that it asks for', async () => {
		const { projection } = await goals();
		// 12: the station of a dyeing and the item of an interaction. The tags beside them list nothing that meets them.
		for (const id of ['11', '12']) expect(holdersIn('quest_goal', [id], projection)).toContainEqual({ id: '32', named: true });
		expect(referencesOf(projection.entities).filter((r) => r.kind === 'quest' && r.from.id === '32').map((r) => r.to.id)).toEqual(expect.arrayContaining(['11', '12', '21']));
	});

	it('say which thing or label it is that has no text', async () => {
		const f = fixture();
		withValues(f);
		const [thing, tag] = f.datasets.quests![1]!.objectives[2].value_targets;
		thing.target_ref = { dataset: 'characters', id: 21 };
		tag.target_ref = { dataset: 'tags', id: 'int_nameless' };
		const { projection } = await withPackage(f, (root) => importPackage(root));
		const { things } = get(projection!, 'quest', String(f.datasets.quests![1]!.id)).objectives[2]!;
		expect(things!.slice(0, 2)).toMatchObject([
			{ target: { state: 'resolved', ref: { type: 'character', id: '21' } } },
			{ label: { state: 'no_text', label: expect.any(Number) } }
		]);
		expect(JSON.stringify(projection)).not.toMatch(/int_/);
	});

	it('come out as often as they go in, and in their order, even twice the same', async () => {
		const f = fixture();
		withValues(f);
		const song = f.datasets.quests![1]!.objectives[1].value_targets;
		song.push({ ...song[1] });
		const { projection } = await withPackage(f, (root) => importPackage(root));
		let entries = 0;
		for (const quest of f.datasets.quests!) {
			const { objectives } = get(projection!, 'quest', String(quest.id));
			expect(objectives).toHaveLength(quest.objectives.length);
			for (const [i, o] of quest.objectives.entries()) {
				const { things, numbers } = objectives[i]!;
				expect(things!.map((t) => [t.slot, t.subject, t.relation, ('label' in t ? t.label : t.target).state])).toEqual(
					o.value_targets.map((t: Record<string, unknown>) => [t.slot, t.subject, t.relation, t.reference_state])
				);
				expect(numbers!.map((n) => [n.slot, n.subject, n.quantity.state, n.unit])).toEqual(
					o.value_numbers.map((n: Record<string, unknown>) => [n.slot, n.subject, n.state, n.unit_state])
				);
				entries += things!.length + numbers!.length;
			}
		}
		expect(entries).toBe(24);
	});

	it('are null, not empty, for a package without the fields', async () => {
		for (const o of get(await accepted(), 'quest', '31').objectives) expect(o).toMatchObject({ things: null, numbers: null });
	});

	const goal = (f: Fixture, n: number) => f.datasets.quests![1]!.objectives[n];
	const reject: [string, string, (f: Fixture) => void][] = [
		['an argument with neither text nor number', 'resolved_reference_is_missing', (f) => {
			delete goal(f, 0).hint_args[0].value;
			delete goal(f, 0).hint_args[0].unit_state;
		}],
		['a number without its unit state', 'number_contradicts_its_state', (f) => delete goal(f, 0).hint_args[0].unit_state],
		['a unit state without a number', 'number_contradicts_its_state', (f) => delete goal(f, 0).hint_args[0].value],
		['a number with a text', 'number_contradicts_its_state', (f) => (goal(f, 0).hint_args[0].ref = { dataset: 'items', id: 11, field: 'name' })],
		['a number that is not resolved', 'number_contradicts_its_state', (f) => (goal(f, 0).hint_args[0].reference_state = 'unknown')],
		['a number that is null', 'invalid_field', (f) => (goal(f, 0).hint_args[0].value = null)],
		['a fraction', 'invalid_field', (f) => (goal(f, 0).hint_args[0].value = 2.5)],
		['a resolved value without a text', 'reference_contradicts_its_state', (f) => (goal(f, 1).value_targets[0].ref = null)],
		['an unavailable value with a text', 'reference_contradicts_its_state', (f) => (goal(f, 1).value_targets[0].reference_state = 'unavailable')],
		['a value that is not in the package', 'resolved_reference_is_missing', (f) => (goal(f, 1).value_targets[0].ref.id = 998)],
		['a tag as a thing', 'reference_to_wrong_type', (f) => (goal(f, 1).value_targets[3].relation = 'is')],
		['a thing as a tag', 'reference_to_wrong_type', (f) => (goal(f, 1).value_targets[0].relation = 'any')],
		['a photo subject without its number', 'subject_contradicts_its_slot', (f) => (goal(f, 2).value_targets[0].subject = null)],
		['a subject outside of a photo', 'subject_contradicts_its_slot', (f) => (goal(f, 1).value_targets[0].subject = 0)],
		['a given quantity without a number', 'quantity_contradicts_its_state', (f) => (goal(f, 2).value_numbers[1].value = null)],
		['a number that is not given', 'quantity_contradicts_its_state', (f) => (goal(f, 2).value_numbers[0].value = 1)]
	];
	it.each(reject)('reject %s', async (_name, code, change) => {
		const { report } = await load(change);
		expect(report.issues[0]).toMatchObject({ level: 'rejected', code });
	});

	it.each([
		['slot', (f: Fixture) => (goal(f, 1).value_targets[0].slot = 'moon')],
		['relation', (f: Fixture) => (goal(f, 1).value_targets[0].relation = 'near')],
		['unit', (f: Fixture) => (goal(f, 0).value_numbers[1].unit_state = 'kilograms')],
		['state', (f: Fixture) => (goal(f, 1).value_targets[2].reference_state = 'maybe')]
	])('hold a %s nobody defined', async (_name, change) => {
		expect((await load(change)).report.status).toBe('held');
	});
});
