import { describe, expect, it } from 'vitest';
import type { EntityType, WebEntity, WebProjection } from '../../src/lib/contracts/web.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { digest, textProblem } from '../../tools/importer/project.ts';
import { fixture, withPackage, withStates, type Fixture } from '../fixtures/package.ts';

async function load(change: (f: Fixture) => void = () => {}) {
	const f = fixture();
	withStates(f);
	change(f);
	return withPackage(f, (root) => importPackage(root));
}
async function accepted(change?: (f: Fixture) => void): Promise<WebProjection> {
	const { report, projection } = await load(change);
	expect(report.issues.map((i) => i.code)).not.toContain('unknown_field');
	expect(report.status).toBe('accepted');
	return projection!;
}
function get<T extends EntityType>(p: WebProjection, type: T, id: string) {
	return p.entities.find((e) => e.type === type && e.id === id) as Extract<WebEntity, { type: T }>;
}
const item = (id: string) => ({ state: 'resolved', ref: { type: 'item', id } });
const lampOf = (f: Fixture) => f.datasets.items![1]!;
const objective = (f: Fixture, i: number) => f.datasets.quests![0]!.objectives[i];

describe('stated references', () => {
	it('list the things of a choice', async () => {
		const [buy, quest] = get(await accepted(), 'item', '12').acquisition;
		expect(buy!.costs![1]).toMatchObject({
			kind: 'choice',
			options: 2,
			items: [item('11'), { state: 'unavailable' }]
		});
		expect(quest!.via).toEqual({ state: 'unavailable' });
	});

	it('lead to a thing without any text if they have its ID', async () => {
		const second = async (item_id: number | null) => {
			const p = await accepted((f) => {
				Object.assign(lampOf(f).acquisition[0].costs[1].item_refs[1], { reference_state: 'no_text', item_id });
			});
			const [, cost] = get(p, 'item', '12').acquisition[0]!.costs!;
			return cost?.kind === 'choice' ? cost.items![1] : null;
		};
		expect(await second(null)).toEqual({ state: 'unresolved' });
		expect(await second(12)).toEqual(item('12'));
		expect(await second(999_999)).toEqual({ state: 'unavailable' });
	});

	it('say which thing or label it is that has no text, without its internal name', async () => {
		const tagOf = (id: string) => ({ target_ref: { dataset: 'tags', id } });
		const p = await accepted((f) => {
			const { acquisition } = lampOf(f);
			Object.assign(acquisition[0].costs[2].tag_refs[1], tagOf('int_nameless'));
			Object.assign(acquisition[0].costs[1].item_refs[1], { reference_state: 'no_text', item_id: null, target_ref: { dataset: 'items', id: 12 } });
			lampOf(f).classification.push({ kind: 'series', group: 'int_group', tag: 'int_nameless', name_key: null });
		});
		const lamp = get(p, 'item', '12');
		const [, choice, condition] = lamp.acquisition[0]!.costs!;
		expect(choice).toMatchObject({ items: [item('11'), item('12')] });
		const nameless = { state: 'no_text', label: expect.any(Number) };
		expect(condition).toMatchObject({ tags: [{ state: 'resolved' }, { role: 'no', ...nameless }] });
		// The same label has the same number everywhere.
		const { label } = (condition as { tags: { label: number }[] }).tags[1]!;
		expect(lamp.classification.at(-1)!.label).toEqual({ state: 'no_text', label });
		expect(p.labels.some((l) => l.label === label)).toBe(false);
		expect(JSON.stringify(p)).not.toMatch(/int_|target_ref/);
	});

	it('cannot say it in another state', async () => {
		const { report } = await load((f) => {
			lampOf(f).acquisition[0].costs[2].tag_refs[0].target_ref = { dataset: 'tags', id: 'int_tag' };
		});
		expect(report.status).toBe('rejected');
	});

	it('carry the condition of a reward and of a gift', async () => {
		const p = await accepted();
		expect(get(p, 'quest', '31').rewards[0]![1]).toMatchObject({
			kind: 'condition',
			tags: [{ role: 'any', state: 'resolved' }],
			matches: [item('11')]
		});
		expect(get(p, 'character', '21').gifts!.find((g) => g.preference === 'like')).toMatchObject({
			tags: [{ role: 'any', state: 'resolved' }],
			candidates: [item('11')]
		});
	});

	it('carry the condition to accept a gift, apart from what is liked', async () => {
		const p = await accepted();
		expect(get(p, 'character', '21').giftAccept).toEqual({
			direct: [],
			conditional: true,
			tags: [{ role: 'any', state: 'resolved', label: expect.any(Number) }, { role: 'any', state: 'no_text' }]
		});
		expect(get(p, 'character', '22').giftAccept).toBeNull();
		// An older package has the condition, but no words for it.
		const older = await accepted((f) => delete f.datasets.characters![0]!.gifts.accept.tag_refs);
		expect(get(older, 'character', '21').giftAccept).toEqual({ direct: [], conditional: true, tags: null });
		// Leaving out a part would widen the condition.
		const { report } = await load((f) => f.datasets.characters![0]!.gifts.accept.tag_refs.pop());
		expect(report.issues[0]!.code).toBe('tag_references_do_not_match_tags');
	});

	it('do not use matches of a reward that name something outside the package', async () => {
		const p = await accepted((f) => f.datasets.reward_tables![0]!.entries[1].matches.push(998));
		expect(get(p, 'quest', '31').rewards[0]![1]).toMatchObject({ kind: 'condition', matches: null });
	});

	const reject: [string, string, (f: Fixture) => void][] = [
		['a choice with a missing part', 'item_references_do_not_match_items', (f) => lampOf(f).acquisition[0].costs[1].item_refs.pop()],
		['an ID beside another state', 'reference_contradicts_its_state', (f) => (lampOf(f).acquisition[0].costs[0].item_reference_state = 'unavailable')],
		['resolved without an ID', 'reference_contradicts_its_state', (f) => (lampOf(f).acquisition[1].via_reference_state = 'resolved')],
		['resolved outside the package', 'resolved_reference_is_missing', (f) => (objective(f, 0).target_item_id = 998)],
		['an empty list called published', 'matches_contradict_their_state', (f) => (objective(f, 1).target_match_state = 'published')],
		['a full list called not published', 'matches_contradict_their_state', (f) => objective(f, 1).target_matches.push(11)]
	];
	it.each(reject)('are rejected: %s', async (_name, code, change) => {
		const { report } = await load(change);
		expect(report.issues[0]).toMatchObject({ level: 'rejected', code });
	});
});

