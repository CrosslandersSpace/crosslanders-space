/**
 * Records of a product export, format version 1. PRIVATE: they contain internal names.
 * Nothing under `src/` may import this file; `project.ts` is the only way to the web contract.
 */
import {
	ACQUISITION_METHODS,
	CLASSIFICATION_KINDS,
	COLLECTION_KINDS,
	MATCHES,
	PREFERENCES,
	USES,
	VIA_KINDS
} from '../../src/lib/contracts/web.ts';
import {
	count,
	id,
	ignored,
	key,
	list,
	nullable,
	object,
	oneOf,
	optional,
	text,
	type Decoded,
	type Decoder
} from './decode.ts';

const REFERENCE_STATES = ['resolved', 'unavailable', 'unresolved'] as const;
const referenceState = oneOf(REFERENCE_STATES);
const tags = list(text);

const cost = object({
	item: nullable(key),
	item_id: nullable(id),
	items: nullable(list(key)),
	all_tags: tags,
	any_tags: tags,
	no_tags: tags,
	quantity: nullable(count)
});

const items = object({
	id,
	config_names: list(key),
	catalog: ignored,
	category: ignored,
	labels: ignored,
	preview: ignored,
	series_en: ignored,
	series_ja: ignored,
	sell_income: ignored,
	max_stack: nullable(count),
	classification: list(
		object({ kind: oneOf(CLASSIFICATION_KINDS), group: ignored, tag: key, name_key: nullable(key) })
	),
	acquisition: list(
		object({
			method: oneOf(ACQUISITION_METHODS),
			via_kind: nullable(oneOf(VIA_KINDS)),
			via: nullable(key),
			via_id: nullable(id),
			match: nullable(oneOf(MATCHES)),
			level: nullable(count),
			quantity: nullable(count),
			costs: nullable(list(cost)),
			reward_table: ignored,
			station: ignored
		})
	),
	sell: list(object({ item: ignored, option: count, costs: list(cost) })),
	used_in: list(
		object({
			use: oneOf(USES),
			match: optional(oneOf(MATCHES)),
			quantity: optional(nullable(count)),
			purchase_quantity: optional(nullable(count)),
			quest: optional(nullable(key)),
			quest_id: optional(nullable(id)),
			type: ignored,
			item: optional(nullable(key)),
			item_id: optional(nullable(id)),
			merchant: optional(nullable(key)),
			merchant_id: optional(nullable(id)),
			character: optional(nullable(key)),
			character_id: optional(nullable(id)),
			preference: optional(oneOf(PREFERENCES))
		})
	)
});

const giftRules = list(
	object({
		items: list(object({ item: key, item_id: nullable(id) })),
		matches: list(id),
		all_tags: tags,
		any_tags: tags,
		no_tags: tags
	})
);

const characters = object({
	id,
	name: key,
	labels: ignored,
	progressions: list(key),
	gifts: nullable(
		object({ mode: ignored, accept: ignored, favorite: giftRules, like: giftRules, dislike: giftRules })
	)
});

const quests = object({
	id,
	name: key,
	kind: ignored,
	giver: nullable(key),
	giver_id: nullable(id),
	objectives: list(
		object({
			name: key,
			type: ignored,
			hint_key: ignored,
			stage: count,
			order: count,
			quantity: nullable(count),
			character: nullable(key),
			character_id: nullable(id),
			target_item: nullable(key),
			target_item_id: nullable(id),
			progression: nullable(key),
			level: nullable(count)
		})
	),
	completion_requires: optional(
		list(
			object({
				stage: count,
				quantity: nullable(count),
				quest: optional(nullable(key)),
				quest_id: optional(nullable(id)),
				quest_tags: optional(tags)
			})
		)
	),
	progressions: list(object({ progression: key, level: count })),
	reward_tables: list(key)
});

const recipes = object({
	id,
	name: key,
	output: key,
	output_id: nullable(id),
	options: list(object({ option: count, station: nullable(key), costs: list(cost) }))
});

