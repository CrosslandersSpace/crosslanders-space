/** Adds the fields of quests that later exports have. Everything is invented. */
import type { Fixture } from './package.ts';
import { claim } from './systems.ts';

type Row = Record<string, unknown>;
const step = (stage: number, quest_id: number | null, reference_state = 'resolved'): Row => ({ stage, quest_id, reference_state });
const words = (expression: string, ref: Row | null): Row => ({
	kind: 'calendar_guidance',
	expression,
	reference_state: ref ? 'resolved' : 'unavailable',
	ref
});

export function withQuestGuidance(f: Fixture): void {
	const [one, two] = f.datasets.quests!;
	// Its objectives are in stage 0 and, from here on, in stage 3 too. Stages 1 and 3 name no quest.
	one!.objectives[2].stage = 3;
	Object.assign(one!, {
		guide_steps: claim(
			'confirmed_source',
			{ order_basis: 'stage', order_in_stage: 'not_given', steps: [step(0, 32), step(0, null, 'unavailable'), step(2, 32)] },
			[],
			'resolved'
		),
		calendar_guidance: null,
		progression_levels: [
			{ progression: 'int_progression', progression_id: 51, level: 2, reference_state: 'resolved', meaning: 'listed_only' },
			{ progression: null, progression_id: null, level: 4, reference_state: 'unavailable', meaning: 'listed_only' }
		]
	});
	Object.assign(two!, {
		guide_steps: null,
		calendar_guidance: claim(
			'confirmed_source',
			{
				entries: [
					words('tomorrow', { dataset: 'objectives', id: 'IntQuest_One/int_objective_1', field: 'hint' }),
					words('overnight', { dataset: 'quests', id: '32', field: 'description' }),
					words('next_calendar_day', null)
				]
			},
			[],
			'resolved'
		),
		progression_levels: []
	});
}
