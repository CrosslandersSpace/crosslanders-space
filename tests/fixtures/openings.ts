/** Adds what levels and quests unlock and what the game keeps closed. Everything is invented. */
import { withItemLinks } from './item-links.ts';
import type { Fixture } from './package.ts';
import { claim } from './systems.ts';

type Row = Record<string, unknown>;
export const feature = (key: string, over: Row = {}, name = true): Row => ({
	key,
	name_ref: name ? { dataset: 'features', id: key, field: 'name' } : null,
	opens: null,
	use: null,
	...over
});
const item = (item_id: number | null): Row => ({ item_id, reference_state: item_id === null ? 'unavailable' : 'resolved' });
export const atLevel = (level: number): Row => ({ kind: 'progression_level', progression_id: 51, level, reference_state: 'resolved', state: 'confirmed_source' });
export const inQuest = (over: Row = {}): Row => ({ kind: 'quest', quest_id: 32, stage: 1, basis: 'listed_by_a_step', reference_state: 'resolved', state: 'candidate', ...over });
export const gate = (what: string, by: Row[], over: Row = {}): Row => ({ what, state: 'candidate', reasons: by.length > 0 ? [] : ['opener_not_in_client_config'], by, ...over });

/** The level names a feature with a name and one without. Quest 32 lists the second one too, and an item. */
export function withOpenings(f: Fixture): void {
	withItemLinks(f);
	const d = f.datasets;
	const [first, second, third] = d.progressions![0]!.levels[1].unlock_refs;
	const stall = feature('int_unlock_stall', {
		opens: [
			{ kind: 'shop_items', count: 4 },
			{ kind: 'recipes', count: 2, station: item(12), recipe_refs: [{ recipe_id: 41, reference_state: 'resolved' }, { recipe_id: null, reference_state: 'unavailable' }], recipes_state: 'candidate' },
			{ kind: 'resource_trades', count: 1 }
		]
	});
	const quiet = feature('int_unlock_quiet', { opens: [], use: 'follow_player' }, false);
	first.feature = null;
	second.feature = stall;
	third.feature = quiet;
	for (const q of d.quests!) q.unlocks = null;
	d.quests![1]!.unlocks = claim(
		'candidate',
		{
			entries: [
				{ item_id: null, reference_state: 'unresolved', basis: 'listed_by_a_step', stage: 1, feature: quiet },
				{ ...item(11), basis: 'condition_of_the_unlock', stage: null, feature: null }
			]
		},
		['quest_lists_the_unlock_not_said_to_give_it'],
		'unresolved'
	);
	const named = ({ key, name_ref }: Row) => ({ key, name_ref });
	d.items![0]!.opened_by = [
		gate('use', [atLevel(2)], { state: 'confirmed_source', feature: named(stall) }),
		gate('use', [{ ...atLevel(1), state: 'candidate' }]),
		gate('use', [], { reasons: [], item_ref: item(12) })
	];
	d.characters![0]!.opened_by = [
		gate('give_gifts', [inQuest()], { feature: named(quiet) }),
		gate('menu_option', [], { option: 7, feature: { key: 'int_unlock_lost', name_ref: null } })
	];
	d['localization/en']!.push({ dataset: 'features', id: 'int_unlock_stall', field: 'name', key: 'IntStallKey', text: 'Reed Stall' });
	f.validation.unlocks = { features: 3 };
}
