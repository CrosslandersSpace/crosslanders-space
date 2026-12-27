/** The guidance, the words about days and the levels of a quest, from the export to the contract. */
import { describe, expect, it } from 'vitest';
import type { WebQuest } from '../../src/lib/contracts/web.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';
import { withQuestGuidance } from '../fixtures/quests.ts';

async function load(change: (f: Fixture) => void = () => {}, prepare = withQuestGuidance) {
	const f = fixture();
	prepare(f);
	change(f);
	return withPackage(f, (root) => importPackage(root));
}
async function quests(...from: Parameters<typeof load>) {
	const { report, projection } = await load(...from);
	expect(report.issues.filter((i) => i.level !== 'warning')).toEqual([]);
	return (id: string) => projection!.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === id)!;
}
const quest = (id: string) => ({ state: 'resolved', ref: { type: 'quest', id } });

describe('later fields of a quest', () => {
	it('keep every stage of a guidance, also those that name no quest', async () => {
		const get = await quests();
		expect(get('31').guideSteps).toEqual({
			state: 'confirmed_source',
			reasons: [],
			value: [
				{ stage: 0, quests: [quest('32'), { state: 'unavailable' }] },
				{ stage: 1, quests: [] },
				{ stage: 2, quests: [quest('32')] },
				{ stage: 3, quests: [] }
			]
		});
		expect(get('32').guideSteps).toBeNull();
	});
	it('say whose text speaks of days, and not what it means for the game', async () => {
		const get = await quests();
		expect(get('32').calendarGuidance!.value).toEqual([
			{ expression: 'tomorrow', target: quest('31'), part: { kind: 'objective', position: 0 }, field: 'hint' },
			{ expression: 'overnight', target: quest('32'), part: null, field: 'description' },
			{ expression: 'next_calendar_day', target: { state: 'unavailable' }, part: null, field: null }
		]);
		expect(get('31').calendarGuidance).toBeNull();
	});
	it('keep a step whose quest has no name in any language, as that quest', async () => {
		const nameless = (id: number, more = {}) => ({ stage: 0, quest_id: null, reference_state: 'no_text', target_ref: { dataset: 'quests', id }, ...more });
		const { report, projection } = await load((f) => void (f.datasets.quests![0]!.guide_steps.steps = [nameless(32), { stage: 0, quest_id: null, reference_state: 'no_text' }]));
		expect(report.status).toBe('accepted');
		const one = projection!.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === '31')!;
		expect(one.guideSteps!.value![0]).toEqual({ stage: 0, quests: [quest('32'), { state: 'unresolved' }] });
		for (const wrong of [nameless(999), nameless(32, { quest_id: 32 }), nameless(32, { reference_state: 'unavailable' }), { ...nameless(32), target_ref: { dataset: 'items', id: 1 } }]) {
			const { report } = await load((f) => void (f.datasets.quests![0]!.guide_steps.steps = [wrong]));
			expect(report.status).toBe('rejected');
		}
	});
	it('say nothing about the limits of the words about days that the page always says, and keep what a guidance lacks', async () => {
		const { report, projection } = await load((f) => {
			f.datasets.quests![1]!.calendar_guidance.reasons = ['calendar_guidance_only_acceptance_unknown'];
			f.datasets.quests![0]!.guide_steps.reasons = ['completion_reference_unresolved'];
		});
		expect(report.issues.filter((i) => i.code === 'unknown_reason')).toEqual([]);
		const reasons = projection!.entities.flatMap((e) => (e.type === 'quest' ? [e.guideSteps?.reasons ?? [], e.calendarGuidance?.reasons ?? []] : []).flat());
		expect(reasons).toEqual(['completion_reference_unresolved']);
	});
	it('warn if a quest and a level do not agree on the list of the level', async () => {
		const codes = async (...from: Parameters<typeof load>) => (await load(...from)).report.issues.filter((i) => i.code === 'level_lists_differ');
		expect(await codes()).toEqual([]);
		expect(await codes((f) => (f.datasets.quests![0]!.progression_levels[0].level = 1))).toMatchObject([{ level: 'warning', count: 2 }]);
		// An older export has only one side.
		expect(await codes(undefined, () => {})).toEqual([]);
	});
	it('list the levels with the state of each reference', async () => {
		const get = await quests();
		expect(get('31').progressions).toEqual([
			{ target: { state: 'resolved', ref: { type: 'progression', id: '51' } }, level: 2 },
			{ target: { state: 'unavailable' }, level: 4 }
		]);
		expect(get('32').progressions).toEqual([]);
	});
	it('are absent, not empty, when the export does not have them', async () => {
		const get = await quests(undefined, () => {});
		for (const id of ['31', '32']) {
			expect(get(id)).not.toHaveProperty('guideSteps');
			expect(get(id)).not.toHaveProperty('calendarGuidance');
		}
		// The older field still counts.
		expect(get('31').progressions).toHaveLength(1);
	});
	it('without a published owner of the text say so and warn', async () => {
		const { report, projection } = await load((f) => (f.datasets.quests![1]!.calendar_guidance.entries[0].ref.id = 'IntQuest_One/int_gone'));
		expect(report.issues).toContainEqual(expect.objectContaining({ level: 'warning', code: 'text_without_published_owner' }));
		const two = projection!.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === '32')!;
		expect(two.calendarGuidance!.value![0]).toMatchObject({ expression: 'tomorrow', target: { state: 'unavailable' }, part: null });
	});
	it.each<[string, string, (one: Fixture['datasets'][string][number], two: Fixture['datasets'][string][number]) => void]>([
		['rejected', 'a step whose state and ID disagree', (one) => (one.guide_steps.steps[0].reference_state = 'unavailable')],
		['rejected', 'a step that is not in the package', (one) => (one.guide_steps.steps[0].quest_id = 999)],
		['rejected', 'words whose state and text disagree', (_, two) => (two.calendar_guidance.entries[0].ref = null)],
		['held', 'a step in a new state', (one) => (one.guide_steps.steps[0].reference_state = 'int_maybe')],
		['held', 'an order inside a stage', (one) => (one.guide_steps.order_in_stage = 'int_given')],
		['held', 'a guidance that was not recorded', (one) => Object.assign(one.guide_steps, { state: 'not_recorded', steps: null, order_basis: null, order_in_stage: null })],
		['held', 'words of another kind', (_, two) => (two.calendar_guidance.entries[0].kind = 'int_condition')],
		['held', 'a level in a new state', (one) => (one.progression_levels[0].reference_state = 'int_maybe')],
		['held', 'a new expression', (_, two) => (two.calendar_guidance.entries[0].expression = 'int_week')],
		['held', 'a level that means more than a list', (one) => (one.progression_levels[0].meaning = 'int_needed')],
		['held', 'an order of another kind', (one) => (one.guide_steps.order_basis = 'int_time')]
	])('are %s with %s', async (status, _what, change) => {
		const { report } = await load((f) => void change(f.datasets.quests![0]!, f.datasets.quests![1]!));
		expect(report.status).toBe(status);
	});
});
