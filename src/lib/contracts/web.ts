/**
 * What the website may know about game data.
 *
 * Every string in a record is an ID made of digits or a word of a closed list below. Text for
 * players exists only in `TextRow.text`. The importer enforces both rules before it returns.
 */
import type { Locale } from './locales.ts';

export const PROJECTION_VERSION = 1;

export const ENTITY_TYPES = [
	'item',
	'character',
	'quest',
	'recipe',
	'progression',
	'collection'
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

/** IDs are strings: they are identifiers, not numbers to calculate with. */
export type EntityRef = { type: EntityType; id: string };

/** Only `resolved` has a ref, so no other state can become a link. */
export type Target =
	| { state: 'resolved'; ref: EntityRef }
	/** The source names something without an ID. */
	| { state: 'unresolved' }
	/** The target exists but is not published. */
	| { state: 'unavailable' }
	/** The source says nothing. */
	| { state: 'not_given' };

/** A missing quantity is unknown: never 0 and never 1. */
export type Quantity = { state: 'given'; value: number } | { state: 'not_given' };

/** One line of a price, material list or reward. */
export type Slot =
	/** `conditional`: a further condition applies that the export only gives as internal tags. */
	| { kind: 'target'; target: Target; conditional: boolean; quantity: Quantity }
	/** One of several things; the export does not identify them by ID. */
	| { kind: 'choice'; options: number; quantity: Quantity }
	/** Anything that meets a condition; the export only gives it as internal tags. */
	| { kind: 'condition'; quantity: Quantity };

export const ACQUISITION_METHODS = [
	'buy',
	'reward_table',
	'craft',
	'level_reward',
	'recipe_bundle',
	'quest_reward',
	'level_unlock'
] as const;
export type AcquisitionMethod = (typeof ACQUISITION_METHODS)[number];

export const VIA_KINDS = [
	'merchant',
	'reward_table',
	'recipe',
	'progression',
	'bundle',
	'quest'
] as const;
export type ViaKind = (typeof VIA_KINDS)[number];

/** `tags`: a candidate through a condition, not a confirmed direct relation. */
export const MATCHES = ['item', 'items', 'tags'] as const;
export type Match = (typeof MATCHES)[number];

export type Acquisition = {
	method: AcquisitionMethod;
	viaKind: ViaKind | 'not_given';
	via: Target;
	match: Match | 'not_given';
	level: number | null;
	/** Pieces given by one purchase, craft or reward. Costs are for all of them. */
	quantity: Quantity;
	costs: Slot[] | null;
};

export const USES = ['quest', 'craft', 'buy', 'gift'] as const;
export const PREFERENCES = ['favorite', 'like', 'dislike'] as const;
export type Preference = (typeof PREFERENCES)[number];

export type ItemUse = {
	use: (typeof USES)[number];
	match: Match | 'not_given';
	/** The quest, the product made or bought, or the character. */
	target: Target;
	merchant: Target;
	quantity: Quantity;
	purchaseQuantity: Quantity;
	preference: Preference | 'not_given';
};

export const CLASSIFICATION_KINDS = [
	'rarity',
	'clothing_part',
	'clothing_style',
	'craft_or_sell',
	'series',
	'decor_category',
	'decor_size',
	'decor_style',
	'decor_utility',
	'tier',
	'resource_family',
	'dye_quality',
	'food'
] as const;

export type WebItem = {
	type: 'item';
	id: string;
	maxStack: Quantity;
	/** Labels are texts with the part `classification` and the same position. */
	classification: { position: number; kind: (typeof CLASSIFICATION_KINDS)[number] }[];
	acquisition: Acquisition[];
	/** What selling gives: one list per sale option. */
	sell: Slot[][];
	uses: ItemUse[];
};

export type GiftRule = {
	preference: Preference;
	direct: Target[];
	/** Items that currently meet the condition. Not a promise that a gift is accepted. */
	candidates: Target[];
	conditional: boolean;
};

export type WebCharacter = {
	type: 'character';
	id: string;
	/** null: no gift information. Not the same as "likes nothing". */
	gifts: GiftRule[] | null;
	progressions: Target[];
};

export type Objective = {
	position: number;
	stage: number;
	order: number;
	target: Target;
	/** Level of a progression target. */
	level: number | null;
	quantity: Quantity;
};

export type WebQuest = {
	type: 'quest';
	id: string;
	giver: Target;
	objectives: Objective[];
	/**
	 * Quests referred to by the completion of a stage. This says nothing about accepting the quest.
	 * null: not given.
	 */
	completionRequires: { stage: number; target: Target; conditional: boolean; quantity: Quantity }[] | null;
	progressions: { target: Target; level: number }[];
	/** One list per reward table; how the tables combine is not given. */
	rewards: Slot[][];
};

export type WebRecipe = {
	type: 'recipe';
	id: string;
	output: Target;
	outputQuantity: Quantity;
	options: { option: number; station: Target; costs: Slot[] }[];
};

export type ProgressionLevel = {
	level: number;
	/** Points of this level, not a running total. The unit is unknown. */
	points: Quantity;
	rewards: Slot[] | null;
	unlocks: Target[];
	quests: Target[];
};

export type WebProgression = {
	type: 'progression';
	id: string;
	character: Target;
	levels: ProgressionLevel[];
};

export const COLLECTION_KINDS = ['set', 'group', 'category'] as const;

export type WebCollection = {
	type: 'collection';
	id: string;
	kind: (typeof COLLECTION_KINDS)[number];
	/** null: this kind of collection has no such field. */
	categories: Target[] | null;
	groups: Target[] | null;
	members: Target[] | null;
	items: Target[] | null;
	rewards: { target: Target; quantity: Quantity }[] | null;
	/** When a reward is granted. */
	grantCondition: 'not_given';
};

/** Shops have no ID in the export, so they are information about a merchant, not an entity. */
export type WebShop = {
	type: 'shop';
	merchant: Target;
	currencies: Target[];
	stock: { target: Target; option: number; quantity: Quantity; costs: Slot[] }[];
};

export type WebEntity =
	| WebItem
	| WebCharacter
	| WebQuest
	| WebRecipe
	| WebProgression
	| WebCollection;

export const TEXT_FIELDS = ['name', 'description', 'bio', 'gift_hint', 'hint', 'title', 'label'] as const;
export type TextField = (typeof TEXT_FIELDS)[number];
export const TEXT_PARTS = ['objective', 'level', 'classification'] as const;

export type TextRow = {
	ref: EntityRef;
	/** null: the text belongs to the entity itself. */
	part: { kind: (typeof TEXT_PARTS)[number]; position: number } | null;
	field: TextField;
	locale: Locale;
	text: string;
};

export type WebProjection = {
	entities: WebEntity[];
	shops: WebShop[];
	texts: TextRow[];
};
