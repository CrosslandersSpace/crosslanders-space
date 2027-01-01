/**
 * What the website may know about game data.
 *
 * Every string in a record is an ID made of digits or a word of a closed list below. Text for
 * players exists only in `TextRow.text`. The importer enforces both rules before it returns.
 */
import type { CharacterLore } from './lore.ts';
import type { DialogueTextRow, WebDialogue } from './dialogue.ts';
import type { GiftXp, QuestCandidates, Speaker, StateTexts } from './details.ts';
import type { GuidanceEntity } from './guidance.ts';
import type { ItemLinks, RecipeStations } from './item-links.ts';
import type { ItemNeeds } from './item-needs.ts';
import type { PlantLikes } from './plant-likes.ts';
import type { ListedEntity } from './listed.ts';
import type { Openings, QuestOpenings, Unlock } from './openings.ts';
import type { Playable } from './songs.ts';
import type { Locale } from './locales.ts';
import type { CalendarGuidance, GuideSteps, StatedRelation } from './quest-relations.ts';
import type { ItemFacts, MemberGate, ProgressionFacts, SpecialActivity, StatedPeriod } from './recorded.ts';
import type { Offered } from './offered.ts';
import type { SeenInGame } from './seen.ts';
import type { Stands } from './stands.ts';
import type { Festival, ItemSystems, WebGuildRole } from './systems.ts';

export const PROJECTION_VERSION = 47;

