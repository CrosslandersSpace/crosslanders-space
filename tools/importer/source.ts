/**
 * Records of a product export, format version 1. PRIVATE: they contain internal names.
 * Nothing under `src/` may import this file; `project.ts` is the only way to the web contract.
 */
import { CALENDAR_EXPRESSIONS } from '../../src/lib/contracts/quest-relations.ts';
import type { ProgressionKind, QuestKind } from '../../src/lib/contracts/web.ts';
import {
	ACQUISITION_METHODS,
	CLASSIFICATION_KINDS,
	COLLECTION_KINDS,
	DISPLAY_STATES,
	HOLDER_KINDS,
	LABEL_GAPS,
	MATCHES,
	NAMED_AS,
	NUMBER_SLOTS,
	PREFERENCES,
	PROGRESSION_KINDS,
	SHOP_REASONS,
	TAG_ROLES,
	TEXT_STATES,
	THING_RELATIONS,
	THING_SLOTS,
	UNIT_STATES,
	USES,
	VIA_KINDS,
	type OBJECTIVE_KINDS
} from '../../src/lib/contracts/web.ts';
import {
	count,
	flag,
	id,
	ignored,
	int,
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
import { guidanceDatasets, GUIDANCE_SCHEMA } from './guidance-source.ts';
import { listedDatasets, LISTED_SCHEMA } from './listed-source.ts';
import { giftXp, questCandidates, statusMessages } from './details-source.ts';
import { itemLinks, recipeStations } from './item-links-source.ts';
import { itemNeeds } from './item-needs-source.ts';
import { plantLikes } from './plant-likes-source.ts';
import { levelFeature, openedBy, questUnlocks } from './openings-source.ts';
import { standsIn } from './stands-source.ts';
import { playable } from './songs-source.ts';
import { characterLore, questConnections } from './lore-source.ts';
import { giverRef, namedRefs, speakerRefs, targetRefs } from './named-refs.ts';
import { guideStep } from './quest-links.ts';
import { claimed } from './claim-source.ts';
import { dialogues } from './dialogue-source.ts';
import { memberGate, progressionFacts, questEvent, statedPeriods } from './recorded-source.ts';
import { offeredFields, readingDatasets } from './offered-source.ts';
import { inferredFromGame, seenInGame } from './seen-source.ts';
import { Rejected } from './problems.ts';
import { itemSystems, systemDatasets, SYSTEMS_SCHEMA } from './systems-source.ts';

const REFERENCE_STATES = ['resolved', 'unavailable', 'unresolved'] as const;
const referenceState = oneOf(REFERENCE_STATES);
const quantityState = oneOf(['given', 'not_given']);
const MATCH_STATES = ['published', 'partly_published', 'not_published', 'nothing_in_config'] as const;
const tags = list(text);

/**
 * References for readers, added within schema 47. All of them share these states, and a package
 * without the field is valid. A new field of this kind needs one line here and one in project.ts.
 */
const labelState = oneOf(['resolved', ...LABEL_GAPS]);
/** What a reference without a text is of. Private like `tag`: a tag gets the number of its label instead. */
export const targetRef: Decoder<{ dataset: string; id: string } | undefined> = (v, at, ctx) =>
	optional(object({ dataset: key, id: (id, where, c) => ownerId(id, where, c) }))(v, at, ctx);
export type TargetRef = NonNullable<ReturnType<typeof targetRef>>;
const labelRef = object({ reference_state: labelState, tag: nullable(key), target_ref: targetRef });
const tagRefs = optional(
	nullable(list(object({ role: oneOf(TAG_ROLES), reference_state: labelState, tag: nullable(key), target_ref: targetRef })))
);
const matches = optional(nullable(list(id)));

/** A tag condition: internal tags, and the same tags as references if the export has them. */
const condition = { all_tags: tags, any_tags: tags, no_tags: tags, tag_refs: tagRefs };

/** The state of an ID, null when nothing is named or the thing has no ID field. Absent in older exports. */
const idState = optional(nullable(referenceState));

const cost = object({
	item: nullable(key),
	item_id: nullable(id),
	item_reference_state: idState,
	items: nullable(list(key)),
	/** The things of `items`, in the same order. */
	item_refs: optional(
		nullable(
			list(
				object({
					item: ignored,
					item_id: nullable(id),
					reference_state: oneOf([...REFERENCE_STATES, 'no_text']),
					target_ref: targetRef
				})
			)
		)
	),
	...condition,
	matches,
	quantity: nullable(count)
});

/** The files state no quantity there. The program counts with this one. */
const inClient = optional(nullable(object({ value: count, basis: oneOf(['program']), at: ignored })));

const items = object({
	id,
	config_names: list(key),
	catalog: optional(nullable(key)),
	category: optional(nullable(key)),
	preview: ignored,
	series_en: ignored,
	series_ja: ignored,
	sell_income: ignored,
	max_stack: nullable(count),
	classification: list(
		object({ kind: oneOf(CLASSIFICATION_KINDS), group: ignored, tag: key, name_key: nullable(key) })
	),
	/** Tags whose word the game shows. */
	shown_terms: optional(nullable(list(key))),
	series_term: optional(nullable(key)),
	reward_table_ways: ignored,
	acquisition: list(
		object({
			method: oneOf(ACQUISITION_METHODS),
			via_kind: nullable(oneOf(VIA_KINDS)),
			via: nullable(key),
			via_id: nullable(id),
			via_reference_state: idState,
			match: nullable(oneOf(MATCHES)),
			level: nullable(count),
			quantity: nullable(count),
			costs: nullable(list(cost)),
			reward_table: ignored,
			/** The name of the table looks like a test of the developers. */
			table_kind: optional(nullable(object({ value: oneOf(['test']), state: oneOf(['candidate']), basis: ignored }))),
			/** Without: nobody knows what names the table. Its name proves nothing. */
			held_by: optional(
				nullable(list(object({ kind: oneOf(HOLDER_KINDS), ref: object({ dataset: key, id }), objective: ignored, stage: optional(nullable(count)), order: ignored })))
			),
			gives: optional(nullable(oneOf(['item', 'recipe']))),
			price_for: optional(nullable(oneOf(['named_shop', 'shops_without_own_price']))),
			shop_reason: optional(nullable(oneOf(SHOP_REASONS))),
			quantity_in_client: inClient,
			station: optional(nullable(key))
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
	),
	...itemSystems,
	...itemLinks,
	...itemNeeds,
	...plantLikes,
	inferred_from_game: inferredFromGame,
	...openedBy,
	...standsIn,
	...playable,
	seen_in_game: seenInGame(
		'works_as_text_says',
		'on_floor',
		'on_wall',
		'on_ceiling',
		'on_table',
		'at_waystation',
		'footprint_width',
		'footprint_depth',
		'same_speed_as',
		'stated_source',
		'one_player_can_harvest',
		'more_with_two_players',
		'can_be_gifted',
		'can_be_sold',
		'sold_here'
	),
	...offeredFields
});

const giftItems = list(object({ item: key, item_id: nullable(id) }));
const giftRules = list(
	object({
		items: giftItems,
		matches: list(id),
		...condition
	})
);

const characters = object({
	id,
	name: key,
	labels: ignored,
	progressions: list(key),
	gifts: nullable(
		object({
			/** A code whose meaning is unknown. */
			mode: ignored,
			accept: object({ items: giftItems, ...condition }),
			favorite: giftRules,
			like: giftRules,
			dislike: giftRules
		})
	),
	gift_xp: giftXp,
	...openedBy,
	...standsIn,
	...characterLore
});

/** The export's word for an objective type, and ours. */
export const OBJECTIVE_WORDS = {
	Harvest: 'harvest',
	Talk: 'talk',
	Deliver: 'deliver',
	Serenade: 'serenade',
	ContributeSink: 'contribute',
	Craft: 'craft',
	Buy: 'buy',
	ProgressionLevelUp: 'level_up',
	QuestEntityInteract: 'interact',
	OwnItem: 'own_item',
	UserEvent: 'event',
	Minigame: 'minigame',
	PlaceDecor: 'place_decor',
	Stat: 'statistic',
	QuestSuccess: 'finish_quest',
	GiveOffering: 'give_offering',
	TakePhoto: 'take_photo',
	ExpressionConditionMet: 'special_condition',
	RemoveItem: 'remove_item',
	OnDyed: 'dye',
	ViewUI: 'open_view',
	OpenMail: 'open_mail'
} as const satisfies Record<string, (typeof OBJECTIVE_KINDS)[number]>;
type ObjectiveWord = keyof typeof OBJECTIVE_WORDS;

/** The export's word for a kind of quest, and ours. */
export const QUEST_KIND_WORDS = {
	Campaign: 'campaign',
	FriendshipArc: 'friendship_arc',
	SideQuest: 'side_quest',
	Errand: 'errand',
	ErrandTeaching: 'errand_teaching',
	ErrandBounty: 'errand_bounty'
} as const satisfies Record<string, QuestKind>;
export const isQuestKindWord = (word: string): word is keyof typeof QUEST_KIND_WORDS =>
	Object.hasOwn(QUEST_KIND_WORDS, word);

/** A new kind is no reason to stop an import: the quest is complete without it. */
const questKind: Decoder<QuestKind | 'unknown'> = (v, at, ctx) => {
	if (v === null) return 'unknown';
	const word = text(v, at, ctx);
	if (isQuestKindWord(word)) return QUEST_KIND_WORDS[word];
	ctx.problems.warn('unknown_quest_kind', at);
	return 'unknown';
};

const textRef = object({ dataset: key, id: (v, at, ctx) => ownerId(v, at, ctx), field: key });

const hintArg = object({
	name: key,
	source: ignored,
	/** Absent in older exports. Another word than this is held: it could claim a confirmation. */
	basis: optional(nullable(oneOf(['inferred']))),
	reference_state: labelState,
	ref: nullable(textRef),
	target_ref: targetRef,
	/** Only a number has these two, and it has no `ref`. */
	value: optional(int),
	unit_state: optional(oneOf(UNIT_STATES))
});

const valueFields = object({
	slot: oneOf(THING_SLOTS),
	subject: nullable(count),
	relation: oneOf([...THING_RELATIONS, ...TAG_ROLES]),
	reference_state: oneOf([...REFERENCE_STATES, 'no_text']),
	ref: nullable(textRef),
	target_ref: targetRef
});
/** The game files only have a name for the thing of a minigame. That it is known would be news. */
const valueTarget: Decoder<Decoded<typeof valueFields>> = (v, at, ctx) => {
	const value = valueFields(v, at, ctx);
	if (value.slot === 'object' && (value.reference_state !== 'unresolved' || value.relation !== 'is')) ctx.problems.hold('unknown_value', at);
	return value;
};
const numberFields = object({
	slot: oneOf(NUMBER_SLOTS),
	subject: nullable(count),
	state: quantityState,
	value: nullable(int),
	unit_state: oneOf(UNIT_STATES)
});

const valueNumber: Decoder<Decoded<typeof numberFields>> = (v, at, ctx) => {
	const value = numberFields(v, at, ctx);
	if (value.slot === 'players') {
		if (value.unit_state !== 'not_applicable') ctx.problems.hold('unknown_value', at);
		if (value.subject !== null || value.state !== 'given') throw new Rejected('invalid_field', `${at} (line ${ctx.line})`);
	}
	return value;
};

/** Which item it is, and why it has no ID here. A reason that nobody knows is held. */
const NAMED_BY = ['item_named_by_the_objective', 'item_named_by_reward_entry', 'item_meets_tag_condition_of_reward_entry'] as const;
const namedItem = object({
	how: oneOf(NAMED_AS),
	item_id: nullable(id),
	reference_state: referenceState,
	state: oneOf(['confirmed_source']),
	reasons: list(oneOf([...NAMED_BY, 'item_not_published', 'item_without_crosslanders_id']))
});

/** The texts of the languages have their IDs as words. */
const textId: Decoder<string> = (v, at, ctx) => (typeof v === 'number' ? String(id(v, at, ctx)) : key(v, at, ctx));

const quests = object({
	id,
	name: key,
	/** A code; `kind_name` says what it means. */
	kind: ignored,
	kind_name: optional(questKind),
	giver: nullable(key),
	giver_id: nullable(id),
	giver_ref: giverRef,
	speaker_refs: speakerRefs,
	...questCandidates,
	...questUnlocks,
	member_gate: memberGate,
	event: questEvent,
	inferred_from_game: inferredFromGame,
	seen_in_game: seenInGame('other_song_counts', 'target_number', 'shown_number', 'learned_recipe', 'offered_right_after', 'offered', 'shown_in_game', 'usable_as_member'),
	connections: questConnections,
	states: optional(
		object({
			kind: oneOf(['unknown_code']),
			accept_condition: oneOf(['unknown', 'not_read']),
			repeat_rule: oneOf(['unknown'])
		})
	),
	errand_group_ref: optional(nullable(labelRef)),
	objectives: list(
		object({
			name: key,
			type: ignored,
			type_name: optional(nullable(oneOf(Object.keys(OBJECTIVE_WORDS) as ObjectiveWord[]))),
			target_tag_refs: tagRefs,
			target_matches: matches,
			/** What the list leaves out. Only checked: the website does not tell the cases apart. */
			target_match_state: optional(nullable(oneOf(MATCH_STATES))),
			hint_args: optional(nullable(list(hintArg))),
			/** Absent in older exports. */
			value_targets: optional(list(valueTarget)),
			value_numbers: optional(list(valueNumber)),
			/** Missing where there is nothing to say, and in older exports. */
			named_items: optional(list(namedItem)),
			hint_key: ignored,
			stage: count,
			order: count,
			quantity: nullable(count),
			/** Absent: no such statement, or an older export. */
			required_number: optional(nullable(object({ value: count, basis: oneOf(['config', 'client_default']) }))),
			character: nullable(key),
			character_id: nullable(id),
			target_item: nullable(key),
			target_item_id: nullable(id),
			target_item_reference_state: idState,
			target_refs: targetRefs,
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
				quest_tags: optional(tags),
				quest_tag_refs: tagRefs
			})
		)
	),
	progressions: list(object({ progression: key, level: count })),
	/** The same with the state of each reference. It lists; it is no condition. */
	progression_levels: optional(
		list(
			object({
				progression: nullable(key),
				progression_id: nullable(id),
				level: count,
				reference_state: referenceState,
				meaning: oneOf(['listed_only'])
			})
		)
	),
	guide_steps: optional(
		nullable(
			claimed({
				order_basis: nullable(oneOf(['stage'])),
				order_in_stage: nullable(oneOf(['not_given'])),
				steps: nullable(list(guideStep))
			})
		)
	),
	calendar_guidance: optional(
		nullable(
			claimed({
				entries: nullable(
					list(
						object({
							kind: oneOf(['calendar_guidance']),
							expression: oneOf(CALENDAR_EXPRESSIONS),
							reference_state: referenceState,
							ref: nullable(object({ dataset: key, id: textId, field: key })),
							step: optional(
								nullable(
									object({
										objective: ignored,
										stage: ignored,
										order: ignored,
										ends_with: key,
										quest_id: nullable(id),
										unlock: ignored,
										unlock_listed_by: list(object({ quest_id: id, stage: ignored, state: oneOf(['candidate']) }))
									})
								)
							)
						})
					)
				),
				day_flag: optional(nullable(flag))
			})
		)
	),
	stated_periods: statedPeriods,
	reward_tables: list(key)
});

const recipes = object({
	id,
	name: key,
	output: key,
	output_id: nullable(id),
	output_quantity: optional(nullable(count)),
	output_quantity_state: optional(quantityState),
	options: list(object({ option: count, station: nullable(key), costs: list(cost) })),
	...recipeStations,
	inferred_from_game: inferredFromGame,
	seen_in_game: seenInGame('shown_at_station')
});

/** null: none is stated. A new kind does not stop an import, like a new kind of quest. */
const progressionKind: Decoder<ProgressionKind | 'unknown' | null> = (v, at, ctx) => {
	if (v === null) return null;
	const word = text(v, at, ctx);
	const known = PROGRESSION_KINDS.find((k) => k === word);
	if (!known) ctx.problems.warn('unknown_progression_kind', at);
	return known ?? 'unknown';
};

const progressions = object({
	/** Added with schema 47. */
	id: optional(id),
	name: key,
	name_key: ignored,
	/** These two and `states.kind` are older; the next four replace them. */
	character: nullable(key),
	character_id: nullable(id),
	holder_refs: namedRefs,
	status_messages: statusMessages,
	...progressionFacts,
	seen_in_game: seenInGame('level_points', 'between_players', 'unlocked', 'given'),
	kind: optional(progressionKind),
	kind_state: optional(oneOf(['given', 'not_given', 'conflicting'])),
	/** Names of config fields: read to check the statement, never shown. */
	kind_sources: optional(list(key)),
	character_ref: optional(
		nullable(
			object({
				character: ignored,
				character_id: nullable(id),
				reference_state: oneOf([...REFERENCE_STATES, 'several'])
			})
		)
	),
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
				list(object({ item: nullable(key), item_id: nullable(id), reference_state: referenceState, feature: levelFeature }))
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

const collectionRefs = nullable(list(object({ collection_id: nullable(id) })));

const collections = object({
	id,
	name: key,
	name_key: ignored,
	kind: oneOf(COLLECTION_KINDS),
	categories: collectionRefs,
	groups: collectionRefs,
	/** Unlike the other two it can name a collection that is not published. */
	members: nullable(list(object({ collection_id: nullable(id), reference_state: optional(referenceState) }))),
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
				quantity_state: quantityState
			})
		)
	),
	states: object({ categories_basis: oneOf(['game']), grant_condition: oneOf(['not_given']) }),
	seen_in_game: seenInGame('reward_quantity')
});

