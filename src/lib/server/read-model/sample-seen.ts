import type { SeenAnswer, SeenFact, SeenValue, SeenWhat } from '../../contracts/seen.ts';
import type { EntityRef, Target } from '../../contracts/web.ts';

/** Invented, like everything in `sample.ts`: every question about what somebody saw in the game, on a record that has a place for it. */
const to = (type: EntityRef['type'], id: string): Target => ({ state: 'resolved', ref: { type, id } });
export const seenOn = (day: number) => ({ year: 2026, month: 1, day });
const checked = (value: SeenValue, day = 5): SeenAnswer => ({ value, inFiles: null, state: 'confirmed_observation', reported: seenOn(day) });
const other = (value: SeenValue, inFiles: SeenValue | null, day = 5): SeenAnswer => ({ value, inFiles, state: 'conflict', reported: seenOn(day) });
const fact = (what: SeenWhat, answers: SeenAnswer | SeenAnswer[], about: Partial<SeenFact> = {}): SeenFact => ({ what, ...about, answers: [answers].flat() });

export const sampleSeen: Record<string, SeenFact[]> = {
	'1': [
		fact('works_as_text_says', checked(true), { text: { state: 'resolved', label: 31 } }),
		fact('works_as_text_says', other(false, true), { text: { state: 'unavailable' } }),
		fact('same_speed_as', checked(false), { of: { state: 'unavailable' } }),
		fact('stated_source', checked({ words: 'Sample words of a screen' })),
		fact('one_player_can_harvest', checked(true)),
		fact('more_with_two_players', checked(false)),
		fact('can_be_gifted', [checked(true), checked(true, 6)]),
		fact('can_be_sold', [other(true, null), other(false, null, 6)]),
		fact('back_next_day', checked(true), { partly: true }),
		fact('sold_here', checked(true), { of: to('character', '3') })
	],
	'2': [
		fact('on_floor', checked(false)),
		fact('on_wall', checked(false)),
		fact('on_ceiling', checked(true)),
		fact('on_table', checked(false)),
		fact('at_waystation', checked(true)),
		fact('footprint_width', other(4, 3), { place: [0] }),
		fact('footprint_depth', checked(0), { place: [0] }),
		fact('can_be_given', checked(false), { level: 3 }),
		fact('points_added', checked(70))
	],
	'4': [fact('learned_recipe', checked({ recipe: to('recipe', '7') }), { place: [0] })],
	'5': [
		fact('target_number', checked(7), { place: [0] }),
		fact('shown_number', checked('not_shown'), { place: [1] }),
		fact('offered_right_after', checked(true), { of: to('quest', '4') }),
		fact('offered', checked(true), { of: to('character', '3'), level: 2 }),
		fact('shown_in_game', checked(true)),
		fact('usable_as_member', checked(false)),
		fact('other_song_counts', checked(true))
	],
	'6': [fact('reward_quantity', checked(12), { place: [1] })],
	'7': [
		fact('shown_at_station', other(false, true), { of: to('item', '1') }),
		fact('shown_at_station', checked(true), { of: { state: 'unavailable' } })
	],
	'8': [
		fact('between_players', checked(true)),
		fact('level_points', other(20, 0), { level: 2 }),
		fact('unlocked', checked(true), { of: to('item', '1'), level: 2 }),
		fact('given', checked(true), { of: to('item', '1'), level: 2 })
	],
	'13': [fact('proposals_per_day', checked(6)), fact('stashes_per_day', other(4, 3)), fact('storage_deletes_per_day', checked(0))],
	'15': [fact('discovered_by', checked('entering_area')), fact('is_there', checked(true), { of: to('character', '3') })],
	'16': [fact('awarded_quantity', checked(80), { place: [0, 0] })]
};
