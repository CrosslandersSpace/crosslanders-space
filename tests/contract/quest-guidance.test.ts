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
		['held', 'a new expression', (_, two) => (two.calendar_guidance.entries[0].expression = 'int_week')],
		['held', 'a level that means more than a list', (one) => (one.progression_levels[0].meaning = 'int_needed')],
		['held', 'an order of another kind', (one) => (one.guide_steps.order_basis = 'int_time')]
	])('are %s with %s', async (status, _what, change) => {
		const { report } = await load((f) => void change(f.datasets.quests![0]!, f.datasets.quests![1]!));
		expect(report.status).toBe(status);
	});
});