const rewardTables = object({
	name: key,
	entries: list(
		object({
			position: count,
			item: nullable(key),
			item_id: nullable(id),
			items: nullable(list(key)),
			...condition,
			matches,
			quantity: nullable(count)
		})
	)
});

const shops = object({
	name: key,
	name_ref: optional(nullable(object({ dataset: oneOf(['shops']), id: key, field: oneOf(['name']) }))),
	...standsIn,
	character_id: nullable(id),
	item_id: nullable(id),
	currencies: list(object({ item: nullable(key), item_id: nullable(id) })),
	stock: list(
		object({
			item: nullable(key),
			item_id: nullable(id),
			option: count,
			quantity: nullable(count),
			quantity_in_client: inClient,
			costs: list(cost)
		})
	)
});

/** Left out of `item_texts`: what was read out of a text, in codes. The items lead to the text itself. */
const glossary = object({ key, group: ignored, item_texts: optional(ignored) });

const ownerId: Decoder<string> = (v, at, ctx) =>
	typeof v === 'number' ? String(id(v, at, ctx)) : key(v, at, ctx);

export const localization = object({
	dataset: key,
	id: ownerId,
	field: key,
	/** The localization key. Private: it only finds the same text in other languages. */
	key: nullable(key),
	text,
	/** About the text of this row only. */
	text_state: optional(nullable(oneOf(TEXT_STATES))),
	text_state_reason: ignored,
	text_state_evidence: ignored,
	/** About the localization key: the same in every language. */
	display_state: optional(nullable(oneOf(DISPLAY_STATES))),
	display_state_reason: ignored,
	display_state_evidence: ignored,
	display_state_locale: ignored
});