it('the reason for an empty list of matches does not reach the projection', async () => {
	const of = (state: string) =>
		accepted((f) => (objective(f, 1).target_match_state = state)).then((p) => JSON.stringify(p));
	expect(await of('not_published')).toBe(await of('nothing_in_config'));
	expect(await of('not_published')).not.toMatch(/not_published|nothing_in_config/);
});

describe('a text with a state', () => {
	const mark = (f: Fixture, state: string, locale = 'en') =>
		Object.assign(f.datasets[`localization/${locale}`]![1]!, {
			text: 'Quite Ordinary Words',
			text_state: state,
			text_state_reason: 'marker',
			text_state_evidence: 'Quite'
		});
	it.each(['unfinished', 'internal_text', 'internal_name'])('%s is not shown', async (state) => {
		const { report, projection } = await load((f) => void mark(f, state));
		expect(report.status).toBe('accepted');
		expect(JSON.stringify(projection)).not.toContain('Quite');
		// Another language keeps its own text, unless the English marker makes the whole key unfinished.
		const names = projection!.texts.filter((t) => t.ref.id === '12' && t.field === 'name');
		expect(names.map((t) => t.locale)).toEqual(state === 'unfinished' ? [] : ['ja']);
	});
	it('is withheld as a hint and as a label too', async () => {
		const p = await accepted((f) => {
			for (const t of f.datasets['localization/en']!)
				if (t.dataset === 'objectives' || t.dataset === 'tags') t.text_state = 'unfinished';
		});
		expect(p.templates.filter((t) => t.locale === 'en')).toEqual([]);
		expect(p.labels.filter((t) => t.locale === 'en')).toEqual([]);
	});
	it('is held when the state is unknown', async () => {
		const { report } = await load((f) => void mark(f, 'maybe'));
		expect(report.status).toBe('held');
	});
	it('is recognised without the state in an older package', () => {
		for (const text of ['[TEMP] Lamp', 'TEMP', 'TEMP FOR 0.1.2', 'TEMP PLACEHOLDER'])
			expect(textProblem(text)).toBe('marked_unfinished');
		expect(textProblem('[DO NOT TRANSLATE] x')).toBe('marked_internal');
		for (const text of ['Temple', 'Temp for hire', 'A temporary lamp'])
			expect(textProblem(text)).toBeNull();
	});
	it('is recognised by its digest when it has no marker', () => {
		const internal = new Set([digest('Only the lamp keeper reads this')]);
		for (const text of ['Only the lamp keeper reads this', ' only the LAMP keeper  reads this '])
			expect(textProblem(text, internal)).toBe('marked_internal');
		for (const text of ['Only the lamp keeper', 'The lamp keeper found a bug'])
			expect(textProblem(text, internal)).toBeNull();
	});
});

it('no internal name is in the projection', async () => {
	expect(JSON.stringify(await accepted())).not.toMatch(/\bint_|\bInt[A-Z]/);
});
