/** Adds what somebody saw in the game: every question once, on the records of the invented package. Nobody saw any of this. */
import type { Fixture } from './package.ts';
import { withRecorded } from './recorded.ts';

type Row = Record<string, unknown>;
/** An answer as the export writes it. */
export const answer = (attribute: string, what: string, value: unknown, over: Row = {}): Row => ({
	attribute,
	what,
	index: [],
	text_key: null,
	of_id: null,
	of_state: null,
	level: null,
	value,
	in_files: null,
	meaning: null,
	state: 'confirmed_observation',
	by: 'Owner',
	reported_on: '2026-01-05',
	records: 1,
	...over
});
const about = (of_id: number): Row => ({ of_id, of_state: 'resolved' });

/** By dataset and ID. */
export const ANSWERS: Record<string, Record<number, Row[]>> = {
	items: {
		11: [answer('I09.02', 'works_as_text_says', true, { text_key: 'IntPress', in_files: true })],
		12: [
			answer('I21.04', 'on_floor', false),
			answer('I21.04', 'on_wall', true, { in_files: true }),
			answer('I21.04', 'on_ceiling', false),
			answer('I21.04', 'on_table', false),
			answer('I21.04', 'at_waystation', true),
			answer('I21.05', 'footprint_width', 4, { index: [0], in_files: 3, state: 'conflict' }),
			answer('I21.05', 'footprint_depth', 0, { index: [0], in_files: 0 }),
			answer('I24.03', 'one_player_can_harvest', true),
			answer('I24.03', 'more_with_two_players', false),
			answer('I24.04', 'can_be_gifted', true),
			answer('I24.04', 'can_be_sold', false)
		],
		14: [answer('I22.04', 'same_speed_as', true, about(11)), answer('I23.03', 'stated_source', 'Seen beside a pond'), answer('I08.04', 'sold_here', true, about(21))]
	},
	quests: {
		31: [
			answer('I02.04', 'target_number', 7, { index: [0], meaning: 'target_number' }),
			answer('I02.04', 'shown_number', 'not_shown', { index: [1] }),
			answer('I03.03', 'learned_recipe', 41, { index: [0] }),
			answer('I04.01', 'offered_right_after', true, about(32)),
			answer('I04.02', 'offered', true, { ...about(21), level: 2 }),
			answer('I28.01', 'shown_in_game', true),
			answer('I28.01', 'usable_as_member', false),
			answer('I02.03', 'other_song_counts', false)
		]
	},
	guild_roles: {
		71: [answer('I16.01', 'proposals_per_day', 6), answer('I16.01', 'stashes_per_day', 3), answer('I16.01', 'storage_deletes_per_day', 0)]
	},
	recipes: { 41: [answer('I10.04', 'shown_at_station', false, about(12))] },
	collections: { 61: [answer('I11.03', 'reward_quantity', 8, { index: [1] })] },
	resources: { 11: [answer('I17.05', 'back_next_day', true)] },
	landmarks: { 81: [answer('I20.03', 'discovered_by', 'entering_area'), answer('I20.04', 'is_there', true, about(21))] },
	progressions: {
		51: [
			answer('I24.01', 'level_points', 0, { level: 2, in_files: 0 }),
			answer('I24.01', 'between_players', true),
			answer('I24.01', 'unlocked', true, { ...about(12), level: 2 }),
			answer('I14.04', 'given', true, { ...about(12), level: 2 })
		]
	},
	tournaments: { 82: [answer('I25.04', 'awarded_quantity', 3, { index: [0, 0], in_files: 300, state: 'conflict' })] },
	offerings: { 12: [answer('I26.01', 'can_be_given', false, { level: 4 }), answer('I26.04', 'points_added', 70, { in_files: 70 })] }
};

/** The number that the export gives of all answers. */
export function countSeen(f: Fixture): void {
	const all = Object.values(f.datasets).flatMap((rows) => rows.flatMap((r) => (r.seen_in_game ?? []) as { records: number }[]));
	f.validation.seen_in_game = { shown: all.reduce((n, a) => n + a.records, 0), not_in_package: 0, without_id: 0, not_applied: 0 };
}
export function withSeen(f: Fixture): void {
	withRecorded(f);
	for (const [dataset, records] of Object.entries(ANSWERS))
		for (const [id, own] of Object.entries(records)) f.datasets[dataset]!.find((r) => r.id === Number(id))!.seen_in_game = structuredClone(own);
	countSeen(f);
}