export const ENTITY_TYPES = [
	'item',
	'character',
	'quest',
	'recipe',
	'progression',
	'collection',
	'guild_role',
	'landmark',
	'tournament',
	'tutorial',
	'announcement',
	'shared_goal',
	'bounty',
	'control',
	'setting',
	'sign',
	'chat_expression'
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
	| { state: 'not_given' }
	/** An operator has withdrawn the target. Only the store says so, while a page is read: no export has it. */
	| { state: 'not_shown' };

/**
 * Words that have no public ID, such as tags. The number finds the text in `labels` of the same
 * release. It is not an ID: never store it, link it or compare it between releases.
 */
export const LABEL_GAPS = [
	/** The thing is known, but no language has a text for it. */
	'no_text',
	'unavailable',
	'unresolved',
	/** Several things fit and the export does not say how to word them. */
	'several',
	'not_given',
	/** The export looked and could not tell. */
	'unknown'
] as const;
/** `not_shown`: see `Target`. It is no word of the export, so it is not in the list. */
export type LabelGap = { state: (typeof LABEL_GAPS)[number] | 'not_shown' };
/** `no_text` with a number: which one it is, is known, and that it has no name in any language. */
export type LabelRef = { state: 'resolved'; label: number } | { state: 'no_text'; label: number } | LabelGap;

export const TAG_ROLES = ['all', 'any', 'no'] as const;
/** One part of a condition: the thing must have all / any / none of the labels with this role. */
export type Tag = LabelRef & { role: (typeof TAG_ROLES)[number] };

/** null: this export does not describe the condition. An empty list: there is none. */
export type Tags = Tag[] | null;

/** `unknown`: the source has a bare number. It must never be shown as if its unit were known. */
export const UNIT_STATES = ['not_applicable', 'unknown'] as const;
export type UnitState = (typeof UNIT_STATES)[number];

/**
 * What fills a gap in a hint: the name of an entity, a label, a number, or a stated reason why not.
 * No export says what the game itself fills in, so everything here is inferred. There is no word
 * for a confirmed one until somebody defines how it is confirmed.
 */
export type HintArg =
	| (({ ref: EntityRef } | { label: number } | { value: number; unit: UnitState }) & { state: 'resolved'; basis: 'inferred' })
	| LabelGap;

/** A missing quantity is unknown: never 0 and never 1. */
export type Quantity = { state: 'given'; value: number } | { state: 'not_given' };

/** One line of a price, material list or reward. */
export type Slot =
	/** `conditional`: a condition is named too. How it combines with the target is not confirmed. */
	| { kind: 'target'; target: Target; conditional: boolean; tags: Tags; quantity: Quantity }
	/** One of several things. `items` null: the export only gives their number. */
	| { kind: 'choice'; options: number; items: Target[] | null; quantity: Quantity }
	/**
	 * Anything that meets a condition. `matches` are the published items that do: null is not given,
	 * an empty list means no published item, not that nothing in the game does.
	 */
	| { kind: 'condition'; tags: Tags; matches: Target[] | null; quantity: Quantity };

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

/** What names a table of rewards. `beacon_offering`, `bundle`: an item. */
export const HOLDER_KINDS = ['quest_step', 'tournament', 'shared_goal', 'bounty', 'beacon_offering', 'bundle'] as const;
/** `stage`: only of a step of a quest, from 0. How likely the table gives a thing is not said. */
export type Holder = { kind: (typeof HOLDER_KINDS)[number]; target: Target; stage?: number };
/** Why a price names no shop. */
export const SHOP_REASONS = ['stock_sent_by_server', 'shop_without_record'] as const;

export type Acquisition = {
	method: AcquisitionMethod;
	viaKind: ViaKind | 'not_given';
	via: Target;
	match: Match | 'not_given';
	level: number | null;
	/** Pieces given by one purchase, craft or reward. Costs are for all of them. */
	quantity: Quantity;
	costs: Slot[] | null;
	/** Of a table of rewards: who names it. Absent: that is not known. */
	holders?: Holder[];
	/** The price buys the recipe that makes the item, not the item. Absent: the item, or the export does not tell them apart. */
	gives?: 'recipe';
	/** Only of making: it asks for this at a station of its own, one of a festival. Absent: everywhere else it is made. */
	ownStation?: true;
	/** The price is the one of all shops without their own. That any shop sells it is not said. */
	anyShop?: true;
	/** Only with `anyShop`, and never of a recipe: no shop of the release is known to sell any thing of the same kind and, where it has one, of the same tier. Not that none does. */
	noShopOfKind?: true;
	shopReason?: (typeof SHOP_REASONS)[number];
	/** The program of the client counts so many where the files state no quantity, which stays not given. */
	countedInClient?: number;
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
	'food',
	/** Sorts materials. No time in which one can be had. */
	'season',
	/** A word that the game shows with the item. Without one nothing is said about the item. */
	'shown_term'
] as const;

/** What a thing is, in the order of the catalog. `other`: the export has a category that says none of these. */
export const ITEM_KINDS = ['furniture', 'clothes', 'dye', 'building', 'material', 'food', 'tool', 'gift', 'song', 'emote', 'travel', 'quest', 'other'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** What a player does to get a thing out in the world: with a rod, a pickaxe, from a bramble, a tree and so on. */
export const GATHERINGS = ['fish', 'catch', 'dig', 'mine', 'bramble', 'shear', 'scrub', 'chop', 'tree', 'pick', 'gather'] as const;
export type Gathering = (typeof GATHERINGS)[number];

export type WebItem = {
	type: 'item';
	id: string;
	/** A limit in the game files. What it limits is known only from `checkedLimit`. */
	maxStack: Quantity;
	classification: { kind: (typeof CLASSIFICATION_KINDS)[number]; label: LabelRef }[];
	acquisition: Acquisition[];
	/** Absent: the export has no category of it. */
	kind?: ItemKind;
	/** Absent: no task of the game says it of this kind of thing. Where and when is not known. */
	gathering?: Gathering;
	/** So many ways more are in tables whose names look like tests of the developers. They are not listed. */
	testWays?: number;
	/** What selling gives: one list per sale option. */
	sell: Slot[][];
	uses: ItemUse[];
	/** What it is in systems of the game. Absent: the export says nothing about that. */
	systems?: ItemSystems;
} & ItemFacts & ItemLinks & ItemNeeds & PlantLikes & Openings & Playable & Stands & Offered & SeenInGame;

export type GiftRule = {
	preference: Preference;
	direct: Target[];
	/** Items that currently meet the condition. Not a promise that a gift is accepted. */
	candidates: Target[];
	conditional: boolean;
	tags: Tags;
};

/**
 * What a gift must be for a character to take it, apart from what the character likes. `conditional`
 * with `tags` null: there is a condition, and this export does not describe it.
 */
export type GiftAccept = Pick<GiftRule, 'direct' | 'conditional' | 'tags'>;

export type WebCharacter = {
	type: 'character';
	id: string;
	/** null: no gift information. */
	giftAccept: GiftAccept | null;
	/** null: no gift information. Not the same as "likes nothing". */
	gifts: GiftRule[] | null;
	progressions: Target[];
	/** The export says who speaks in the texts of quests. Absent: it does not, so nothing is known about this person either. */
	speakersRead?: true;
	/** null: the export has no value. Absent: it has no such field. */
	giftXp?: GiftXp | null;
} & CharacterLore & Openings & Stands;

export const OBJECTIVE_KINDS = [
	'harvest',
	'talk',
	'deliver',
	'serenade',
	'contribute',
	'craft',
	'buy',
	'level_up',
	'interact',
	'own_item',
	'event',
	'minigame',
	'place_decor',
	'statistic',
	'finish_quest',
	'give_offering',
	'take_photo',
	'special_condition',
	'remove_item',
	'dye',
	'open_view',
	'open_mail'
] as const;

/**
 * What a value of an objective is about. `place`: the thing where it happens or is measured; `use`: what is worn, held
 * or played, and which of these is not known; `sink`: what takes a contribution; `object`: the thing of a minigame,
 * which has a name in the game files and no ID.
 */
export const THING_SLOTS = [
	'song',
	'emote',
	'counterpart',
	'place',
	'receiver',
	'offered',
	'offered_condition',
	'subject',
	'item',
	'use',
	'sink',
	'dye',
	'station',
	'event_subject',
	'object'
] as const;
/** `players`: how many it takes, oneself included. */
export const NUMBER_SLOTS = ['quantity', 'quality', 'players'] as const;
export const THING_RELATIONS = ['is', 'one_of'] as const;
/** `subject`: number of the subject of a photo, from 0; null if the value is not about one. */
export type ObjectiveThing = { slot: (typeof THING_SLOTS)[number]; subject: number | null } & (
	| { relation: (typeof THING_RELATIONS)[number]; target: Target | { state: 'no_text' } }
	| { relation: (typeof TAG_ROLES)[number]; label: LabelRef }
);
export type ObjectiveNumber = {
	slot: (typeof NUMBER_SLOTS)[number];
	subject: number | null;
	quantity: Quantity;
	unit: UnitState;
};

export const QUEST_KINDS = [
	'campaign',
	'friendship_arc',
	'side_quest',
	'errand',
	'errand_teaching',
	'errand_bounty'
] as const;
export type QuestKind = (typeof QUEST_KINDS)[number];

/** `not_read`: there is an expression that nobody interpreted, perhaps not even about accepting. */
export const ACCEPT_CONDITIONS = ['unknown', 'not_read', 'not_given'] as const;
export const REPEAT_RULES = ['unknown', 'not_given'] as const;

export const NAMED_AS = ['counterpart', 'handed_out'] as const;
/**
 * An item that the settings of an objective name beside its target. `counterpart`: what it is done with. `handed_out`: in
 * the table of rewards that it hands out, so a possible item and no promised one; `listed`: that table asks for tags,
 * and the item is listed as meeting them.
 */
export type NamedItem = { as: (typeof NAMED_AS)[number]; target: Target; listed?: true };

export type Objective = {
	position: number;
	stage: number;
	order: number;
	/** `unknown`: a code nobody has named. `not_given`: the export has no such field. */
	kind: (typeof OBJECTIVE_KINDS)[number] | 'unknown' | 'not_given';
	target: Target;
	targetTags: Tags;
	/** Published items that meet `targetTags`; null if not given. */
	targetMatches: Target[] | null;
	/** What the gaps of a hint template stand for. null: not given, or there is no hint. */
	hintArgs: HintArg[] | null;
	/**
	 * What the objective says beyond its target, as far as it is proven. An empty list means that
	 * nothing is proven, not that there is no further condition. null: the export has no such field.
	 */
	things: ObjectiveThing[] | null;
	numbers: ObjectiveNumber[] | null;
	/** Absent: nothing to say, or the export has no such field. It does not tell the two apart. */
	named?: NamedItem[];
	/** Level of a progression target. */
	level: number | null;
	quantity: Quantity;
	/**
	 * What the quest log counts to, read from the program of the client. `client`: the game files state no number, and
	 * the program takes this one. Never show it like a number of the game files. Absent: nothing says it.
	 */
	required?: { value: number; basis: (typeof REQUIRED_BASES)[number] };
};
export const REQUIRED_BASES = ['files', 'client'] as const;

export type WebQuest = {
	type: 'quest';
	id: string;
	/** `unknown`: none, or one this site does not know. `not_given`: the export has no such field. */
	questKind: QuestKind | 'unknown' | 'not_given';
	giver: Target;
	acceptCondition: (typeof ACCEPT_CONDITIONS)[number];
	repeatRule: (typeof REPEAT_RULES)[number];
	/** The errand list the quest is in; null: in none. */
	errandGroup: LabelRef | null;
	objectives: Objective[];
	/**
	 * Quests referred to by the completion of a stage. This says nothing about accepting the quest.
	 * null: not given.
	 */
	completionRequires:
		| { stage: number; target: Target; conditional: boolean; tags: Tags; quantity: Quantity }[]
		| null;
	progressions: { target: Target; level: number }[];
	/**
	 * Who speaks in the texts of the quest, each once. Nothing about who gives it. One that is not known stays an entry.
	 * Absent: the export has no such field.
	 */
	speakers?: Speaker[];
	/** What the quest guides through, stage by stage. null: it is no guidance. Absent: the export has no such field. */
	guideSteps?: GuideSteps | null;
	/** Words about days. null: there are none. Absent: the export has no such field. */
	calendarGuidance?: CalendarGuidance | null;
	statedPeriods?: StatedPeriod[];
	/** Further connections that the quest states. Absent: the export has no such field. */
	relations?: StatedRelation[];
	/** What an objective is named for. null: the export says nothing about this quest. Absent: it has no such field. */
	memberGate?: MemberGate | null;
	specialActivity?: SpecialActivity | null;
	/** One list per reward table; how the tables combine is not given. */
	rewards: Slot[][];
} & QuestCandidates & QuestOpenings & SeenInGame;

export type WebRecipe = {
	type: 'recipe';
	id: string;
	output: Target;
	outputQuantity: Quantity;
	options: { option: number; station: Target; costs: Slot[] }[];
} & RecipeStations & SeenInGame;

export type ProgressionLevel = {
	level: number;
	/** Points of this level, not a running total. The unit is unknown. */
	points: Quantity;
	rewards: Slot[] | null;
	unlocks: Unlock[];
	quests: Target[];
	/** Its name or title exists and cannot be shown in any language. */
	withheld?: TextField[];
};

/** What a progression belongs to. */
export const PROGRESSION_KINDS = ['character', 'festival', 'guild', 'house'] as const;
export type ProgressionKind = (typeof PROGRESSION_KINDS)[number];

export type WebProgression = {
	type: 'progression';
	id: string;
	/** `unknown`: none stated, several stated, or one this site does not know. `not_given`: no such field. */
	progressionKind: ProgressionKind | 'unknown' | 'not_given';
	character: Target | { state: 'several' };
	/** Who the settings for gifts name for it: people and things. Absent: the export has no such field. */
	holders?: Target[];
	/** Texts about a state by level. null: the export has none. Absent: it has no such field. */
	stateTexts?: StateTexts | null;
	levels: ProgressionLevel[];
	/** Only of a festival, and only if the export describes it. */
	festival?: Festival;
} & ProgressionFacts & SeenInGame;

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
} & SeenInGame;

/** Shops have no ID in the export, so they are information about a merchant, not an entity. */
export type WebShop = {
	type: 'shop';
	merchant: Target;
	/** The title of its menu. Absent: the export names none. Several shops can have the same. */
	name?: LabelRef;
	currencies: Target[];
	/** `countedInClient`: as in `Acquisition`. */
	stock: { target: Target; option: number; quantity: Quantity; countedInClient?: number; costs: Slot[] }[];
};

/**
 * `nameWithheld`: there is a name, but in every language it is unfinished or internal. Such a thing is in no list of
 * names, is not found and not linked. Without this and without a name it simply has none, and is shown as such.
 * `withheld`: its other texts that exist and cannot be shown in any language. Neither says why.
 */
export type WithheldTexts = { nameWithheld?: true; withheld?: TextField[] };
export type WebEntity = (WebItem
	| WebCharacter
	| WebQuest
	| WebRecipe
	| WebProgression
	| WebCollection
	| WebGuildRole
	| GuidanceEntity
	| ListedEntity) & WithheldTexts;

export const TEXT_FIELDS = [
	'name',
	'description',
	'bio',
	'gift_hint',
	'hint',
	'title',
	'permissions',
	/** What is written on the button of an announcement. */
	'button',
	/** One message of a tutorial, for each kind of input. */
	'message_default',
	'message_gamepad',
	'message_keyboard',
	'message_touch',
	/** Of a quest: its whole dialogue. It is no text of the records, but it is withdrawn like one. */
	'dialogue'
] as const;
export type TextField = (typeof TEXT_FIELDS)[number];
export const TEXT_PARTS = ['objective', 'level', 'message'] as const;

export type TextRow = {
	ref: EntityRef;
	/** null: the text belongs to the entity itself. */
	part: { kind: (typeof TEXT_PARTS)[number]; position: number } | null;
	field: TextField;
	locale: Locale;
	text: string;
};

/** What the original shows about one text in one language. */
export const TEXT_STATES = ['unfinished', 'internal_text', 'internal_name'] as const;
/** What holds for a text in all languages, because its English original is marked. */
export const DISPLAY_STATES = ['unfinished', 'internal_text'] as const;

/**
 * A text that exists and is not shown. The two states answer different questions: a translation can
 * be complete (`textState` null) while its key is unfinished. The text itself stays in the export.
 * For checks on the server only: a page treats it like any missing text.
 */
export type TextStateRow = Omit<TextRow, 'text'> & {
	textState: (typeof TEXT_STATES)[number] | null;
	displayState: (typeof DISPLAY_STATES)[number] | null;
};

/**
 * A text with gaps. It is not finished text: show it only through `fillTemplate`. A number is a
 * position in `hintArgs`, or in `ROLE_GAPS` for a guild role; null is a gap the export says nothing about.
 */
export type TemplateRow = Omit<TextRow, 'text'> & { segments: (string | number | null)[] };

export type LabelRow = { label: number; locale: Locale; text: string };

/** Digits and dots, as in a version number. Anything else is not shown. */
export const GAME_VERSION = /^\d+(\.\d+){1,3}$/;

export type WebRelease = {
	/** The game version the data was read from; null: not known. */
	gameVersion: string | null;
};

/** What the game itself calls a kind of quest. */
export type KindRow = { questKind: QuestKind; locale: Locale; text: string };

export type WebProjection = {
	/** null: invented sample data, not a release. */
	release: WebRelease | null;
	entities: WebEntity[];
	shops: WebShop[];
	texts: TextRow[];
	templates: TemplateRow[];
	labels: LabelRow[];
	kinds: KindRow[];
	/** No row here has a row in `texts` or `templates`. */
	textStates: TextStateRow[];
	/** Conversations of quests. Only the page of the dialogue of one quest reads them. */
	dialogues: WebDialogue[];
	dialogueTexts: DialogueTextRow[];
};
