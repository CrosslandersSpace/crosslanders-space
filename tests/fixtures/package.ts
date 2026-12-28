/** Builds a small export package. Every name, ID and number here is invented. */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { zstdCompressSync } from 'node:zlib';

// Loose on purpose: tests put wrong things in here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
export type Fixture = {
	datasets: Record<string, Row[]>;
	manifest: Row;
	validation: Row;
	/** The list of changes; null: one line. */
	changes: Row[] | null;
	/** Changes to the finished files, after sizes and hashes were taken. */
	tamper: (files: Map<string, Buffer>) => void;
	/** Changes to the finished manifest. */
	seal: (manifest: Row) => void;
};

const none = { all_tags: [], any_tags: [], no_tags: [] };
export const cost = (over: Row = {}): Row => ({
	item: 'int_pebble',
	item_id: 11,
	items: null,
	quantity: 2,
	...none,
	...over
});

const objective = (name: string, over: Row): Row => ({
	name,
	type: 1,
	hint_key: 'IntHintKey',
	stage: 0,
	order: 1,
	quantity: null,
	character: null,
	character_id: null,
	target_item: null,
	target_item_id: null,
	progression: null,
	level: null,
	...over
});

export function fixture(): Fixture {
	const item = (id: number, name: string): Row => ({
		id,
		config_names: [name],
		catalog: 'IntCatalog',
		category: 'IntCategory',
		labels: ['int_label'],
		preview: null,
		series_en: null,
		series_ja: null,
		sell_income: [],
		max_stack: 99,
		classification: [],
		acquisition: [],
		sell: [],
		used_in: []
	});
	const lamp = item(12, 'int_lamp');
	lamp.classification = [{ kind: 'rarity', group: 'int_group', tag: 'int_tag', name_key: 'IntTagKey' }];
	lamp.acquisition = [
		{
			method: 'buy',
			via_kind: 'merchant',
			via: 'int_trader',
			via_id: 21,
			match: null,
			level: null,
			quantity: null,
			reward_table: null,
			station: 'int_trader',
			costs: [
				cost(),
				cost({ item: null, item_id: null, items: ['int_a', 'int_b'] }),
				cost({ item: null, item_id: null, any_tags: ['int_tag'] })
			]
		},
		{
			method: 'quest_reward',
			via_kind: 'quest',
			via: 'IntQuest_Hidden',
			via_id: 999,
			match: 'tags',
			level: null,
			quantity: 3,
			reward_table: 'int_table',
			station: null,
			costs: null
		}
	];
	lamp.used_in = [
		{ use: 'quest', match: 'item', quantity: 1, quest: 'IntQuest_One', quest_id: 31, type: 7 },
		{ use: 'gift', character: 'int_trader', character_id: 21, preference: 'like' }
	];

	const rule = (items: Row[], matches: number[], any_tags: string[] = []) => [
		{ items, matches, all_tags: [], any_tags, no_tags: [] }
	];
	const collection = (id: number, kind: string, over: Row): Row => ({
		id,
		name: `int_collection_${id}`,
		name_key: 'IntCollectionKey',
		kind,
		categories: null,
		groups: null,
		members: null,
		items: null,
		rewards: null,
		states: { categories_basis: 'game', grant_condition: 'not_given' },
		...over
	});
	const texts = (suffix: string): Row[] => [
		{ dataset: 'items', id: 11, field: 'name', key: 'IntKey_1', text: `Pebble${suffix}` },
		{ dataset: 'items', id: 12, field: 'name', key: 'IntKey_2', text: `Moss <I>Lamp</>${suffix}` },
		{ dataset: 'characters', id: 21, field: 'name', key: 'IntKey_3', text: `Odo${suffix}` },
		{ dataset: 'quests', id: 31, field: 'name', key: 'IntKey_4', text: `Light the Path${suffix}` },
		{ dataset: 'objectives', id: 'IntQuest_One/int_objective_1', field: 'hint', key: 'IntKey_5', text: `Bring a lamp${suffix}` },
		{ dataset: 'progression_levels', id: 'int_progression#2', field: 'title', key: 'IntKey_6', text: `Good neighbour${suffix}` },
		{ dataset: 'tags', id: 'int_tag', field: 'name', key: 'IntTagKey', text: `Common${suffix}` },
		{ dataset: 'glossary', id: 'IntTerm', field: 'text', key: 'IntTerm', text: `Term${suffix}` }
	];

	return {
		datasets: {
			items: [item(11, 'int_pebble'), lamp],
			characters: [
				{
					id: 21,
					name: 'int_trader',
					labels: [],
					progressions: ['int_progression'],
					gifts: {
						mode: 0,
						accept: { items: [], ...none },
						favorite: rule([{ item: 'int_lamp', item_id: 12 }], [12]),
						like: rule([], [11, 998], ['int_tag']),
						dislike: rule([], [])
					}
				},
				{ id: 22, name: 'int_stranger', labels: [], progressions: [], gifts: null }
			],
			quests: [
				{
					id: 31,
					name: 'IntQuest_One',
					kind: 1,
					giver: 'int_nobody',
					giver_id: null,
					objectives: [
						objective('int_objective_1', { quantity: 4, target_item: 'int_lamp', target_item_id: 12 }),
						objective('int_objective_2', { order: 2, character: 'int_ghost' }),
						objective('int_objective_3', { order: 3 })
					],
					completion_requires: [{ stage: 0, quantity: 1, quest: 'IntQuest_Two', quest_id: 32 }],
					progressions: [{ progression: 'int_progression', level: 2 }],
					reward_tables: ['int_table']
				},
				{
					id: 32,
					name: 'IntQuest_Two',
					kind: 1,
					giver: null,
					giver_id: null,
					objectives: [],
					progressions: [],
					reward_tables: []
				}
			],
			recipes: [
				{
					id: 41,
					name: 'int_recipe',
					output: 'int_lamp',
					output_id: 12,
					options: [{ option: 0, station: 'int_station', costs: [cost()] }]
				}
			],
			progressions: [
				{
					id: 51,
					name: 'int_progression',
					name_key: null,
					character: 'int_trader',
					character_id: 21,
					states: {
						kind: 'not_given',
						points_basis: 'per_level',
						points_unit: 'unknown',
						reward_quantity: 'raw_entry',
						title_use: 'not_given'
					},
					levels: [
						{
							level: 1,
							points: null,
							reward_table: null,
							name_key: 'IntLevelKey',
							title_key: null,
							desc_key: null,
							unlocks: [],
							quests: [],
							unlock_refs: [],
							quest_refs: []
						},
						{
							level: 2,
							points: 0,
							reward_table: 'int_table',
							name_key: 'IntLevelKey',
							title_key: 'IntTitleKey',
							desc_key: null,
							unlocks: ['unlock_secret_one', 'unlock_secret_two', 'unlock_secret_three'],
							quests: ['IntQuest_One'],
							unlock_refs: [
								{ item: 'int_lamp', item_id: 12, reference_state: 'resolved' },
								{ item: null, item_id: null, reference_state: 'unavailable' },
								{ item: null, item_id: null, reference_state: 'unresolved' }
							],
							quest_refs: [{ quest_id: 31, reference_state: 'resolved' }]
						}
					]
				}
			],
			collections: [
				collection(61, 'set', {
					categories: [{ collection_id: 63 }],
					groups: [{ collection_id: 62 }],
					items: [{ item: 'int_lamp', item_id: 12, reference_state: 'resolved' }],
					rewards: [
						{ type: 'item', item: 'int_pebble', item_id: 11, reference_state: 'resolved', quantity: 5, quantity_state: 'given' },
						{ type: 'item', item: 'int_pebble', item_id: 11, reference_state: 'resolved', quantity: null, quantity_state: 'not_given' },
						{ type: 'item', item: null, item_id: null, reference_state: 'unavailable', quantity: null, quantity_state: 'not_given' }
					]
				}),
				collection(62, 'group', {
					categories: [{ collection_id: 63 }],
					members: [{ collection_id: 61, reference_state: 'resolved' }]
				}),
				collection(63, 'category', { members: [{ collection_id: 62, reference_state: 'resolved' }] })
			],
			reward_tables: [
				{
					name: 'int_table',
					entries: [{ ...cost({ item: 'int_lamp', item_id: 12, quantity: 1 }), position: 0, matches: [12] }]
				}
			],
			shops: [
				{
					name: 'int_shop',
					character_id: null,
					item_id: null,
					currencies: [{ item: 'int_pebble', item_id: 11 }],
					stock: [{ item: 'int_lamp', item_id: 12, option: 0, quantity: null, costs: [cost()] }]
				}
			],
			glossary: [{ key: 'IntTerm', group: 'IntGroup' }],
			'localization/en': texts(''),
			'localization/ja': texts('(架空)')
		},
		manifest: {
			format: 'cdb-export',
			format_version: 1,
			mode: 'full',
			compression: 'zstd',
			cdb_version: '0.0.1',
			schema_version: 47,
			dataset_revision: 1,
			base_revision: null,
			release_key: 'a'.repeat(64),
			game_version: '0.0',
			config_sha256: 'b'.repeat(64),
			assets: ''
		},
		validation: {
			integrity_check: 'ok',
			foreign_key_violations: 0,
			unresolved_references: 0,
			references_to_unpublished: 0,
			references_to_unpublished_examples: [],
			publication_rules_sha256: 'c'.repeat(64)
		},
		changes: null,
		tamper: () => {},
		seal: () => {}
	};
}