const progressions = object({
	/** Added with schema 47. */
	id: optional(id),
	name: key,
	name_key: ignored,
	character: nullable(key),
	character_id: nullable(id),
	states: optional(
		object({
			kind: oneOf(['not_given']),
			points_basis: oneOf(['per_level']),
			points_unit: oneOf(['unknown']),
			reward_quantity: oneOf(['raw_entry']),
			title_use: oneOf(['not_given'])
		})
	),
	levels: list(
		object({
			level: count,
			points: nullable(count),
			reward_table: nullable(key),
			name_key: ignored,
			title_key: ignored,
			desc_key: ignored,
			unlock_refs: optional(
				list(object({ item: nullable(key), item_id: nullable(id), reference_state: referenceState }))
			),
			quest_refs: optional(
				list(object({ quest_id: nullable(id), quest: ignored, reference_state: referenceState }))
			),
			// Internal names whatever their state: never used.
			unlocks: ignored,
			quests: ignored
		})
	)
});

const collectionRefs = nullable(
	list(object({ collection_id: nullable(id), reference_state: optional(referenceState) }))
);

const collections = object({
	id,
	name: key,
	name_key: ignored,
	kind: oneOf(COLLECTION_KINDS),
	categories: collectionRefs,
	groups: collectionRefs,
	members: collectionRefs,
	items: nullable(
		list(object({ item: nullable(key), item_id: nullable(id), reference_state: referenceState }))
	),
	rewards: nullable(
		list(
			object({
				type: oneOf(['item']),
				item: nullable(key),
				item_id: nullable(id),
				reference_state: referenceState,
				quantity: nullable(count),
				quantity_state: oneOf(['given', 'not_given'])
			})
		)
	),
	states: object({ categories_basis: oneOf(['game']), grant_condition: oneOf(['not_given']) })
});

const rewardTables = object({
	name: key,
	entries: list(
		object({
			position: count,
			item: nullable(key),
			item_id: nullable(id),
			items: nullable(list(key)),
			all_tags: tags,
			any_tags: tags,
			no_tags: tags,
			matches: ignored,
			quantity: nullable(count)
		})
	)
});

const shops = object({
	name: key,
	character_id: nullable(id),
	item_id: nullable(id),
	currencies: list(object({ item: nullable(key), item_id: nullable(id) })),
	stock: list(
		object({
			item: nullable(key),
			item_id: nullable(id),
			option: count,
			quantity: nullable(count),
			costs: list(cost)
		})
	)
});

const glossary = object({ key, group: ignored });

const ownerId: Decoder<string> = (v, at, ctx) =>
	typeof v === 'number' ? String(id(v, at, ctx)) : key(v, at, ctx);

export const localization = object({ dataset: key, id: ownerId, field: key, key: ignored, text });

export const DATASETS = {
	items,
	characters,
	quests,
	recipes,
	progressions,
	collections,
	reward_tables: rewardTables,
	shops,
	glossary
};
export type DatasetName = keyof typeof DATASETS;

/** Datasets that newer schemas add. Older packages are complete without them. */
export const ADDED_WITH_SCHEMA: Partial<Record<DatasetName, number>> = { collections: 47 };
/** The newest schema whose export was checked against these definitions. */
export const VERIFIED_SCHEMA = 47;

export type Source = { [K in DatasetName]: Decoded<(typeof DATASETS)[K]>[] };
export type SourceText = Decoded<typeof localization>;
export type Cost = Decoded<typeof cost>;
export type ReferenceState = (typeof REFERENCE_STATES)[number];

export function recordKey(name: DatasetName, record: Source[DatasetName][number]): string {
	if (name === 'glossary') return (record as Source['glossary'][number]).key;
	if (name === 'reward_tables' || name === 'shops' || name === 'progressions')
		return (record as { name: string }).name;
	return String((record as { id: number }).id);
}
