/** Adds what the export says the game client does with some values. Everything is invented. */
import { withLore } from './lore.ts';
import type { Fixture } from './package.ts';

type Row = Record<string, unknown>;
const checks = (length_seconds: number, better: 'lower' | 'higher'): Row => ({
	obtained_after_start: true,
	length_seconds,
	better_than_own_entry: true,
	better,
	final_ranking: null
});
const noChecks: Row = { obtained_after_start: null, length_seconds: null, better_than_own_entry: null, better: null, final_ranking: null };

/** Tournament 82 has checks and 83 none that was read. The tests of tutorial 84 are open in part. */
export function withMeanings(f: Fixture): void {
	withLore(f);
	const d = f.datasets;
	const [long, short] = d.tournaments!;
	Object.assign(long!.entry, checks(7200, 'lower'), { reasons: ['final_ranking_not_read', 'tournament_number_not_read'] });
	Object.assign(short!.entry, noChecks);
	Object.assign(d.tutorials![0]!.display_conditions, { conditions_state: 'tests_partly_read', reasons: ['player_state_inferred'] });
	const { contribution } = d.offerings![0]!.variants[0];
	// Only a text says for whom it is, and its level is not the one of the settings.
	Object.assign(d.offerings![0]!.variants[0].recipients, {
		state: 'candidate',
		reasons: ['recipient_only_stated_in_a_text', 'stated_level_differs_from_setting'],
		stated_recipient: 'friend',
		stated_friend_level: 6
	});
	const { acquisition } = d.items!.find((i) => i.emote)!.emote[0];
	Object.assign(acquisition, { reasons: ['level_inferred_from_its_text_and_the_table_name'] });
	Object.assign(acquisition.ways[0], { relation: 'level_text_states_the_reward', quantity: 1 });
	Object.assign(contribution, { amount_unit: 'recipient_progression_points', reasons: ['amount_as_shown_award_not_observed'] });
}