export const DATASETS = {
	items,
	characters,
	quests,
	recipes,
	progressions,
	collections,
	reward_tables: rewardTables,
	shops,
	glossary,
	...systemDatasets,
	...guidanceDatasets,
	...listedDatasets,
	...readingDatasets,
	dialogues
};
export type DatasetName = keyof typeof DATASETS;

/** Datasets that newer schemas add. Older packages are complete without them. */
export const ADDED_WITH_SCHEMA: Partial<Record<DatasetName, number>> = {
	collections: 47,
	festivals: SYSTEMS_SCHEMA,
	resources: SYSTEMS_SCHEMA,
	harvest_sources: SYSTEMS_SCHEMA,
	offerings: SYSTEMS_SCHEMA,
	guild_roles: SYSTEMS_SCHEMA,
	landmarks: GUIDANCE_SCHEMA,
	tournaments: GUIDANCE_SCHEMA,
	tutorials: GUIDANCE_SCHEMA,
	announcements: GUIDANCE_SCHEMA,
	shared_goals: LISTED_SCHEMA,
	bounties: LISTED_SCHEMA,
	controls: LISTED_SCHEMA,
	settings: LISTED_SCHEMA,
	signs: LISTED_SCHEMA,
	chat_expressions: LISTED_SCHEMA,
	game_readings: 79,
	/** No schema of its own: it can be missing in a package of any. */
	dialogues: Infinity
};
/**
 * The newest schema whose export was checked against these definitions. Since 58 the export has one new
 * field: how a mount moves (`mount[].movement`), always without a value, and the page says so. The schemas
 * themselves only added private tables that no export contains:
 * 59 settings of worlds, plots, guilds and invitations, 60 raw values of landmarks, 61 scenarios. With 62 to 65
 * came how emotes play (62), the reason `blank_text` (64), and the fields of `details-source.ts`, `features` of
 * tutorials, and `regions`, `period` and `source` of announcements, which do not depend on a schema of their own.
 * Exports of the schemas 68 and 69 were imported with nothing held. 70 added the datasets of `listed-source.ts`.
 * An export of 79 was imported with nothing held: 78 listed what each level gives, and 79 added `offered-source.ts`.
 */
export const VERIFIED_SCHEMA = 79;

export type Source = { [K in DatasetName]: Decoded<(typeof DATASETS)[K]>[] };
export type SourceText = Decoded<typeof localization>;
export type TagRefs = Decoded<typeof tagRefs>;
export type HintArgSource = Decoded<typeof hintArg>;
export type NamedItemSource = Decoded<typeof namedItem>;
export type ValueTargetSource = Decoded<typeof valueTarget>;
export type Cost = Decoded<typeof cost>;
export type ReferenceState = (typeof REFERENCE_STATES)[number];

export function recordKey(name: DatasetName, record: Source[DatasetName][number]): string {
	if (name === 'glossary') return (record as Source['glossary'][number]).key;
	if (name === 'reward_tables' || name === 'shops' || name === 'progressions' || name === 'game_readings')
		return (record as { name: string }).name;
	if (name === 'festivals') return String((record as Source['festivals'][number]).progression_id);
	return String((record as { id: number }).id);
}