const jsonl = (rows: unknown[]) => Buffer.from(rows.map((r) => `${JSON.stringify(r)}\n`).join(''));

/** The finished files of a package by their paths. */
export function filesOf(f: Fixture): Map<string, Buffer> {
	const files = new Map<string, Buffer>();
	const entries: Row[] = [];
	const add = (path: string, data: Buffer, extra: Row) => {
		files.set(path, data);
		entries.push({
			path,
			bytes: data.length,
			sha256: createHash('sha256').update(data).digest('hex'),
			...extra
		});
	};
	const records: Record<string, number> = {};
	for (const [dataset, rows] of Object.entries(f.datasets)) {
		const path = dataset.includes('/') ? dataset : `data/${dataset}`;
		add(`${path}.jsonl.zst`, zstdCompressSync(jsonl(rows)), { dataset, records: rows.length });
		records[dataset] = rows.length;
	}
	const changes = f.changes ?? [{ change: 'added', dataset: 'items', id: '11', revision: 1 }];
	add('changes.jsonl', jsonl(changes), { records: changes.length });
	add('validation.json', Buffer.from(JSON.stringify({ records, ...f.validation })), {});
	const total = Object.values((f.validation.records as Record<string, number> | undefined) ?? records).reduce((a, b) => a + b, 0);
	const manifest = {
		...f.manifest,
		records: f.manifest.mode === 'delta' ? total : Object.values(records).reduce((a, b) => a + b, 0),
		revision_changes: f.manifest.mode === 'delta' ? { added: 0, changed: 0, retired: 0 } : { added: changes.length, changed: 0, retired: 0 },
		files: entries
	};
	f.seal(manifest);
	files.set('manifest.json', Buffer.from(JSON.stringify(manifest)));
	f.tamper(files);
	return files;
}

