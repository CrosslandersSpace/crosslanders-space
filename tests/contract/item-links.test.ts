/** Sources and uses of items and stations of recipes that no other field of the export has. */
import { describe, expect, it } from 'vitest';
import { withoutWithdrawn } from '../../src/lib/contracts/conceal.ts';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { named, stations, ways, withItemLinks } from '../fixtures/item-links.ts';
import { withMeanings } from '../fixtures/meanings.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

type Change = (d: Fixture['datasets']) => void;
async function load(change: Change = () => {}, prepare = withItemLinks) {
	const f = fixture();
	prepare(f);
	change(f.datasets);
	return withPackage(f, (root) => importPackage(root));
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each test looks at the fields of its own record
const get = (p: WebProjection | null, id: string) => p!.entities.find((e) => e.id === id) as unknown as Record<string, any>;
const recipeOf = (p: WebProjection | null) => p!.entities.find((e) => e.type === 'recipe') as unknown as { stations?: unknown };
const to = (type: string, id: string) => ({ state: 'resolved', ref: { type, id } });

describe('an item', () => {
	it('is read without an unknown field or reason, and nothing internal is left', async () => {
		const { report, projection } = await load();
		expect(report.status).toBe('accepted');
		for (const code of ['unknown_field', 'unknown_reason']) expect(report.issues.map((i) => i.code)).not.toContain(code);
		expect(JSON.stringify(projection)).not.toMatch(/\bint_|config_item|items_in_package/);
		expect(() => assertPublic(projection!)).not.toThrow();
	});
	it('has its sources with how sure each is', async () => {
		const { projection } = await load();
		expect(get(projection, '11').moreSources).toEqual([
			{ state: 'confirmed_source', value: [{ kind: 'acquire_recycle', entries: 40 }], reasons: [] },
			{
				state: 'candidate',
				value: [{ kind: 'acquire_collect', entries: 7, byCondition: true }, { kind: 'shop_section', target: to('character', '21') }],
				reasons: ['yield_only_selected_by_tags', 'shop_section_does_not_say_it_is_sold']
			}
		]);
	});
	it('has its uses: a thing, some to choose from, a condition or a number', async () => {
		const { projection } = await load();
		const [sure, open] = get(projection, '11').moreUses;
		const tag = (role: string) => [{ role, state: 'resolved', label: expect.any(Number) }];
		expect(sure.value).toEqual([
			{ kind: 'recycle_for', target: to('item', '12'), quantity: 3 },
			{ kind: 'collect_for', tags: tag('any'), published: 2, byCondition: true },
			{ kind: 'recycle_for', choice: [to('item', '12'), { state: 'unavailable' }] },
			{ kind: 'dyes', tags: tag('all'), entries: 25, byCondition: true, colours: 'accent' },
			{ kind: 'needed_by', target: { state: 'unavailable' }, times: 4 },
			{ kind: 'unlocks', target: to('item', '12') },
			{ kind: 'cost_of_buy', target: to('character', '21'), quantity: 55 }
		]);
		expect(open).toMatchObject({ state: 'candidate', reasons: ['link_meaning_only_from_pattern'] });
	});
	it('has what the lists of the client say of it: from the start, from a level, for members, the color of a thing, and a quest only as a candidate', async () => {
		const progression = (d: Fixture['datasets']) => (d.progressions![0] as { id: number }).id;
		let [level, quest] = [0, 0];
		const { report, projection } = await load((d) => {
			[level, quest] = [progression(d), (d.quests![0] as { id: number }).id];
			d.items![0]!.sources = [
				ways('confirmed_source', [
					{ kind: 'available_from_the_start' },
					{ kind: 'level_opens', level: 4, progression_id: level, reference_state: 'resolved' },
					{ kind: 'house_level_opens', level: 12 },
					{ kind: 'membership_opens' },
					{ kind: 'own_colour_of', times: 6, ...named(null) }
				]),
				ways('candidate', [{ kind: 'quest_of_its_gate', quest_id: quest, reference_state: 'resolved' }], ['quest_only_from_the_gate_of_the_item']),
				ways('not_observed', null, ['client_never_offers_it'])
			];
			d.items![0]!.uses = [ways('confirmed_source', [{ kind: 'chosen_from_list', list: 'moods' }])];
		});
		expect(report.issues.filter((i) => i.level !== 'warning')).toEqual([]);
		for (const code of ['unknown_field', 'unknown_reason']) expect(report.issues.map((i) => i.code)).not.toContain(code);
		expect(get(projection, '11').moreSources).toEqual([
			{
				state: 'confirmed_source',
				value: [{ kind: 'available_from_the_start' }, { kind: 'level_opens', target: to('progression', String(level)), level: 4 }, { kind: 'house_level_opens', level: 12 }, { kind: 'membership_opens' }, { kind: 'own_colour_of', target: { state: 'unavailable' }, times: 6 }],
				reasons: []
			},
			{ state: 'candidate', value: [{ kind: 'quest_of_its_gate', target: to('quest', String(quest)) }], reasons: ['quest_only_from_the_gate_of_the_item'] },
			{ state: 'not_observed', value: null, reasons: ['client_never_offers_it'] }
		]);
		expect(get(projection, '11').moreUses).toEqual([{ state: 'confirmed_source', value: [{ kind: 'chosen_from_list', list: 'moods' }], reasons: [] }]);
	});
	it.each([
		{ kind: 'house_level_opens' },
		{ kind: 'house_level_opens', level: 0 },
		{ kind: 'level_opens', level: 4 },
		{ kind: 'membership_opens', level: 1 },
		{ kind: 'available_from_the_start', ...named(12) },
		{ kind: 'own_colour_of' }
	])('does not take a way that says too little or too much: %o', async (way) => {
		expect((await load((d) => (d.items![0]!.sources = [ways('confirmed_source', [way])]))).report.status).not.toBe('accepted');
	});
	it('keeps nothing named, nothing more to say and an older export apart', async () => {
		const { projection } = await load();
		expect(get(projection, '12')).toMatchObject({ moreSources: null, moreUses: [{ state: 'not_observed', value: null, reasons: [] }] });
		const older = (await load(undefined, withMeanings)).projection;
		for (const field of ['moreSources', 'moreUses']) expect(get(older, '11')).not.toHaveProperty(field);
		expect(recipeOf(older)).not.toHaveProperty('stations');
	});
	it('gives its own color where the thing that it unlocks has the same ID, and leads to no page then', async () => {
		const own = ways('confirmed_source', [{ kind: 'unlocks', ...named(11) }, { kind: 'unlocks', ...named(12) }]);
		const { report, projection } = await load((d) => (d.items![0]!.uses = [own]));
		expect(report.status).toBe('accepted');
		expect(get(projection, '11').moreUses).toEqual([
			{ state: 'confirmed_source', value: [{ kind: 'own_colour' }, { kind: 'unlocks', target: to('item', '12') }], reasons: [] }
		]);
		expect(referencesOf(projection!.entities).filter((r) => r.kind === 'unlock').map((r) => [r.from.id, r.to.id])).toEqual([['11', '12']]);
	});
	it('leads from what is unlocked to the item that unlocks it, once and with its state', async () => {
		const links = async (...uses: ReturnType<typeof ways>[]) =>
			referencesOf((await load((d) => (d.items![0]!.uses = uses))).projection!.entities)
				.filter((r) => r.kind === 'unlock')
				.map((r) => [r.from.id, r.to.id, r.state]);
		const one = ways('confirmed_source', [{ kind: 'unlocks', ...named(12) }, { kind: 'recycle_for', ...named(13) }]);
		expect(await links(one, one)).toEqual([['11', '12', 'confirmed_source']]);
		expect(await links(ways('confirmed_source', [{ kind: 'recycle_for', ...named(12) }]))).toEqual([]);
	});
	it('says once what several settings say alike', async () => {
		const same = () => ways('confirmed_source', [{ kind: 'unlocks', ...named(12) }]);
		const { projection } = await load((d) => (d.items![0]!.uses = [same(), same()]));
		expect(get(projection, '11').moreUses).toHaveLength(1);
	});
	it('takes a song and the enhancement of a tool as confirmed, or as a candidate of an older export', async () => {
		for (const state of ['confirmed_source', 'candidate']) {
			const { report, projection } = await load((d) => (d.items![0]!.uses = [ways(state, [{ kind: 'song_for', ...named(12) }, { kind: 'step_of_tool', ...named(12) }])]));
			expect(report.status).toBe('accepted');
			expect(get(projection, '11').moreUses).toMatchObject([{ state, value: [{ kind: 'song_for' }, { kind: 'step_of_tool' }] }]);
		}
	});
	it('tells nothing about a withdrawn one', async () => {
		const { projection } = await load();
		const left = withoutWithdrawn(get(projection, '11').moreUses, [{ type: 'item', id: '12' }]);
		expect(left[0].value[0]).toEqual({ kind: 'recycle_for', target: { state: 'not_shown' }, quantity: 3 });
		expect(JSON.stringify(left)).not.toContain('"12"');
	});
});

it('a recipe has its possible stations, never as stated ones', async () => {
	const { projection } = await load();
	expect(recipeOf(projection).stations).toEqual([
		{ state: 'candidate', value: [to('item', '12'), { state: 'unavailable' }], reasons: ['station_only_from_menu_category'] }
	]);
	expect(recipeOf(projection)).toMatchObject({ options: [{ station: { state: 'not_given' } }] });
});

describe('a package does not get in', () => {
	const uses = (state: string, ...all: Record<string, unknown>[]): Change => (d) => (d.items![0]!.uses = [ways(state, all)]);
	const sources = (state: string, ...all: Record<string, unknown>[]): Change => (d) => (d.items![0]!.sources = [ways(state, all)]);
	it.each<[string, Change, 'held' | 'rejected', string]>([
		['with a kind of use that nobody knows', uses('confirmed_source', { kind: 'int_new', ...named(12) }), 'held', 'unknown_value'],
		['with a source among the uses', uses('confirmed_source', { kind: 'acquire_recycle', config_item_count: 1 }), 'held', 'unknown_value'],
		['with a word for the colours that nobody knows', uses('confirmed_source', { kind: 'dyes', config_item_count: 1, colours: 'int_new' }), 'held', 'unknown_value'],
		['with a meaning that is only a pattern, confirmed', uses('confirmed_source', { kind: 'dye_of_station', ...named(12) }), 'held', 'candidate_stated_as_confirmed'],
		['with a shop section, confirmed', sources('confirmed_source', { kind: 'shop_section', target_id: 21, reference_state: 'resolved' }), 'held', 'candidate_stated_as_confirmed'],
		['with a yield by tags, confirmed', sources('confirmed_source', { kind: 'acquire_recycle', config_item_count: 2, match: 'tags' }), 'held', 'candidate_stated_as_confirmed'],
		['with a station, confirmed', (d) => (d.recipes![0]!.stations = [stations('confirmed_source', [12])]), 'held', 'candidate_stated_as_confirmed'],
		['with a way that names nothing', uses('confirmed_source', { kind: 'unlocks' }), 'rejected', 'link_names_nothing_or_two_things'],
		['with a way that names two things', uses('confirmed_source', { kind: 'unlocks', config_item_count: 2, ...named(12) }), 'rejected', 'link_names_nothing_or_two_things'],
		['with a use that names a quest', uses('confirmed_source', { kind: 'unlocks', ...named(31) }), 'rejected', 'reference_to_wrong_type'],
		['with a character where an item belongs', uses('confirmed_source', { kind: 'unlocks', ...named(21) }), 'rejected', 'reference_to_wrong_type'],
		['with an item and a character', uses('confirmed_source', { kind: 'unlocks', character_id: 21, ...named(12) }), 'rejected', 'link_names_nothing_or_two_things'],
		['with a shop where an item belongs', uses('confirmed_source', { kind: 'unlocks', target_id: 21, reference_state: 'resolved' }), 'rejected', 'link_names_nothing_or_two_things'],
		['with a number of nothing', uses('confirmed_source', { kind: 'recycle_for', quantity: 0, ...named(12) }), 'rejected', 'link_counts_nothing'],
		['with an empty list of ways', uses('confirmed_source'), 'rejected', 'value_contradicts_its_state'],
		['with ways and a state that says there are none', uses('not_observed', { kind: 'unlocks', ...named(12) }), 'rejected', 'value_contradicts_its_state']
	])('%s', async (_, change, status, code) => {
		const { report } = await load(change);
		expect(report.status).toBe(status);
		expect(report.issues.filter((i) => i.level === status).map((i) => i.code)).toContain(code);
		expect(JSON.stringify(report)).not.toContain('int_new');
	});
});
