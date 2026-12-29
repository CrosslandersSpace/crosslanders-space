import { describe, expect, it } from 'vitest';
import type { ItemSystems } from '../../src/lib/contracts/systems.ts';
import { createNameSearch } from '../../src/lib/server/read-model/search.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage, withStates, type Fixture } from '../fixtures/package.ts';
import { claim, withSystems } from '../fixtures/systems.ts';

/** The base of the fixtures has two languages and the fields of an older export. */
const EXPECTED = ['missing_locale', 'field_in_no_record', 'dataset_not_in_this_schema'];

async function load(change: (f: Fixture) => void = () => {}, prepare = withSystems) {
	const f = fixture();
	prepare(f);
	change(f);
	const { report, projection } = await withPackage(f, (root) => importPackage(root));
	const systemsOf = (id: string): ItemSystems | undefined => {
		const item = projection?.entities.find((e) => e.type === 'item' && e.id === id);
		return item?.type === 'item' ? item.systems : undefined;
	};
	return { report, projection, systemsOf, codes: report.issues.map((i) => i.code).filter((c) => !EXPECTED.includes(c)) };
}
const item = (id: string) => ({ state: 'resolved', ref: { type: 'item', id } });
const label = { state: 'resolved', label: expect.any(Number) };
const given = (value: number) => ({ state: 'given', value });
/** The claim that a test changes, found by its path. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const at = (f: Fixture, dataset: string, index: number): any => f.datasets[dataset]![index];

describe('game systems', () => {
	it('are read without a warning, and nothing internal is left', async () => {
		const { report, projection, codes } = await load();
		expect(report.status).toBe('accepted');
		expect(codes).toEqual(['manifest_not_compared_with_an_approved_hash']);
		expect(JSON.stringify(projection)).not.toMatch(/int_|Int[A-Z]|7001/);
	});

	it('keep materials, their options and their gaps', async () => {
		const [kit] = (await load()).systemsOf('13')!.building!;
		expect(kit).toMatchObject({ settings: 1, nameState: 'confirmed_source', materials: { state: 'confirmed_source' } });
		expect(kit!.materials!.value).toEqual([
			[
				{ kind: 'target', target: item('11'), conditional: false, tags: [], quantity: given(6) },
				{ kind: 'condition', tags: [{ role: 'all', ...label }], matches: null, quantity: given(2) }
			],
			[{ kind: 'choice', options: 2, items: [item('11'), { state: 'unavailable' }], quantity: { state: 'not_given' } }]
		]);
		expect(kit!.placement).toMatchObject({ state: 'candidate', value: [{ surface: null, surfaceState: 'not_read' }] });
	});

	it('keep placement and footprint as candidates, and zero as a value', async () => {
		const { systemsOf } = await load();
		expect(systemsOf('12')).toMatchObject({
			placement: {
				state: 'candidate',
				value: [{ tags: [label, { state: 'no_text' }], surface: 'wall', surfaceState: 'inferred', settings: 1 }]
			},
			footprint: {
				state: 'candidate',
				value: { axisBasis: 'inferred_from_originals', sizes: [{ depth: 0, width: 3, height: 2, settings: 1 }] }
			}
		});
		expect(systemsOf('15')).toEqual({
			placement: { state: 'not_applicable', value: null, reasons: ['surface_material'] },
			footprint: { state: 'not_applicable', value: null, reasons: ['surface_material'] }
		});
	});

	it('keep a side without a tag, which the search finds, and what the client does not place', async () => {
		const { projection, systemsOf, codes } = await load((f) => {
			const { placement } = at(f, 'items', 1);
			Object.assign(placement, { reasons: ['placement_rules_not_extracted', 'only_on_item_without_placeable_tag'], surface_basis: 'client_program' });
			placement.conditions = [{ placeable_tag_refs: [], surface: 'ground', surface_state: 'read_in_client', surface_by_tag: [], surface_code: null, config_items: 18 }];
			const other = f.datasets.items!.find((i) => i.id === 15)!.placement as { reasons: string[] };
			other.reasons = ['not_placeable_in_client'];
		});
		expect(codes).toEqual(['manifest_not_compared_with_an_approved_hash']);
		expect(systemsOf('12')!.placement).toEqual({
			state: 'candidate',
			value: [{ tags: [], surface: 'ground', surfaceState: 'read_in_client', surfaceByTag: [], settings: 18 }],
			reasons: ['only_on_item_without_placeable_tag']
		});
		expect(systemsOf('15')!.placement).toEqual({ state: 'not_applicable', value: null, reasons: ['not_placeable_in_client'] });
		const search = createNameSearch(projection!);
		expect(await search.sides()).toEqual(['ground']);
		const { hits } = await search.find({ text: '', types: ['item'], categories: [], method: null, side: 'ground', locale: 'en', offset: 0, limit: 50 });
		expect(hits.map((h) => h.ref.id)).toEqual(['12']);
	});

	const supported = (f: Fixture, ...support: object[]) => {
		const { placement } = at(f, 'items', 1);
		Object.assign(placement, { surface_basis: 'client_program', reasons: ['place_tag_not_refused_in_client', 'placement_rules_not_extracted'] });
		Object.assign(placement.conditions[0], { surface: 'ground', surface_state: 'read_in_client', surface_code: null, config_items: support.length, support });
	};
	const anything = { ground: true, items: 'any', enough: 'every_cell', holds: ['below', 'above'], config_items: 1 };
	const tagged = { item_id: null, reference_state: null, choice: null, tag_refs: [{ role: 'all', tag: 'int_tag', reference_state: 'resolved' }] };

	it('keep what can hold a thing in the client, and which of its sides hold others', async () => {
		const { report, codes, systemsOf } = await load((f) =>
			supported(f, anything, { ground: false, items: 'selected', enough: 'one_cell', holds: [], config_items: 1, allowed: [tagged] })
		);
		expect(report.status).toBe('accepted');
		expect(codes).toEqual(['manifest_not_compared_with_an_approved_hash']);
		const { state, reasons, value } = systemsOf('12')!.placement!;
		expect({ state, reasons }).toEqual({ state: 'candidate', reasons: [] });
		expect(value![0]!.support).toEqual([
			{ ground: true, selected: null, enough: 'every_cell', holds: ['above', 'below'], settings: 1 },
			{ ground: false, selected: { allowed: [{ things: [], tags: [{ role: 'all', ...label }] }], excluded: [] }, enough: 'one_cell', holds: [], settings: 1 }
		]);
		// An export without it says nothing about it.
		expect((await load()).systemsOf('12')!.placement!.value![0]).not.toHaveProperty('support');
	});
	it.each<[string, (f: Fixture) => void]>([
		['selected things without a condition', (f) => supported(f, { ...anything, items: 'selected' })],
		['a condition for any thing', (f) => supported(f, { ...anything, excluded: [tagged] })],
		['a side twice', (f) => supported(f, { ...anything, holds: ['above', 'above'] })],
		['another number of settings', (f) => supported(f, { ...anything, config_items: 2 })],
		['none', (f) => supported(f)],
		['a side that was not read', (f) => {
			supported(f, anything);
			const { placement } = at(f, 'items', 1);
			placement.surface_basis = 'inferred_from_originals';
			Object.assign(placement.conditions[0], { surface: 'wall', surface_state: 'inferred' });
		}]
	])('refuse a support with %s', async (_, change) => {
		const { report } = await load(change);
		expect(report.status).toBe('rejected');
		expect(report.issues.map((i) => i.code)).toContain('value_contradicts_its_state');
	});
	it('hold a confirmed support: the server may refuse it', async () => {
		const { report } = await load((f) => {
			supported(f, anything);
			at(f, 'items', 1).placement.state = 'confirmed_source';
		});
		expect(report.status).toBe('held');
		expect(report.issues.map((i) => i.code)).toContain('candidate_stated_as_confirmed');
	});

	it('keep both sides of a conflict', async () => {
		const { systemsOf } = await load((f) => {
			const { placement } = at(f, 'items', 1);
			Object.assign(placement, { state: 'conflict', reasons: ['surface_tag_and_code_disagree'] });
			Object.assign(placement.conditions[0], { surface: null, surface_state: 'disputed' });
		});
		expect(systemsOf('12')!.placement).toMatchObject({
			state: 'conflict',
			reasons: ['surface_tag_and_code_disagree'],
			value: [{ surface: null, surfaceState: 'disputed', surfaceByTag: ['wall'] }]
		});
	});

	it('keep the side that was read in the client, and what a tag says beside it', async () => {
		const { report, codes, systemsOf } = await load((f) => {
			const { placement } = at(f, 'items', 1);
			const [one] = placement.conditions;
			Object.assign(placement, { surface_basis: 'client_program', reasons: ['placement_rules_not_extracted'] });
			placement.conditions = ['ground', 'air', 'corner'].map((surface) => ({ ...one, surface, surface_state: 'read_in_client', surface_code: null }));
		});
		expect(report.status).toBe('accepted');
		expect(codes).toEqual(['manifest_not_compared_with_an_approved_hash']);
		expect(systemsOf('12')!.placement).toMatchObject({
			state: 'candidate',
			reasons: [],
			value: ['ground', 'air', 'corner'].map((surface) => ({ surface, surfaceState: 'read_in_client', surfaceByTag: ['wall'] }))
		});
	});

	it('keep the ways to get an emote, and that none is known', async () => {
		const own = (await load()).systemsOf('14')!;
		expect(own.emote).toMatchObject([
			{
				settings: 2,
				appearance: { state: 'candidate', value: ['icon', 'emote_definition'] },
				acquisition: {
					state: 'candidate',
					reasons: ['reward_table_grantor_not_found'],
					value: [
						{ method: 'level_unlock', viaKind: 'progression', via: { ref: { type: 'progression', id: '51' } }, level: 2, quantity: { state: 'not_given' } },
						{ method: 'reward_table', viaKind: 'reward_table', via: { state: 'unresolved' }, level: null, quantity: given(1) }
					]
				}
			}
		]);
		expect(own.mount![0]!.acquisition).toEqual({ state: 'not_observed', value: null, reasons: ['no_acquisition_in_client_config'] });
	});

	it('a gesture that is there from the start names nothing that gives it, and nothing else may name nothing', async () => {
		const start = { relation: 'available_from_the_start', target_kind: null, target_id: null, reference_state: null, quantity: null, level: null, option: null };
		const way = (change: object) => (f: Fixture) => (at(f, 'items', 3).emote[0].acquisition = claim('confirmed_source', { ways: [{ ...start, ...change }] }, [], 'not_applicable'));
		const { report, systemsOf } = await load(way({}));
		expect(report.status).toBe('accepted');
		expect(systemsOf('14')!.emote![0]!.acquisition).toEqual({
			state: 'confirmed_source',
			value: [{ method: 'available_from_the_start', viaKind: 'not_given', via: { state: 'not_given' }, quantity: { state: 'not_given' }, level: null }],
			reasons: []
		});
		for (const change of [
			{ target_kind: 'progression' },
			{ target_id: 51, reference_state: 'resolved' },
			{ reference_state: 'unresolved' },
			{ level: 2 },
			{ quantity: 1 },
			{ relation: 'acquire_quest_reward' },
			{ relation: 'acquire_reward_table' }
		])
			expect((await load(way(change))).report.status, JSON.stringify(change)).toBe('rejected');
		// A word that nobody has documented holds the package.
		expect((await load(way({ target_kind: 'none' }))).report.status).toBe('held');
	});

	it('keep that no file states how a mount moves, and invent nothing for an export without the field', async () => {
		const movement = { state: 'not_observed', value: null, reasons: ['no_movement_value_per_mount_in_files'] };
		const { systemsOf, codes } = await load();
		expect(systemsOf('14')!.mount).toMatchObject([{ movement }]);
		expect(systemsOf('14')!.emote![0]).not.toHaveProperty('movement');
		expect(codes).not.toContain('unknown_reason');

		// The second: the originals were not read for this mount, or not in this version of the game.
		const absent: ((f: Fixture) => void)[] = [
			(f) => delete at(f, 'items', 3).mount[0].movement,
			(f) => (at(f, 'items', 3).mount[0].movement = claim('not_recorded', { values: null }, [], null))
		];
		for (const change of absent) {
			const other = await load(change);
			expect(other.report.status).toBe('accepted');
			expect(other.codes).toEqual(codes);
			expect(other.systemsOf('14')!.mount![0]).not.toHaveProperty('movement');
		}
	});

	it('take over how an emote plays, and nothing else of its files', async () => {
		const definition = {
			play: 'loop',
			parts: [{ phase: 'enter', seconds: 1.5 }, { phase: 'loop', seconds: 4.3333 }],
			synced_to_music: true,
			persons: 2
		};
		const read = (f: Fixture, change: Record<string, unknown> = {}) => {
			Object.assign(at(f, 'items', 3).emote[0].appearance, { state: 'confirmed_source', reasons: [], definition: { ...definition, ...change } });
			Object.assign(at(f, 'items', 3).mount[0].appearance, { state: 'confirmed_source', reasons: [], definition: [{ own_mesh: true, replaced_materials: 2 }] });
		};
		const { report, codes, systemsOf } = await load(read);
		expect(report.status).toBe('accepted');
		expect(codes).not.toContain('unknown_field');
		const { emote, mount } = systemsOf('14')!;
		expect(emote![0]!.motion).toEqual({ play: definition.play, parts: definition.parts, persons: 2, music: true });
		expect(JSON.stringify([emote, mount])).not.toMatch(/mesh|materials/i);
		// Not stated is not one person, and not "without music".
		const silent = (await load((f) => read(f, { persons: null, synced_to_music: null }))).systemsOf('14')!.emote![0]!.motion;
		expect(silent).toEqual({ play: definition.play, parts: definition.parts });
		expect((await load()).systemsOf('14')!.emote![0]).not.toHaveProperty('motion');

		expect((await load((f) => read(f, { play: 'int_new' }))).codes).toContain('unknown_value');
		expect((await load((f) => read(f, { persons: 0 }))).report.issues[0]).toMatchObject({ level: 'rejected', code: 'value_contradicts_its_state' });
		expect((await load((f) => read(f, { persons: 'two' }))).report.issues[0]).toMatchObject({ level: 'rejected', code: 'invalid_field' });
		expect((await load((f) => read(f, { parts: [{ phase: 'loop', seconds: '4' }] }))).report.issues[0]).toMatchObject({ level: 'rejected', code: 'invalid_field' });
	}, 20_000);

	it('do not make up the number of a house', async () => {
		const [house] = (await load()).systemsOf('13')!.house!;
		expect(house!.value).toMatchObject({ number: { state: 'not_given' }, purchase: [[{ quantity: given(40) }]] });
	});

	it('attach a festival to its progression, with raw numbers', async () => {
		const { projection } = await load();
		const progression = projection!.entities.find((e) => e.type === 'progression');
		expect(progression).toMatchObject({
			festival: {
				levels: { state: 'confirmed_source', value: 2 },
				rewards: { value: [{ level: 2, entries: [{ target: item('12'), quantity: given(700) }] }] }
			}
		});
	});

	it('keep the variants of a resource apart, and the season as a candidate', async () => {
		expect((await load()).systemsOf('11')!.resource).toMatchObject([
			{
				settings: 1,
				classes: { state: 'confirmed_source', value: [{ group: 'family', ...label }, { group: 'unknown', state: 'no_text' }] },
				season: { state: 'candidate', value: [label] },
				rarity: { state: 'conflict', reasons: ['several_rarity_tags'] }
			},
			{ settings: 3, season: { state: 'not_observed', value: null }, rarity: { state: 'not_observed', value: null } }
		]);
	});

	it('keep the tool with the thing that is harvested', async () => {
		expect((await load()).systemsOf('11')!.harvestSource).toEqual([
			{ settings: 1, tool: { state: 'confirmed_source', value: item('12'), reasons: ['tool_step_meaning_unverified'] } },
			{ settings: 1, tool: { state: 'not_observed', value: null, reasons: [] } }
		]);
	});

	it('keep what the program does with a lower step of the tool', async () => {
		const setting = (f: Fixture, steps: object[] | null, reasons: string[] = []) =>
			Object.assign(at(f, 'harvest_sources', 0).variants[0].tool_setting, { steps, reasons });
		const step = (meaning: string | null, item_id: number | null = 12) => ({ item_id, reference_state: item_id === null ? 'unavailable' : 'resolved', meaning });
		const { systemsOf } = await load((f) => setting(f, [step('required'), step('better_with'), step(null, null)], ['tool_step_lists_no_lower_step']));
		expect(systemsOf('11')!.harvestSource![0]).toEqual({
			settings: 1,
			tool: { state: 'confirmed_source', value: item('12'), reasons: ['tool_step_lists_no_lower_step'] },
			steps: [{ step: item('12'), meaning: 'required' }, { step: item('12'), meaning: 'better_with' }, { step: { state: 'unavailable' }, meaning: null }]
		});
		expect((await load((f) => setting(f, null))).systemsOf('11')!.harvestSource![0]).not.toHaveProperty('steps');
		// Whether it stops somebody is said twice, and must be the same.
		for (const change of [(f: Fixture) => setting(f, [step(null)]), (f: Fixture) => setting(f, [step('required')], ['tool_step_lists_no_lower_step'])])
			expect((await load(change)).report.issues[0]).toMatchObject({ level: 'rejected', code: 'value_contradicts_its_state' });
	});

	it('keep the three numbers of an offering apart', async () => {
		expect((await load()).systemsOf('12')!.offering).toMatchObject([
			{
				recipients: {
					state: 'confirmed_source',
					value: {
						kinds: ['npc', 'spirit', 'unknown'],
						recipients: [{ ref: { type: 'character', id: '21' } }, item('11'), { state: 'unavailable' }]
					}
				},
				suitability: { value: { preferences: [{ preferences: ['favorite'] }], minLevel: 5, maxLevel: null } },
				cost: { state: 'candidate', value: [[{ quantity: given(30) }]] },
				contribution: { state: 'candidate', value: { amount: 70, unit: 'unknown', rewards: [{ quantity: given(900) }] } }
			}
		]);
	});
});

describe('texts of game systems', () => {
	it('of a role with gaps are templates, never texts', async () => {
		const { projection } = await load();
		const role = { type: 'guild_role', id: '71' };
		expect(projection!.entities).toContainEqual({
			...role,
			role: { state: 'confirmed_source', value: { name: true, description: true, permissions: false }, reasons: [] }
		});
		const own = <T extends { ref: object; locale: string }>(rows: T[]) => rows.filter((t) => 'type' in t.ref && t.ref.type === 'guild_role' && t.locale === 'en');
		expect(own(projection!.texts)).toEqual([{ ref: role, part: null, field: 'name', locale: 'en', text: 'Gardener' }]);
		expect(own(projection!.templates)).toEqual([
			{ ref: role, part: null, field: 'description', locale: 'en', segments: ['A ', null, ' tends ', null, ' beds.'] }
		]);
	});

	it('of a role name what fills their gaps, and the numbers stand beside them', async () => {
		const limits = (change: (role: any, states: any) => void = () => {}) => (f: Fixture) => { // eslint-disable-line @typescript-eslint/no-explicit-any
			const own = at(f, 'guild_roles', 0);
			own.role.daily_limits = { NumDailyProposals: 7, NumDailyStashes: 4, NumDailyStorageDeletes: 0 };
			own.states.daily_limits = 'read_in_client';
			for (const t of f.datasets['localization/en']!) if (t.dataset === 'guild_roles' && t.field === 'description') t.text = '<I>{RoleName}</>: {NumDailyStashes} of {NumDailyProposals}, {IntOther}';
			change(own.role, own.states);
		};
		const read = async (change?: Parameters<typeof limits>[0]) => {
			const { report, projection, codes } = await load(limits(change));
			const role = projection?.entities.find((e) => e.type === 'guild_role');
			return { report, codes, limits: role?.type === 'guild_role' ? role.limits : undefined, projection };
		};
		const both = await read();
		expect(both.limits).toEqual({ proposals: 7, stashes: 4, storageDeletes: 0 });
		expect(both.projection!.templates.find((t) => t.ref.type === 'guild_role' && t.locale === 'en')!.segments).toEqual([0, ': ', 2, ' of ', 1, ', ', null]);
		// What nobody can fill stays a gap on the page, as before.
		expect(both.codes).toEqual(['manifest_not_compared_with_an_approved_hash']);
		expect(JSON.stringify(both.projection)).not.toMatch(/NumDaily|RoleName|IntOther/);
		expect((await read((role, states) => ((role.daily_limits = null), (states.daily_limits = 'not_read')))).limits).toBeNull();
		for (const [change, code] of [
			[(role) => (role.daily_limits = null), 'value_contradicts_its_state'],
			[(_, states) => (states.daily_limits = 'not_read'), 'value_contradicts_its_state'],
			[(role) => (role.daily_limits.NumDailyStashes = -1), 'invalid_field']
		] as [Parameters<typeof limits>[0], string][])
			expect((await read(change)).report.issues[0]).toMatchObject({ level: 'rejected', code });
	});

	it('use the name of a festival once, and never two names for one progression', async () => {
		const names = async (change: (f: Fixture) => void) => {
			const { projection, codes } = await load(change);
			return {
				codes,
				names: projection!.texts.filter((t) => t.ref.type === 'progression' && t.field === 'name' && t.locale === 'en').map((t) => t.text)
			};
		};
		const own = (text: string) => (f: Fixture) =>
			// Behind the name of the festival: the order in the file does not matter.
			f.datasets['localization/en']!.push({ dataset: 'progressions', id: 'int_progression', field: 'name', key: 'IntKey_7', text });
		expect((await names(() => {})).names).toEqual(['Lantern Night']);
		expect(await names(own('Lantern Night'))).toMatchObject({ names: ['Lantern Night'], codes: ['manifest_not_compared_with_an_approved_hash'] });
		const other = await names(own('Lantern Path'));
		expect(other.names).toEqual(['Lantern Path']);
		expect(other.codes).toContain('festival_name_differs');
	});
});

describe('a package', () => {
	it('of an older schema is complete without the systems', async () => {
		const { report, projection } = await load(() => {}, withStates);
		expect(report.status).toBe('accepted');
		expect(JSON.stringify(projection)).not.toMatch(/"systems"|"festival"|guild_role/);
	});

	it('of a schema before 58 may lack one of them, and of schema 58 not', async () => {
		expect((await load((f) => delete f.datasets.offerings)).report.status).toBe('accepted');
		const { report } = await load((f) => {
			f.manifest.schema_version = 58;
			delete f.datasets.offerings;
		});
		expect(report.issues[0]).toMatchObject({ level: 'rejected', code: 'missing_dataset', where: 'offerings' });
	});

	it.each<[string, (f: Fixture) => void]>([
		['a state', (f) => (at(f, 'items', 1).placement.state = 'int_new')],
		['a value that was not recorded', (f) => (at(f, 'resources', 0).variants[1].season.state = 'not_recorded')],
		['a value of a movement that was not recorded', (f) => Object.assign(at(f, 'items', 3).mount[0].movement, { state: 'not_recorded', values: [{ int_new: 1 }] })],
		['a movement that has a state for a value', (f) => (at(f, 'items', 3).mount[0].movement.state = 'candidate')],
		['a value of a movement', (f) => (at(f, 'items', 3).mount[0].movement.values = [{ int_new: 1 }])],
		['a side that is only inferred and', (f) => (at(f, 'items', 1).placement.conditions[0].surface = 'air')],
		['a basis of a surface', (f) => (at(f, 'items', 1).placement.surface_basis = 'int_new')],
		['a surface', (f) => (at(f, 'items', 1).placement.conditions[0].surface = 'int_new')],
		['a way to get something', (f) => (at(f, 'items', 3).emote[0].acquisition.ways[0].relation = 'int_new')],
		['a kind of recipient', (f) => (at(f, 'offerings', 0).variants[0].recipients.kinds[0] = 'int_new')],
		['a use of the season', (f) => (at(f, 'resources', 0).states.season_use = 'int_new')],
		['a unit of the contribution', (f) => (at(f, 'offerings', 0).variants[0].contribution.amount_unit = 'int_new')]
	])('with %s that nobody knows is held', async (_, change) => {
		const { report, projection } = await load(change);
		expect(report.status).toBe('held');
		expect(projection).toBeNull();
		expect(report.issues.filter((i) => i.level === 'held').map((i) => i.code)).toEqual(['unknown_value']);
		expect(JSON.stringify(report)).not.toContain('int_new');
	});

	it.each<[string, (f: Fixture) => void]>([
		['footprint', (f) => (at(f, 'items', 1).footprint.state = 'confirmed_source')],
		['season', (f) => (at(f, 'resources', 0).variants[0].season.state = 'confirmed_source')],
		['offering cost', (f) => (at(f, 'offerings', 0).variants[0].offering_cost.state = 'confirmed_source')],
		['contribution', (f) => (at(f, 'offerings', 0).variants[0].contribution.state = 'confirmed_observation')],
		['look', (f) => (at(f, 'items', 3).emote[0].appearance.state = 'confirmed_source')]
	])('that calls an inferred %s confirmed is held', async (_, change) => {
		const { report } = await load(change);
		expect(report.status).toBe('held');
		expect(report.issues.map((i) => i.code)).toContain('candidate_stated_as_confirmed');
	});

	it('may confirm a footprint that was checked in the game', async () => {
		const { report, systemsOf } = await load((f) =>
			Object.assign(at(f, 'items', 1).footprint, { state: 'confirmed_observation', axis_basis: 'checked_in_game', reasons: [] })
		);
		expect(report.status).toBe('accepted');
		expect(systemsOf('12')!.footprint).toMatchObject({ state: 'confirmed_observation', value: { axisBasis: 'checked_in_game' } });
	});

	it('may confirm the directions of a footprint that were read in the client', async () => {
		const { report, systemsOf } = await load((f) =>
			Object.assign(at(f, 'items', 1).footprint, { state: 'confirmed_source', axis_basis: 'read_in_client', reasons: [] })
		);
		expect(report.status).toBe('accepted');
		expect(systemsOf('12')!.footprint).toMatchObject({ state: 'confirmed_source', value: { axisBasis: 'read_in_client' } });
	});

	const whole = (f: Fixture, turns: string[] | undefined, more: object = {}) => {
		const { footprint } = at(f, 'items', 1);
		Object.assign(footprint, { state: 'confirmed_source', axis_basis: 'read_in_client', shape: 'box', shape_state: 'read_in_client', rotation_state: 'read_in_client', reasons: [] }, more);
		footprint.footprints[0].turns = turns;
	};
	it('may have the shape and the turns that were read in the client', async () => {
		const { report, systemsOf } = await load((f) => whole(f, ['by_wall', 'quarter_turns']));
		expect(report.status).toBe('accepted');
		expect(systemsOf('12')!.footprint!.value).toEqual({
			axisBasis: 'read_in_client',
			shape: 'box',
			sizes: [{ depth: 0, width: 3, height: 2, settings: 1, turns: ['quarter_turns', 'by_wall'] }]
		});
	});
	it.each<[string, (f: Fixture) => void]>([
		['no turns', (f) => whole(f, [])],
		['a turn twice', (f) => whole(f, ['by_wall', 'by_wall'])],
		['turns that are missing', (f) => whole(f, undefined)],
		['a shape that was not read', (f) => whole(f, ['by_wall'], { shape_state: 'unknown' })],
		['turns that were not read', (f) => whole(f, ['by_wall'], { rotation_state: 'unknown' })],
		['no shape', (f) => whole(f, ['by_wall'], { shape: null })]
	])('refuse a footprint with %s', async (_, change) => {
		const { report } = await load(change);
		expect(report.status).toBe('rejected');
		expect(report.issues.map((i) => i.code)).toContain('value_contradicts_its_state');
	});

	it('with a new reason is accepted, and the reason is not passed on', async () => {
		const { report, systemsOf, codes } = await load((f) => at(f, 'items', 1).placement.reasons.push('int_new'));
		expect(report.status).toBe('accepted');
		expect(codes).toContain('unknown_reason');
		expect(systemsOf('12')!.placement!.reasons).toEqual([]);
	});

	it.each<[string, string, (f: Fixture) => void]>([
		['a side that was read without the client', 'value_contradicts_its_state', (f) => (at(f, 'items', 1).placement.conditions[0].surface_state = 'read_in_client')],
		['an inferred side of the client', 'value_contradicts_its_state', (f) => (at(f, 'items', 1).placement.surface_basis = 'client_program')],
		['no side in the client', 'value_contradicts_its_state', (f) => {
			const { placement } = at(f, 'items', 1);
			placement.surface_basis = 'client_program';
			Object.assign(placement.conditions[0], { surface: null, surface_state: 'read_in_client' });
		}],
		['a value in a state without one', 'value_contradicts_its_state', (f) => (at(f, 'resources', 0).variants[0].season.state = 'unknown')],
		['no value in a state with one', 'value_contradicts_its_state', (f) => (at(f, 'resources', 0).variants[1].season.state = 'candidate')],
		['a resolved reference without an ID', 'reference_contradicts_its_state', (f) => (at(f, 'harvest_sources', 0).variants[0].tool_setting.tool.item_id = null)],
		['an ID without a state', 'reference_contradicts_its_state', (f) => (at(f, 'items', 2).building[0].materials.options[0][0].reference_state = null)],
		['a resolved reference to nothing', 'resolved_reference_is_missing', (f) => (at(f, 'offerings', 0).variants[0].recipients.recipients[0].recipient_id = 999)],
		['a tool that is no item', 'reference_to_wrong_type', (f) => (at(f, 'harvest_sources', 0).variants[0].tool_setting.tool.item_id = 21)],
		['a tag without a text', 'resolved_reference_is_missing', (f) => (at(f, 'resources', 0).variants[0].season.tag_refs[0].tag = 'int_other')],
		['a number of a house that is not given', 'quantity_contradicts_its_state', (f) => (at(f, 'items', 2).house[0].number = 1)],
		['a resource that is no item', 'record_without_its_item', (f) => (at(f, 'resources', 0).id = 21)],
		['a festival without its progression', 'record_without_its_progression', (f) => (at(f, 'festivals', 0).progression_id = 999)],
		['one ID for two things', 'id_used_twice', (f) => (at(f, 'guild_roles', 0).id = 11)],
		['an entry that names two things', 'entry_names_two_things', (f) => (at(f, 'items', 2).building[0].materials.options[1][0].tag_refs = [{ role: 'all', tag: 'int_tag', reference_state: 'resolved' }])]
	])('with %s is rejected', async (_, code, change) => {
		const { report } = await load(change);
		expect(report.issues[0]).toMatchObject({ level: 'rejected', code });
	});
});

it('the guard refuses an internal name inside a claim', async () => {
	const { projection } = await load();
	const role = projection!.entities.find((e) => e.type === 'guild_role')!;
	Object.assign(role, { role: claim('confirmed_source', { value: 'int_role' }) });
	expect(() => assertPublic(projection!)).toThrow('internal_text_in_projection');
});
