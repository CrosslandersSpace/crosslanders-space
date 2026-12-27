/** Adds the sources and uses of items and the stations of recipes that no other field has. Everything is invented. */
import { withMeanings } from './meanings.ts';
import type { Fixture } from './package.ts';
import { claim } from './systems.ts';

type Row = Record<string, unknown>;
export const named = (item_id: number | null): Row => ({ item_id, reference_state: item_id === null ? 'unavailable' : 'resolved' });
const condition = (role: string): Row => ({ tag_refs: [{ role, tag: 'int_tag', reference_state: 'resolved' }] });
const patterned = ['link_meaning_only_from_pattern'];
export const ways = (state: string, all: Row[] | null, reasons: string[] = [], config_items = 1): Row =>
	claim(state, { ways: all, config_items }, reasons, all === null ? 'not_applicable' : 'resolved');
export const stations = (state: string, all: (number | null)[] | null, reasons = ['station_only_from_menu_category']): Row =>
	claim(state, { stations: all && all.map(named), config_items: 1 }, reasons, all === null ? 'not_applicable' : 'resolved');

/** Item 11 has a way of every kind, item 12 none that is stated. */
export function withItemLinks(f: Fixture): void {
	withMeanings(f);
	const d = f.datasets;
	const [pebble, lamp] = d.items!;
	Object.assign(pebble!, {
		sources: [
			ways('confirmed_source', [{ kind: 'acquire_recycle', config_item_count: 40 }], [], 2),
			ways(
				'candidate',
				[
					{ kind: 'acquire_collect', config_item_count: 7, match: 'tags' },
					{ kind: 'shop_section', target_id: 21, reference_state: 'resolved' }
				],
				['yield_only_selected_by_tags', 'shop_section_does_not_say_it_is_sold']
			)
		],
		uses: [
			ways('confirmed_source', [
				{ kind: 'recycle_for', quantity: 3, ...named(12) },
				{ kind: 'collect_for', match: 'tags', items_in_package: 2, ...condition('any') },
				{ kind: 'recycle_for', match: 'items', choice: [named(12), named(null)] },
				{ kind: 'dyes', match: 'tags', config_item_count: 25, colours: 'accent', ...condition('all') },
				{ kind: 'needed_by', times: 4, ...named(null) },
				{ kind: 'unlocks', ...named(12) },
				{ kind: 'cost_of_buy', character_id: 21, reference_state: 'resolved', quantity: 55 }
			]),
			ways('candidate', [
				{ kind: 'dye_of_station', ...named(12) },
				{ kind: 'step_of_tool', ...named(12) },
				{ kind: 'song_for', match: 'tags', config_item_count: 5, ...condition('all') }
			], patterned)
		]
	});
	lamp!.uses = [ways('not_observed', null, ['no_use_field_names_the_item'])];
	d.recipes![0]!.options[0].station = null;
	d.recipes![0]!.stations = [stations('candidate', [12, null])];
	f.validation.item_links = { 'I09.01': { acquire_recycle: { in_claims: 2 } } };
}