/** Into a new temporary directory. All at once: one after the other, each file waits for a scanner of viruses. */
export async function writePackage(files: Map<string, Buffer>): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), 'space-fixture-'));
	for (const folder of new Set([...files.keys()].map((path) => dirname(join(root, path))))) await mkdir(folder, { recursive: true });
	await Promise.all([...files].map(([path, data]) => writeFile(join(root, path), data)));
	return root;
}

/** Writes the package to a temporary directory, runs `use`, and removes it again. */
export async function withPackage<T>(f: Fixture, use: (root: string) => Promise<T>): Promise<T> {
	const root = await writePackage(filesOf(f));
	try {
		return await use(root);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
}

/** Adds the reference fields that later packages of schema 47 have. */
export function withReferences(f: Fixture): void {
	const tag = { role: 'any', reference_state: 'resolved', tag: 'int_tag' };
	const lampCosts = f.datasets.items![1]!.acquisition[0].costs;
	for (const c of [...lampCosts, f.datasets.shops![0]!.stock[0].costs[0], f.datasets.recipes![0]!.options[0].costs[0]])
		Object.assign(c, { tag_refs: [], matches: null });
	Object.assign(lampCosts[2], {
		no_tags: ['int_nameless'],
		tag_refs: [tag, { role: 'no', reference_state: 'no_text', tag: null }],
		matches: [11]
	});
	Object.assign(f.datasets.recipes![0]!, {
		output_quantity: null,
		output_quantity_state: 'not_given'
	});
	const [one, two] = f.datasets.quests!;
	const states = { kind: 'unknown_code', accept_condition: 'unknown', repeat_rule: 'unknown' };
	Object.assign(one!, {
		states: { ...states, accept_condition: 'not_read' },
		errand_group_ref: { reference_state: 'resolved', tag: 'int_tag' }
	});
	Object.assign(two!, { states, errand_group_ref: null });
	one!.completion_requires[0].quest_tag_refs = null;
	const ref = (dataset: string, id: number | string) => ({ dataset, id, field: 'name' });
	const arg = (name: string, reference_state: string, r: Row | null = null) => ({
		name,
		source: 'target',
		reference_state,
		ref: r
	});
	const plain = { target_tag_refs: [], target_matches: null };
	Object.assign(one!.objectives[0], {
		...plain,
		type_name: 'Deliver',
		hint_args: [arg('thingName', 'resolved', ref('items', 12)), arg('kindName', 'resolved', ref('tags', 'int_tag'))]
	});
	Object.assign(one!.objectives[1], {
		target_tag_refs: [tag],
		target_matches: [],
		type_name: null,
		hint_args: ['several', 'no_text', 'unavailable', 'unresolved', 'not_given', 'unknown'].map((s, i) =>
			arg(`gap${'abcdef'[i]}`, s)
		)
	});
	Object.assign(one!.objectives[2], { ...plain, type_name: 'Talk', hint_args: null });
	for (const [locale, words] of [
		['en', ['Bring {thingName} of the {kindName} sort', 'Find {gapa} or {gapb}']],
		['ja', ['{kindName}の{thingName}を届ける', '{gapa}を探す']]
	] as const)
		words.forEach((text, i) => {
			const rows = f.datasets[`localization/${locale}`]!;
			const id = `IntQuest_One/int_objective_${i + 1}`;
			const known = rows.find((r) => r.id === id);
			if (known) known.text = text;
			else rows.push({ dataset: 'objectives', id, field: 'hint', key: 'IntKey_9', text });
		});
}

/** Adds what the final exports of schema 47 state about IDs, choices, matches and texts. */
export function withStates(f: Fixture): void {
	withReferences(f);
	const lamp = f.datasets.items![1]!;
	const costs = [
		...lamp.acquisition[0].costs,
		f.datasets.shops![0]!.stock[0].costs[0],
		f.datasets.recipes![0]!.options[0].costs[0]
	];
	for (const c of costs)
		Object.assign(c, { item_reference_state: c.item_id === null ? null : 'resolved', item_refs: null });
	costs[1].item_refs = [
		{ item: 'int_a', item_id: 11, reference_state: 'resolved' },
		{ item: 'int_b', item_id: null, reference_state: 'unavailable' }
	];
	lamp.acquisition[0].via_reference_state = 'resolved';
	Object.assign(lamp.acquisition[1], { via_id: null, via_reference_state: 'unavailable' });
	const [one, two, three] = f.datasets.quests![0]!.objectives;
	for (const o of [one, two, three])
		Object.assign(o, { target_item_reference_state: o.target_item_id ? 'resolved' : null, target_match_state: null });
	two.target_match_state = 'not_published';
	for (const o of [one, two])
		for (const a of o.hint_args)
			a.basis = ['not_given', 'unknown'].includes(a.reference_state) ? null : 'inferred';
	const tag = { role: 'any', reference_state: 'resolved', tag: 'int_tag' };
	Object.assign(f.datasets.characters![0]!.gifts.accept, {
		any_tags: ['int_tag', 'int_unnamed'],
		tag_refs: [tag, { role: 'any', reference_state: 'no_text', tag: null }]
	});
	f.datasets.characters![0]!.gifts.like[0].tag_refs = [tag];
	f.datasets.characters![0]!.gifts.like[0].matches = [11];
	f.datasets.reward_tables![0]!.entries.push({
		...cost({ item: null, item_id: null, any_tags: ['int_tag'], quantity: 1 }),
		position: 1,
		matches: [11],
		tag_refs: [tag]
	});
}

/** Adds number arguments and the values of objectives, in every state, to quest 32. */
export function withValues(f: Fixture): void {
	withStates(f);
	for (const o of f.datasets.quests![0]!.objectives) Object.assign(o, { value_targets: [], value_numbers: [] });
	const ref = (dataset: string, id: number | string) => ({ dataset, id, field: 'name' });
	const target = (slot: string, relation: string, reference_state: string, r: Row | null = null, subject: number | null = null) =>
		({ slot, subject, relation, reference_state, ref: r });
	const number = (slot: string, value: number | null, unit_state = 'not_applicable', subject: number | null = null) =>
		({ slot, subject, state: value === null ? 'not_given' : 'given', value, unit_state });
	const goal = (n: number, type_name: string, rest: Row) =>
		objective(`int_value_${n}`, {
			order: n,
			type_name,
			target_tag_refs: [],
			target_matches: null,
			target_item_reference_state: null,
			target_match_state: null,
			hint_args: null,
			value_targets: [],
			value_numbers: [],
			...rest
		});
	const amount = (name: string, value: number, unit_state: string) =>
		({ name, source: 'quantity', basis: 'inferred', reference_state: 'resolved', ref: null, value, unit_state });
	f.datasets.quests![1]!.objectives = [
		goal(1, 'Stat', {
			hint_args: [amount('int_count', 25, 'not_applicable'), amount('int_weight', 350, 'unknown')],
			value_targets: [target('place', 'is', 'unresolved')],
			value_numbers: [number('quantity', 25), number('quality', 350, 'unknown')]
		}),
		goal(2, 'Serenade', {
			value_targets: [
				target('counterpart', 'is', 'resolved', ref('characters', 21)),
				target('song', 'one_of', 'resolved', ref('items', 11)),
				target('song', 'one_of', 'unavailable'),
				target('emote', 'all', 'resolved', ref('tags', 'int_tag'))
			]
		}),
		goal(3, 'TakePhoto', {
			value_targets: [
				target('subject', 'is', 'no_text', null, 0),
				target('subject', 'any', 'no_text', null, 1),
				target('subject', 'no', 'unavailable', null, 1),
				target('subject', 'no', 'unresolved', null, 1)
			],
			value_numbers: [number('quantity', null, 'not_applicable', 0), number('quantity', 2, 'not_applicable', 1)]
		}),
		goal(4, 'GiveOffering', {}),
		goal(5, 'OnDyed', {
			value_targets: [target('dye', 'any', 'resolved', ref('tags', 'int_tag')), target('station', 'is', 'resolved', ref('items', 12))]
		}),
		goal(6, 'Minigame', { value_targets: [target('object', 'is', 'unresolved')] }),
		goal(7, 'ExpressionConditionMet', { value_numbers: [number('players', 5)] }),
		goal(8, 'QuestEntityInteract', { value_targets: [target('item', 'is', 'resolved', ref('items', 12))], value_numbers: [number('quantity', 3)] }),
		goal(9, 'Stat', { value_targets: [target('use', 'one_of', 'resolved', ref('items', 11)), target('use', 'all', 'resolved', ref('tags', 'int_tag'))] }),
		goal(10, 'ContributeSink', { value_targets: [target('sink', 'no', 'resolved', ref('tags', 'int_tag'))] }),
		goal(11, 'UserEvent', { value_targets: [target('event_subject', 'is', 'unavailable')] })
	];
	f.datasets['localization/en']!.push({
		dataset: 'objectives',
		id: 'IntQuest_Two/int_value_1',
		field: 'hint',
		key: 'IntKey_20',
		text: 'Gather {int_count} heavier than {int_weight}'
	});
}
