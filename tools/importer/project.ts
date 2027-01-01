import { createHash } from 'node:crypto';
import type { Locale } from '../../src/lib/contracts/locales.ts';
import type { CalendarEntry, StepEnd } from '../../src/lib/contracts/quest-relations.ts';
import type {
	EntityRef,
	EntityType,
	HintArg,
	Holder,
	LabelRef,
	LabelRow,
	NamedItem,
	Objective,
	ObjectiveThing,
	KindRow,
	Preference,
	Quantity,
	Slot,
	Tags,
	Target,
	TemplateRow,
	TextField,
	TextRow,
	TextStateRow,
	WebEntity,
	WebProgression,
	WebProjection,
	WebShop
} from '../../src/lib/contracts/web.ts';
import type { DialogueTextSource } from './dialogue-source.ts';
import { projectDialogues } from './dialogue.ts';
import { RARITIES } from '../../src/lib/contracts/assets.ts';
import { gatheringOf } from './gathering.ts';
import { kindOfItem } from './item-kind.ts';
import { projectGuidance } from './guidance.ts';
import { projectListed } from './listed.ts';
import { itemLinksReader } from './item-links.ts';
import { plantLikesReader } from './plant-likes.ts';
import { itemNeedsReader, numbersOfText, toldAt, withoutNumbers, type Told } from './item-needs.ts';
import { openingsReader } from './openings.ts';
import { placeKeys, standsReader } from './stands.ts';
import { songsReader } from './songs.ts';
import { addLore } from './lore.ts';
import { hasClientMarkup, plainText } from './markup.ts';
import { hasFormat, nameOfOne, showGaps, wordsOf } from './names.ts';
import { namedReader } from './named-refs.ts';
import { compareLevelLists, stepReference } from './quest-links.ts';
import { Rejected, type Problems } from './problems.ts';
import {
	isQuestKindWord,
	OBJECTIVE_WORDS,
	QUEST_KIND_WORDS,
	type Cost,
	type HintArgSource,
	type ReferenceState,
	type Source,
	type SourceText,
	type TagRefs,
	type TargetRef,
	type NamedItemSource,
	type ValueTargetSource
} from './source.ts';
import { claimReader, type Resolver } from './claims.ts';
import { projectDetails } from './details.ts';
import { fieldOf, later, periodsOf, recordedReader } from './recorded.ts';
import type { SeenInGame } from '../../src/lib/contracts/seen.ts';
import { offeredReader } from './offered.ts';
import { seenReader } from './seen.ts';
import { projectSystems } from './systems.ts';
import { ROLE_GAPS } from '../../src/lib/contracts/systems.ts';

/** Why a text is withheld that has no problem of its own. */
const KEY_PROBLEM = {
	unfinished: 'key_unfinished_in_english',
	internal_text: 'key_internal_in_english'
} as const satisfies Record<NonNullable<TextStateRow['displayState']>, string>;

/** That a text is not there or that this site cannot read it: no evidence that it is unfinished or internal. */
const UNREADABLE: ReadonlySet<string> = new Set(['empty', 'damaged_markup', 'unfilled_placeholder']);

/** Before the export's word for a kind of quest: the key of what the game calls it. */
const KIND_KEY = 'UI_QuestType_';

const NOT_GIVEN: Target = { state: 'not_given' };

/** What names a table of rewards: where its number is from, and what it is on this site. */
const HOLDERS = {
	quest_step: { dataset: 'quests', type: 'quest' },
	tournament: { dataset: 'tournaments', type: 'tournament' },
	shared_goal: { dataset: 'shared_goals', type: 'shared_goal' },
	bounty: { dataset: 'bounties', type: 'bounty' },
	beacon_offering: { dataset: 'items', type: 'item' },
	bundle: { dataset: 'items', type: 'item' }
} as const satisfies Record<Holder['kind'], { dataset: string; type: EntityType }>;

/** The tags that sort a material by season, each once. */
/** The grades from the lowest on; the export has them by name. What is no grade, as the size of a fish, comes after them. */
export const byRank = <C extends { kind: string; tag: string }>(all: C[]): C[] => {
	const rank = ({ tag }: C) => (RARITIES as readonly string[]).indexOf(tag) + 1 || Infinity;
	const grades = all.filter((c) => c.kind === 'rarity').sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)));
	return all.map((c) => (c.kind === 'rarity' ? grades.shift()! : c));
};
const seasonsOf = (resource: Source['resources'][number] | undefined): string[] => [
	...new Set((resource?.variants ?? []).flatMap((v) => v.season?.tag_refs ?? []).flatMap((t) => (t.reference_state === 'resolved' && t.tag !== null ? [t.tag] : [])))
];

export function quantity(value: number | null | undefined): Quantity {
	return value == null ? { state: 'not_given' } : { state: 'given', value };
}

function statedQuantity(
	value: number | null,
	state: 'given' | 'not_given',
	where: string
): Quantity {
	if ((state === 'given') !== (value !== null))
		throw new Rejected('quantity_contradicts_its_state', where);
	return quantity(value);
}

/** The number of the program stands only where the game files state none. */
function requiredNumber({ required_number: own, quantity, value_numbers }: Source['quests'][number]['objectives'][number]): Pick<Objective, 'required'> {
	if (!own) return {};
	const stated = quantity !== null || value_numbers?.some((n) => n.slot === 'quantity' && n.subject === null && n.state === 'given');
	if (own.value === 0 || (own.basis === 'client_default' && stated)) throw new Rejected('value_contradicts_its_state', 'quests[].objectives[].required_number');
	return { required: { value: own.value, basis: own.basis === 'config' ? 'files' : 'client' } };
}

/** Splits a text at its named gaps: even positions are words, odd positions are names. */
const splitGaps = (text: string) => text.split(/\{([^{}]*)\}/);
/** With the numbers that the game puts there itself. Every other gap stays. */
const fillGaps = (text: string, numbers: Map<string, string> | undefined) => (numbers ? text.replace(/\{([^{}]*)\}/g, (gap, name: string) => numbers.get(name) ?? gap) : text);

/**
 * The game's marks for a text that is not finished, by the rule of the export. Capitals and whole
 * words only: Temple, temporary, temperature or "TEMP FOR HIRE" are ordinary words.
 */
/** Localization keys whose texts are shown in no language. Nothing is remembered between imports. */
export function withheldKeys(texts: Map<Locale, SourceText[]>) {
	// Only the export says that a key is internal: an internal text alone does not hide its translations.
	const internalKeys = new Set<string>();
	for (const list of texts.values())
		for (const t of list) if (t.key !== null && t.display_state === 'internal_text') internalKeys.add(t.key);
	// A key is unfinished in every language if the export says so or its English text is marked. The
	// second part covers packages without the field.
	const unfinishedKeys = new Set<string>();
	for (const [locale, list] of texts)
		for (const t of list)
			if (
				t.key !== null &&
				(t.display_state === 'unfinished' ||
					(locale === 'en' && (t.text_state === 'unfinished' || hasUnfinishedMarker(nameOfOne(t.text) ?? t.text))))
			)
				unfinishedKeys.add(t.key);
	return { internalKeys, unfinishedKeys };
}
export const hasUnfinishedMarker = (text: string) =>
	/\[TEMP\]/i.test(text) ||
	/^\s*(?:TEMP\s+-\s|\[DELETE\]\s*$)/.test(text) ||
	/^\s*TEMP(?: FOR [0-9][0-9.]*)?\s*$/.test(text) ||
	/(?<![\p{L}\p{N}])TEMP PLACEHOLDER(?![\p{L}\p{N}])/u.test(text);

/** SHA-256 of a text, whatever its case and spacing. */
export const digest = (text: string) =>
	createHash('sha256').update(text.trim().replace(/\s+/g, ' ').toUpperCase()).digest('hex');

/**
 * Whole texts of the game that are not meant for players, for packages that do not state it.
 * Only digests: the texts are unpublished and must not be written down in this repository.
 */
const INTERNAL_TEXTS: ReadonlySet<string> = new Set([
	'e535081d48469d5b3c3a29cce804a5a498307e91d35ddd601306f323b3eca5db'
]);

/** Why a text is not shown, or null when it can be. */
export function textProblem(text: string, internal = INTERNAL_TEXTS): string | null {
	if (text.trim() === '') return 'empty';
	if (hasUnfinishedMarker(text)) return 'marked_unfinished';
	if (/\[DO NOT TRANSLATE\]/i.test(text) || internal.has(digest(text))) return 'marked_internal';
	if (/^[A-Za-z0-9]+(_[A-Za-z0-9]+)+$/.test(text.trim())) return 'looks_like_internal_name';
	if (hasClientMarkup(text)) return 'damaged_markup';
	// The export does not say what fills a placeholder; its name is internal.
	if (/\{[^{}]*\}/.test(text) || hasFormat(text)) return 'unfilled_placeholder';
	return null;
}

/** Texts beside names, titles and descriptions: a record can have any number of them, and several can have the same. */
const PHRASES: Record<string, RegExp> = {
	settings: /^place_\d+_(?:category|button|option_\d+)$/,
	signs: /^text_\d+$/,
	chat_expressions: /^text_\d+$/,
	characters: /^gift_reaction_\d+$/,
	landmarks: /^place_name_\d+$/,
	progressions: /^building_limit_\d+_(?:name|none_remaining|placement|storage)$/
};

/** What such a text is known by here. No tag has a name of this form. null: it is a text of another kind. */
const looseText = ({ dataset, id, field, key }: SourceText): string | null =>
	dataset === 'speakers' && field === 'text'
		? `speakers|${id}`
		: (dataset === 'features' || dataset === 'shops') && field === 'name'
			? `${dataset}|${id}`
		: dataset === 'progressions' && key !== null && /^status_message_\d+_level_\d+_(?:header|body)$/.test(field)
			? `state|${key}`
			: key !== null && Object.hasOwn(PHRASES, dataset) && PHRASES[dataset]!.test(field)
				? `phrase|${key}`
				: null;

type TextTarget = { ref: EntityRef; part: TextRow['part'] };

/**
 * Turns verified source records into web records. Every output field is written out here, so a
 * field that nobody mapped cannot appear. Internal names are only used to join records.
 */
export function project(
	source: Source,
	texts: Map<Locale, SourceText[]>,
	problems: Problems,
	dialogueTexts: Map<Locale, DialogueTextSource[]> = new Map()
): {
	projection: Omit<WebProjection, 'release'>;
	/** Localization keys that are unfinished in all languages. */
	unfinishedKeys: number;
	/** Localization keys that are internal in all languages. */
	internalKeys: number;
	withheldTexts: Record<string, number>; withheldRecords: Record<string, number> } {
	const types = new Map<number, EntityType>();
	const register = (type: EntityType, records: { id?: number | undefined }[], dataset: string) => {
		for (const { id } of records) {
			if (id === undefined) continue;
			if (types.has(id)) throw new Rejected('id_used_twice', dataset);
			types.set(id, type);
		}
	};
	register('item', source.items, 'items');
	register('character', source.characters, 'characters');
	register('quest', source.quests, 'quests');
	register('recipe', source.recipes, 'recipes');
	register('progression', source.progressions, 'progressions');
	register('collection', source.collections, 'collections');
	register('guild_role', source.guild_roles, 'guild_roles');
	register('landmark', source.landmarks, 'landmarks');
	register('tournament', source.tournaments, 'tournaments');
	register('tutorial', source.tutorials, 'tutorials');
	register('announcement', source.announcements, 'announcements');
	register('shared_goal', source.shared_goals, 'shared_goals');
	register('bounty', source.bounties, 'bounties');
	register('control', source.controls, 'controls');
	register('setting', source.settings, 'settings');
	register('sign', source.signs, 'signs');
	register('chat_expression', source.chat_expressions, 'chat_expressions');

	/** For fields without a stated reference state: derived from the ID and the package only. */
	const byId = (
		id: number | null | undefined,
		named: boolean,
		where: string,
		...allowed: EntityType[]
	): Target => {
		if (id == null) return named ? { state: 'unresolved' } : NOT_GIVEN;
		const type = types.get(id);
		if (type === undefined) return { state: 'unavailable' };
		if (!allowed.includes(type)) throw new Rejected('reference_to_wrong_type', where);
		return { state: 'resolved', ref: { type, id: String(id) } };
	};

	/** For fields that state it: `resolved` must be true, and nothing else may gain an ID. */
	const stated = (
		state: ReferenceState,
		id: number | null,
		where: string,
		type: EntityType
	): Target => {
		if (state !== 'resolved') return { state };
		const target = byId(id, true, where, type);
		if (target.state !== 'resolved') throw new Rejected('resolved_reference_is_missing', where, String(id));
		return target;
	};

	/** For fields that state it only in newer exports. The state and the ID must agree. */
	const byIdState = (
		state: ReferenceState | null | undefined,
		id: number | null,
		named: boolean,
		where: string,
		...allowed: EntityType[]
	): Target => {
		if (state == null) return byId(id, named, where, ...allowed);
		if ((state === 'resolved') !== (id !== null))
			throw new Rejected('reference_contradicts_its_state', where);
		if (state !== 'resolved') return { state };
		const target = byId(id, named, where, ...allowed);
		if (target.state !== 'resolved') throw new Rejected('resolved_reference_is_missing', where, String(id));
		return target;
	};

	const refs = namedReader(byIdState, problems, (speaker) => wordRef(`speakers|${speaker}`));

	const dialogue = projectDialogues(source.quests, refs.speaker, (speaker) => wordRef(`speakers|${speaker}`));

	const linked = ({
		reference_state: state,
		character_id
	}: {
		reference_state: ReferenceState | 'several';
		character_id: number | null;
	}): WebProgression['character'] => {
		const where = 'progressions[].character_ref';
		if (state !== 'several') return byIdState(state, character_id, true, where, 'character');
		if (character_id !== null) throw new Rejected('reference_contradicts_its_state', where);
		return { state };
	};

	const progressionByName = new Map(source.progressions.map((p) => [p.name, p]));
	const progressionTarget = (name: string | null, where: string): Target => {
		if (name === null) return NOT_GIVEN;
		const found = progressionByName.get(name);
		return found?.id === undefined
			? { state: 'unresolved' }
			: byId(found.id, true, where, 'progression');
	};

	type SourceProgression = Source['progressions'][number];
	/** The export's own link; packages without it have only the older field, which knows fewer. */
	const characterOf = (p: SourceProgression | undefined) =>
		p?.character_ref === undefined ? p?.character_id : p.character_ref?.character_id;
	const progressionKind = (p: SourceProgression): WebProgression['progressionKind'] => {
		if (p.kind === undefined || p.kind_state === undefined) return 'not_given';
		if ((p.kind_state === 'given') !== (p.kind !== null) || (p.kind !== null && !p.kind_sources?.length))
			throw new Rejected('kind_contradicts_its_state', 'progressions[].kind');
		if (p.kind_state === 'conflicting') problems.warn('conflicting_progression_kind', 'progressions[].kind');
		return p.kind ?? 'unknown';
	};

	const publicItems = (ids: number[] | null | undefined, where: string) =>
		ids == null ? null : ids.map((id) => stated('resolved', id, where, 'item'));

	const available = new Set<string>();
	/** Texts that belong to no public ID and are no tags: what a dialogue calls a speaker, and what is said about a state. */
	const loose = new Set<string>();
	/** Of the glossary only what an item here has as a text of its own, and the names of the places where something stands. Many items share one, so it is stored once. */
	const itemTexts = new Set([
		...placeKeys(source),
		...source.items.flatMap((i) => [...(i.how_to_use ?? []), ...(withoutNumbers(i.inspect_texts, i.inspect_numbers) ?? []).flatMap((s) => s.texts)].map((t) => t.text_key))
	]);
	/** The same with numbers: one text for each set of numbers, since a label has one text in a language. */
	const numbered = new Map<string, Map<string, Told>>();
	for (const one of source.items.flatMap((i) => toldAt(i.inspect_numbers))) numbered.set(one.key, (numbered.get(one.key) ?? new Map<string, Told>()).set(one.word, one));
	const itemText = (t: SourceText) => (t.dataset === 'glossary' && t.field === 'text' && itemTexts.has(t.id) ? `item|${t.id}` : null);
	for (const list of texts.values())
		for (const t of list) {
			available.add(`${t.dataset}|${t.id}|${t.field}`);
			const word = looseText(t) ?? itemText(t);
			if (word) loose.add(word);
			if (t.dataset === 'glossary' && t.field === 'text') for (const one of numbered.get(t.id)?.keys() ?? []) loose.add(one);
		}

	/** Internal tag → number of its label in this release. */
	const labelNumbers = new Map<string, number>();
	const numberOf = (tag: string) => {
		const label = labelNumbers.get(tag) ?? labelNumbers.size + 1;
		labelNumbers.set(tag, label);
		return label;
	};
	const wordRef = (word: string): LabelRef => (loose.has(word) ? { state: 'resolved', label: numberOf(word) } : { state: 'no_text' });
	const phrase = (key: string) => wordRef(`phrase|${key}`);
	/** Words of the settings themselves. They are the same in every language. */
	const literals = new Map<number, string>();
	const literal = (words: string): LabelRef => {
		if (textProblem(words) !== null) return { state: 'no_text' };
		const label = numberOf(`literal|${words}`);
		literals.set(label, words);
		return { state: 'resolved', label };
	};
	/** `target`: what it is, although no language has a text for it. */
	const labelRef = (state: LabelRef['state'], tag: string | null, where: string, target?: TargetRef): LabelRef => {
		if (target && state !== 'no_text') throw new Rejected('reference_contradicts_its_state', where);
		if (state === 'no_text' && target?.dataset === 'tags' && !available.has(`tags|${target.id}|name`))
			return { state, label: numberOf(target.id) };
		if (state !== 'resolved') return { state };
		if (tag === null || !available.has(`tags|${tag}|name`))
			throw new Rejected('resolved_reference_is_missing', where, tag && `tags:${tag}:name`);
		return { state, label: numberOf(tag) };
	};

	const tagList = (refs: TagRefs, expected: string[][] | null, where: string): Tags => {
		if (refs == null) return null;
		// Losing one part of a condition would widen it, so the references must cover every tag.
		if (
			expected &&
			refs.map((r) => r.role).join() !==
				expected.flatMap((tags, i) => tags.map(() => (['all', 'any', 'no'] as const)[i])).join()
		)
			throw new Rejected('tag_references_do_not_match_tags', where);
		return refs.map((r) => ({ role: r.role, ...labelRef(r.reference_state, r.tag, where, r.target_ref) }));
	};
	const isConditional = (c: { all_tags: string[]; any_tags: string[]; no_tags: string[] }) =>
		c.all_tags.length + c.any_tags.length + c.no_tags.length > 0;
	const conditionTags = (
		c: { all_tags: string[]; any_tags: string[]; no_tags: string[]; tag_refs: TagRefs },
		where: string
	) => tagList(c.tag_refs, [c.all_tags, c.any_tags, c.no_tags], where);

	const NAMED: Record<string, EntityType> = {
		items: 'item',
		characters: 'character',
		quests: 'quest',
		collections: 'collection'
	};
	/** The thing or label that a resolved reference to a text names; null: not one this site knows. */
	const referenced = (ref: HintArgSource['ref'], where: string): LabelRef | Target | null => {
		if (ref === null || !available.has(`${ref.dataset}|${ref.id}|${ref.field}`))
			throw new Rejected('resolved_reference_is_missing', where, ref && `${ref.dataset}:${ref.id}:${ref.field}`);
		if (ref.dataset === 'tags' && ref.field === 'name') return labelRef('resolved', ref.id, where);
		const type = Object.hasOwn(NAMED, ref.dataset) ? NAMED[ref.dataset] : undefined;
		const target =
			ref.dataset === 'progressions'
				? progressionTarget(ref.id, where)
				: type && stated('resolved', Number(ref.id), where, type);
		if (target !== undefined && ref.field === 'name') return target;
		problems.hold('unknown_value', `${where}.ref`);
		return null;
	};
	/** The same for a thing. null: not one that this site knows. */
	const targetOf = ({ dataset, id }: TargetRef, where: string): Target | null =>
		dataset === 'progressions'
			? progressionTarget(id, where)
			: Object.hasOwn(NAMED, dataset)
				? byId(Number(id), true, where, NAMED[dataset]!)
				: null;
	// What a hint names without a text stays a gap in it, whichever thing it is.
	const hintArg = ({ reference_state: state, ref, value, unit_state: unit }: HintArgSource): HintArg => {
		const where = 'quests[].objectives[].hint_args[]';
		if (value !== undefined || unit !== undefined) {
			if (state !== 'resolved' || ref !== null || value === undefined || unit === undefined)
				throw new Rejected('number_contradicts_its_state', where);
			return { state, value, unit, basis: 'inferred' };
		}
		if (state !== 'resolved') return { state };
		const found = referenced(ref, where);
		if (found === null) return { state: 'unknown' };
		// Inferred whether or not the export says so; see HintArg.
		return found.state === 'resolved' ? { ...found, basis: 'inferred' } : { state: found.state };
	};
	const subjectOf = (subject: number | null, expected: boolean, where: string) => {
		if ((subject !== null) !== expected) throw new Rejected('subject_contradicts_its_slot', where);
		return subject;
	};
	const objectiveThing = ({ slot, subject, relation, reference_state: state, ref, target_ref: known }: ValueTargetSource): ObjectiveThing => {
		const where = 'quests[].objectives[].value_targets[]';
		if ((state === 'resolved') !== (ref !== null)) throw new Rejected('reference_contradicts_its_state', where);
		const about = { slot, subject: subjectOf(subject, slot === 'subject', where) };
		if (known && state !== 'no_text') throw new Rejected('reference_contradicts_its_state', where);
		const isTag = relation !== 'is' && relation !== 'one_of';
		if (known && (known.dataset === 'tags') !== isTag) throw new Rejected('reference_to_wrong_type', where);
		const found =
			state === 'resolved'
				? referenced(ref, where)
				: isTag
					? labelRef(state, null, where, known)
					: ((known && targetOf(known, where)) ?? { state });
		// A held package is not published, so this value is never seen.
		if (found === null) return { ...about, relation: 'is', target: { state: 'unresolved' } };
		if (found.state === 'resolved' && 'label' in found !== isTag)
			throw new Rejected('reference_to_wrong_type', where);
		return isTag
			? { ...about, relation, label: found as LabelRef }
			: { ...about, relation, target: found as Target | { state: 'no_text' } };
	};

	const namedItem = ({ how, item_id, reference_state: state, reasons }: NamedItemSource): NamedItem => {
		const where = 'quests[].objectives[].named_items[]';
		const says = (reason: NamedItemSource['reasons'][number]) => reasons.includes(reason);
		if (says('item_not_published') !== (state === 'unavailable') || says('item_without_crosslanders_id') !== (state === 'unresolved'))
			throw new Rejected('reference_contradicts_its_state', where);
		const listed = says('item_meets_tag_condition_of_reward_entry');
		const direct = says(how === 'counterpart' ? 'item_named_by_the_objective' : 'item_named_by_reward_entry');
		// Named itself is the stronger of the two.
		if (!direct && !(listed && how === 'handed_out')) throw new Rejected('value_contradicts_its_state', where);
		return { as: how, target: byIdState(state, item_id, true, where, 'item'), ...(!direct && { listed: true as const }) };
	};

	const slot = (c: Cost, where: string): Slot => {
		const conditional = isConditional(c);
		const amount = quantity(c.quantity);
		const tags = conditionTags(c, where);
		if (c.item !== null || c.item_id !== null)
			return {
				kind: 'target',
				target: byIdState(c.item_reference_state, c.item_id, true, where, 'item'),
				conditional,
				tags,
				quantity: amount
			};
		if (c.items !== null) {
			if (c.item_refs && c.item_refs.length !== c.items.length)
				throw new Rejected('item_references_do_not_match_items', where);
			const items =
				c.item_refs?.map((r) =>
					// Without a text in any language. The export can still say which one it is.
					r.reference_state === 'no_text'
						? byId(r.item_id ?? (r.target_ref?.dataset === 'items' ? Number(r.target_ref.id) : null), true, where, 'item')
						: byIdState(r.reference_state, r.item_id, true, where, 'item')
				) ?? null;
			return { kind: 'choice', options: c.items.length, items, quantity: amount };
		}
		return conditional
			? { kind: 'condition', tags, matches: publicItems(c.matches, where), quantity: amount }
			: { kind: 'target', target: NOT_GIVEN, conditional, tags, quantity: amount };
	};

	const rewardTables = new Map(source.reward_tables.map((t) => [t.name, t]));
	const rewards = (name: string, where: string): Slot[] => {
		const table = rewardTables.get(name);
		if (!table) throw new Rejected('reward_table_is_missing', where, name);
		return [...table.entries]
			.sort((a, b) => a.position - b.position)
			.map((e) => {
				// Older packages name items here that they do not have. Then the list is not used at all.
				const usable = e.tag_refs != null && e.matches?.every((id) => types.get(id) === 'item');
				return slot(
					{
						...e,
						item_reference_state: undefined,
						item_refs: undefined,
						matches: usable ? e.matches : undefined
					},
					'reward_tables[].entries[]'
				);
			});
	};

	/** Why a list is empty or short stays here: it would tell what is not published. */
	const objectiveMatches = (ids: number[] | null | undefined, state: string | null | undefined) => {
		const where = 'quests[].objectives[].target_matches[]';
		if (state != null || (state === null && ids != null)) {
			const listed = state === 'published' || state === 'partly_published';
			if (state === null || ids == null || listed !== ids.length > 0)
				throw new Rejected('matches_contradict_their_state', where);
		}
		return publicItems(ids, where);
	};

	const resolver: Resolver = {
		target: (state, id, where, ...allowed) => {
			if (state === null && id !== null) throw new Rejected('reference_contradicts_its_state', where);
			return byIdState(state, id, false, where, ...allowed);
		},
		label: labelRef,
		typeOf: (id) => types.get(id),
		problems
	};
	const links = itemLinksReader(resolver);
	const needsOf = itemNeedsReader(resolver);
	const liked = plantLikesReader(source.items, resolver, (id) => available.has(`items|${id}|name`));
	const saidAt = (item: Source['items'][number]) => {
		const said = toldAt(item.inspect_numbers).map(({ word }) => wordRef(word));
		return said.length > 0 ? { said } : {};
	};
	const knownOfLinks = { sources: fieldOf(source.items, 'sources'), uses: fieldOf(source.items, 'uses') };
	const knowsStations = fieldOf(source.recipes, 'stations');
	// Which one it is stays known without a name: the same feature can stand at a level, in a quest and at a thing.
	const openings = openingsReader(resolver, (key) => {
		const name = wordRef(`features|${key}`);
		return name.state === 'resolved' ? name : { state: 'no_text', label: numberOf(`features|${key}`) };
	});
	const knowsGates = { item: fieldOf(source.items, 'opened_by'), character: fieldOf(source.characters, 'opened_by') };
	const songs = songsReader(resolver);
	const knowsSongs = { song: fieldOf(source.items, 'song'), instrument: fieldOf(source.items, 'instrument') };
	const details = projectDetails(resolver, (key) => wordRef(`state|${key}`));
	const systems = projectSystems(source, resolver, details);
	const { claim, given } = claimReader(resolver);
	const seen = seenReader(resolver, (words) => textProblem(words) === null);
	const offered = offeredReader(source, resolver);
	const standing = standsReader(source, resolver, (key) => wordRef(`item|${key}`));
	const guidance = projectGuidance(source, resolver, seen, standing.landmark, { word: phrase, signs: new Set(source.signs.flatMap((s) => s.texts.map((t) => t.text_key))) });
	const listed = projectListed(source, resolver, phrase, literal);
	const recorded = recordedReader(resolver);
	const resources = new Map(source.resources.map((r) => [r.id, r]));
	const offerings = new Map(source.offerings.map((o) => [o.id, o]));
	const knownOfItems = {
		purchase_condition: fieldOf(source.items, 'purchase_condition'),
		trade_marks: fieldOf(source.items, 'trade_marks'),
		sell_menu: fieldOf(source.items, 'sell_menu'),
		cooperation: fieldOf(source.items, 'cooperation'),
		how_to_use: fieldOf(source.items, 'how_to_use'),
		inspect_texts: fieldOf(source.items, 'inspect_texts'),
		respawn: fieldOf(source.resources, 'respawn')
	};
	const knownOfProgressions = { beacon_states: fieldOf(source.progressions, 'beacon_states'), friend_levels: fieldOf(source.progressions, 'friend_levels'), building_limits: fieldOf(source.progressions, 'building_limits') };
	const hasMemberGate = fieldOf(source.quests, 'member_gate');
	const hasEvent = fieldOf(source.quests, 'event');
	const festivalIds = new Set(source.festivals.map((f) => f.progression_id));

	const DAILY = { proposals_per_day: 'proposals', stashes_per_day: 'stashes', storage_deletes_per_day: 'storageDeletes' } as const;
	const roles = systems.guildRoles.map((role, i) => ({
		...role,
		...seen([source.guild_roles[i]!.seen_in_game, { where: 'guild_roles[]', own: ({ what }) => role.limits?.[DAILY[what as keyof typeof DAILY]] ?? null }])
	}));
	const entities: WebEntity[] = [...roles, ...guidance.entities, ...listed];

	/** Left out of what readers see, because the table is probably not in the game. */
	const isTest = (a: { table_kind?: unknown }) => a.table_kind != null;
	/**
	 * What is sold in any shop, by the category of the export and the tier. Without a shop in the release nothing can be said.
	 * The price for any shop grows with the tier by one rule, also for tiers that no shop has: there it is a number that nobody asks.
	 */
	const kindIn = (i: Source['items'][number]) => JSON.stringify([i.category, ...i.classification.flatMap((c) => (c.kind === 'tier' ? [c.tag] : [])).sort()]);
	const onSale = new Set<number | null>([...source.shops.flatMap((s) => s.stock.map((o) => o.item_id)), ...offered.sold]);
	const soldKinds = new Set(source.items.flatMap((i) => (onSale.has(i.id) && i.category != null ? [kindIn(i)] : [])));
	const withShops = (item: Source['items'][number], said: SeenInGame): SeenInGame => {
		const all = [...(said.seenInGame ?? []), ...offered.seen(item, said.seenInGame)];
		return all.length > 0 ? { seenInGame: all } : {};
	};
	for (const item of source.items) {
		const unsoldKind = soldKinds.size > 0 && item.category != null && !soldKinds.has(kindIn(item));
		const own = systems.item(item.id, item);
		const gathering = gatheringOf({ ...item, acquisition: item.acquisition.filter((a) => !isTest(a)) });
		entities.push({
			type: 'item',
			id: String(item.id),
			maxStack: quantity(item.max_stack),
			classification: [
				...byRank(item.classification),
				...liked.uses(item).map((tag) => ({ kind: 'decor_utility' as const, tag, name_key: tag })),
				...(item.shown_terms ?? []).map((tag) => ({ kind: 'shown_term' as const, tag, name_key: tag })),
				// The word of a series that the item is in by nothing else.
				...(item.series_term == null ? [] : [{ kind: 'series' as const, tag: item.series_term, name_key: item.series_term }]),
				...seasonsOf(resources.get(item.id)).map((tag) => ({ kind: 'season' as const, tag, name_key: tag }))
			].map((c) => ({
				kind: c.kind,
				label: labelRef(
					c.name_key !== null && available.has(`tags|${c.tag}|name`) ? 'resolved' : 'no_text',
					c.tag,
					'items[].classification[]',
					c.name_key === null || !available.has(`tags|${c.tag}|name`) ? { dataset: 'tags', id: c.tag } : undefined
				)
			})),
			...(item.category != null && { kind: kindOfItem(item.catalog ?? null, item.category) }),
			...(gathering && { gathering }),
			...(item.acquisition.some(isTest) && { testWays: item.acquisition.filter(isTest).length }),
			acquisition: item.acquisition.filter((a) => !isTest(a)).map((a) => {
				const where = 'items[].acquisition[]';
				const counted = a.quantity === null ? a.quantity_in_client?.value : undefined;
				return {
					method: a.method,
					viaKind: a.via_kind ?? 'not_given',
					via:
						a.via_kind === 'progression'
							? progressionTarget(a.via, where)
							: byIdState(a.via_reference_state, a.via_id, a.via !== null, where, 'character', 'item', 'recipe', 'quest'),
					match: a.match ?? 'not_given',
					level: a.level,
					quantity: quantity(a.quantity),
					costs: a.costs?.map((c) => slot(c, `${where}.costs[]`)) ?? null,
					...(a.held_by?.length && {
						holders: a.held_by.map(({ kind, ref, stage }) => {
							const { dataset, type } = HOLDERS[kind];
							if (ref.dataset !== dataset) throw new Rejected('reference_to_wrong_type', `${where}.held_by[]`);
							return { kind, target: byId(ref.id, true, `${where}.held_by[]`, type), ...(stage != null && { stage }) };
						})
					}),
					...(a.gives === 'recipe' && { gives: a.gives }),
					...(a.method === 'craft' && a.station != null && { ownStation: true as const }),
					...(a.price_for === 'shops_without_own_price' && { anyShop: true as const }),
					...(a.price_for === 'shops_without_own_price' && a.gives !== 'recipe' && unsoldKind && { noShopOfKind: true as const }),
					...(a.shop_reason != null && { shopReason: a.shop_reason }),
					...(counted !== undefined && { countedInClient: counted })
				};
			}),
			sell: item.sell.map((s) => s.costs.map((c) => slot(c, 'items[].sell[].costs[]'))),
			uses: item.used_in.map((u) => {
				const where = 'items[].used_in[]';
				const target =
					u.use === 'quest'
						? byId(u.quest_id, u.quest != null, where, 'quest')
						: u.use === 'gift'
							? byId(u.character_id, u.character != null, where, 'character')
							: byId(u.item_id, u.item != null, where, 'item');
				return {
					use: u.use,
					match: u.match ?? 'not_given',
					target,
					merchant: byId(u.merchant_id, u.merchant != null, where, 'character', 'item'),
					quantity: quantity(u.quantity),
					purchaseQuantity: quantity(u.purchase_quantity),
					preference: u.preference ?? 'not_given'
				};
			}),
			...(own && { systems: own }),
			...recorded.item({ ...item, inspect_texts: withoutNumbers(item.inspect_texts, item.inspect_numbers) }, resources.has(item.id) ? { raw: resources.get(item.id)!.respawn } : null, knownOfItems, (key) => wordRef(`item|${key}`)),
			...links.item(item.id, item, knownOfLinks),
			...needsOf(item),
			...saidAt(item),
			...liked.of(item),
			...seen.inferred(item.inferred_from_game, 'items[]'),
			...later('openedBy', knowsGates.item, item.opened_by, openings.gates),
			...standing.stands(item, 'items[].stands_in'),
			...offered.of(item),
			...later('song', knowsSongs.song, item.song, songs.song),
			...later('instrument', knowsSongs.instrument, item.instrument, songs.instrument),
			...withShops(item, seen(
				[
					item.seen_in_game,
					{
						where: 'items[]',
						settings: item.config_names.length,
						own: ({ what, index: [i] }) => item.footprint?.footprints?.[i!]?.[what === 'footprint_width' ? 'width' : 'depth'],
						text: (key) => (item.how_to_use?.some((u) => u.text_key === key) ? wordRef(`item|${key}`) : undefined)
					}
				],
				[resources.get(item.id)?.seen_in_game, { where: 'resources[]', settings: item.config_names.length }],
				[
					offerings.get(item.id)?.seen_in_game,
					{
						where: 'offerings[]',
						settings: item.config_names.length,
						// It does not say which setting it is about. One of them must have the number.
						own: ({ in_files }) => {
							const amounts = offerings.get(item.id)!.variants.map((v) => v.contribution?.amount ?? null);
							return amounts.find((amount) => amount === in_files);
						}
					}
				]
			))
		});
	}

	for (const character of source.characters) {
		for (const name of character.progressions)
			if (characterOf(progressionByName.get(name)) !== character.id)
				problems.warn('progression_does_not_name_character', 'characters[].progressions');
		const gifts = character.gifts;
		const rules = (preference: Preference) =>
			gifts![preference].map((r) => ({
				preference,
				direct: r.items.map((i) => byId(i.item_id, true, 'characters[].gifts', 'item')),
				candidates: r.matches.map((m) => byId(m, true, 'characters[].gifts', 'item')),
				conditional: isConditional(r),
				tags: conditionTags(r, 'characters[].gifts')
			}));
		entities.push({
			type: 'character',
			id: String(character.id),
			giftAccept: gifts && {
				direct: gifts.accept.items.map((i) => byId(i.item_id, true, 'characters[].gifts.accept', 'item')),
				conditional: isConditional(gifts.accept),
				tags: conditionTags(gifts.accept, 'characters[].gifts.accept')
			},
			gifts: gifts && [...rules('favorite'), ...rules('like'), ...rules('dislike')],
			progressions: source.progressions
				.filter(
					(p) =>
						characterOf(p) === character.id &&
						// With the older field both sides must name each other: it could attach a wrong one.
						(p.character_ref !== undefined || character.progressions.includes(p.name))
				)
				.map((p) => progressionTarget(p.name, 'progressions[].character_ref')),
			...(character.gift_xp !== undefined && { giftXp: character.gift_xp && details.giftXp(character.gift_xp) }),
			...later('openedBy', knowsGates.character, character.opened_by, openings.gates),
			...standing.stands(character, 'characters[].stands_in')
		});
	}

	/** Each stage of the guidance and of its quest once, also those that name no quest. */
	const guideSteps = ({ guide_steps: raw, objectives }: Source['quests'][number]) => {
		const where = 'quests[].guide_steps';
		return (
			raw &&
			claim(raw, [raw.steps], where, () => {
				const steps = given(raw.steps, where);
				const last = Math.max(-1, ...steps.map((s) => s.stage), ...objectives.map((o) => o.stage));
				return Array.from({ length: last + 1 }, (_, stage) => ({
					stage,
					quests: steps
						.filter((s) => s.stage === stage)
						.map((s) => {
							const { state, id } = stepReference(s, `${where}.steps[]`);
							return byIdState(state, id, true, `${where}.steps[]`, 'quest');
						})
				}));
			})
		);
	};
	type SourceStep = NonNullable<NonNullable<NonNullable<NonNullable<Source['quests'][number]['calendar_guidance']>['entries']>[number]['step']>>;
	const endOf = ({ ends_with, quest_id, unlock_listed_by }: SourceStep, where: string): StepEnd => {
		if (ends_with === 'quest_completed') return { kind: ends_with, quest: byId(quest_id, true, where, 'quest') };
		if (ends_with === 'unlock_owned') return { kind: ends_with, listedBy: unlock_listed_by.map((q) => byId(q.quest_id, true, where, 'quest')) };
		return { kind: 'other' };
	};
	/** What owns a text is known only after all records. */
	const calendarGuidance = ({ id, calendar_guidance: raw }: Source['quests'][number]) => {
		const where = 'quests[].calendar_guidance';
		if (!raw) return raw;
		const read = claim(raw, [raw.entries], where, () =>
			given(raw.entries, where).map(({ expression, reference_state: state, ref, step }): CalendarEntry => {
				if ((state === 'resolved') !== (ref !== null)) throw new Rejected('reference_contradicts_its_state', where);
				const ends = step && { ends: endOf(step, `${where}.entries[].step`) };
				const nowhere = { expression, part: null, field: null, ...ends };
				if (ref === null) return { ...nowhere, target: { state: state === 'resolved' ? 'unresolved' : state } };
				const owned = owners.get(`${ref.dataset}|${ref.id}`) ?? [];
				// A text of several records belongs to each of them.
				const owner = owned.find((o) => o.ref.type === 'quest' && o.ref.id === String(id)) ?? owned[0];
				const field = Object.hasOwn(fields, ref.dataset) ? fields[ref.dataset]![ref.field] : undefined;
				if (owner && field) return { expression, target: { state: 'resolved', ref: owner.ref }, part: owner.part, field, ...ends };
				problems.warn('text_without_published_owner', where);
				return { ...nowhere, target: { state: 'unavailable' } };
			})
		);
		return { ...read, ...(raw.day_flag != null && { flag: raw.day_flag }) };
	};

	compareLevelLists(source, problems);
	const speakersRead = source.quests.some((q) => q.speaker_refs !== undefined);
	for (const e of entities) if (e.type === 'character' && speakersRead) e.speakersRead = true;
	for (const quest of source.quests)
		entities.push({
			type: 'quest',
			id: String(quest.id),
			questKind: quest.kind_name ?? 'not_given',
			giver: refs.giver(byId(quest.giver_id, quest.giver !== null, 'quests[].giver_id', 'character'), quest.giver_ref),
			acceptCondition: quest.states?.accept_condition ?? 'not_given',
			...periodsOf(quest.stated_periods, 'quests[].stated_periods', problems),
			repeatRule: quest.states?.repeat_rule ?? 'not_given',
			errandGroup:
				quest.errand_group_ref === undefined
					? { state: 'not_given' }
					: quest.errand_group_ref &&
						labelRef(
							quest.errand_group_ref.reference_state,
							quest.errand_group_ref.tag,
							'quests[].errand_group_ref',
							quest.errand_group_ref.target_ref
						),
			objectives: quest.objectives.map((o, position) => ({
				position,
				stage: o.stage,
				order: o.order,
				kind:
					o.type_name === undefined
						? ('not_given' as const)
						: o.type_name === null
							? ('unknown' as const)
							: OBJECTIVE_WORDS[o.type_name],
				targetTags: tagList(o.target_tag_refs, null, 'quests[].objectives[].target_tag_refs[]'),
				targetMatches: objectiveMatches(o.target_matches, o.target_match_state),
				hintArgs: o.hint_args?.map(hintArg) ?? null,
				things: o.value_targets?.map(objectiveThing) ?? null,
				numbers:
					o.value_numbers?.map((n) => ({
						slot: n.slot,
						subject: n.subject,
						quantity: statedQuantity(n.value, n.state, 'quests[].objectives[].value_numbers[]'),
						unit: n.unit_state
					})) ?? null,
				...(o.named_items?.length && { named: o.named_items.map(namedItem) }),
				target: refs.objective(
					o.target_item !== null || o.target_item_id !== null
						? byIdState(o.target_item_reference_state, o.target_item_id, true, 'quests[].objectives[]', 'item')
						: o.character !== null || o.character_id !== null
							? byId(o.character_id, true, 'quests[].objectives[]', 'character')
							: progressionTarget(o.progression, 'quests[].objectives[]'),
					o.target_refs,
					quest.completion_requires?.filter((r) => r.stage === o.stage).map((r) => byId(r.quest_id, r.quest != null, 'quests[].completion_requires[]', 'quest')) ?? null
				),
				level: o.level,
				quantity: quantity(o.quantity),
				...requiredNumber(o)
			})),
			completionRequires:
				quest.completion_requires?.map((r) => ({
					stage: r.stage,
					target: byId(r.quest_id, r.quest != null, 'quests[].completion_requires[]', 'quest'),
					conditional: (r.quest_tags?.length ?? 0) > 0,
					tags: tagList(r.quest_tag_refs, null, 'quests[].completion_requires[].quest_tag_refs[]'),
					quantity: quantity(r.quantity)
				})) ?? null,
			progressions: quest.progression_levels
				? quest.progression_levels.map((p) => ({
						target: byIdState(p.reference_state, p.progression_id, p.progression !== null, 'quests[].progression_levels[]', 'progression'),
						level: p.level
					}))
				: quest.progressions.map((p) => ({
						target: progressionTarget(p.progression, 'quests[].progressions[]'),
						level: p.level
					})),
			...(quest.speaker_refs && { speakers: refs.speakers(quest.speaker_refs) ?? [] }),
			...details.quest(quest),
			...(quest.unlocks !== undefined && { opens: quest.unlocks && openings.quest(quest.unlocks) }),
			...later('memberGate', hasMemberGate, quest.member_gate, recorded.memberGate),
			...later('specialActivity', hasEvent, quest.event, (own) => recorded.specialActivity(own, (id) => festivalIds.has(id))),
			...(quest.guide_steps !== undefined && { guideSteps: guideSteps(quest) ?? null }),
			rewards: quest.reward_tables.map((name) => rewards(name, 'quests[].reward_tables[]')),
			...seen([
				quest.seen_in_game,
				{
					where: 'quests[]',
					own: ({ what, index: [i] }) => {
						if (what !== 'learned_recipe') return quest.objectives[i!] && null;
						const entry = quest.recipe_unlock?.entries?.[i!];
						return entry && entry.recipe.recipe_id;
					}
				}
			]),
			...seen.inferred(quest.inferred_from_game, 'quests[]')
		});

	for (const recipe of source.recipes)
		entities.push({
			type: 'recipe',
			id: String(recipe.id),
			output: byId(recipe.output_id, true, 'recipes[].output_id', 'item'),
			outputQuantity: statedQuantity(
				recipe.output_quantity ?? null,
				recipe.output_quantity_state ?? 'not_given',
				'recipes[].output_quantity'
			),
			options: recipe.options.map((o) => ({
				option: o.option,
				station: o.station === null ? NOT_GIVEN : { state: 'unresolved' },
				costs: o.costs.map((c) => slot(c, 'recipes[].options[].costs[]'))
			})),
			...links.recipe(recipe, knowsStations),
			...seen([recipe.seen_in_game, { where: 'recipes[]' }]),
			...seen.inferred(recipe.inferred_from_game, 'recipes[]')
		});

	let progressionsWithoutId = 0;
	for (const p of source.progressions) {
		if (p.id === undefined) {
			progressionsWithoutId++;
			continue;
		}
		const festival = systems.festival(p.id);
		const stateTexts = p.status_messages && details.stateTexts(p.status_messages);
		const character =
			p.character_ref === undefined
				? byId(p.character_id, p.character !== null, 'progressions[].character_id', 'character')
				: p.character_ref === null
					? NOT_GIVEN
					: linked(p.character_ref);
		entities.push({
			type: 'progression',
			id: String(p.id),
			progressionKind: progressionKind(p),
			character,
			...(p.status_messages !== undefined && { stateTexts: stateTexts ?? null }),
			...recorded.progression(p, knownOfProgressions, stateTexts, (key) => wordRef(`state|${key}`), phrase),
			...(p.holder_refs && { holders: refs.holders(p.holder_refs, character) ?? [] }),
			levels: p.levels.map((l) => ({
				level: l.level,
				points: quantity(l.points),
				rewards: l.reward_table === null ? null : rewards(l.reward_table, 'progressions[].levels[]'),
				unlocks: (l.unlock_refs ?? []).map((u) => {
					const where = 'progressions[].levels[].unlock_refs[]';
					return openings.unlock(stated(u.reference_state, u.item_id, where, 'item'), u.feature, where);
				}),
				quests: (l.quest_refs ?? []).map((q) =>
					stated(q.reference_state, q.quest_id, 'progressions[].levels[].quest_refs[]', 'quest')
				)
			})),
			...(festival && { festival }),
			...seen([p.seen_in_game, { where: 'progressions[]', own: ({ level }) => p.levels.find((l) => l.level === level)?.points }])
		});
	}

	for (const c of source.collections) {
		const refs = (list: { collection_id: number | null; reference_state?: ReferenceState | undefined }[] | null) =>
			list &&
			list.map((r) =>
				r.reference_state === undefined
					? byId(r.collection_id, true, 'collections[]', 'collection')
					: stated(r.reference_state, r.collection_id, 'collections[]', 'collection')
			);
		entities.push({
			type: 'collection',
			id: String(c.id),
			kind: c.kind,
			categories: refs(c.categories),
			groups: refs(c.groups),
			members: refs(c.members),
			items:
				c.items &&
				c.items.map((i) => stated(i.reference_state, i.item_id, 'collections[].items[]', 'item')),
			rewards:
				c.rewards &&
				c.rewards.map((r) => ({
					target: stated(r.reference_state, r.item_id, 'collections[].rewards[]', 'item'),
					quantity: statedQuantity(r.quantity, r.quantity_state, 'collections[].rewards[]')
				})),
			grantCondition: c.states.grant_condition,
			...seen([c.seen_in_game, { where: 'collections[]', own: ({ index: [i] }) => c.rewards?.[i!]?.quantity }])
		});
	}

	addLore(source.characters, source.quests, entities, resolver, phrase);

	const shops: WebShop[] = source.shops.map((s) => ({
		type: 'shop',
		merchant: byId(s.character_id ?? s.item_id, true, 'shops[]', 'character', 'item'),
		...(s.name_ref && { name: wordRef(`shops|${s.name_ref.id}`) }),
		currencies: s.currencies.map((c) => byId(c.item_id, c.item !== null, 'shops[].currencies[]', 'item')),
		stock: s.stock.map((o) => ({
			target: byId(o.item_id, o.item !== null, 'shops[].stock[]', 'item'),
			option: o.option,
			quantity: quantity(o.quantity),
			...(o.quantity === null && o.quantity_in_client && { countedInClient: o.quantity_in_client.value }),
			costs: o.costs.map((c) => slot(c, 'shops[].stock[].costs[]'))
		}))
	}));

	const { internalKeys, unfinishedKeys } = withheldKeys(texts);
	const withheldTexts: Record<string, number> = {};
	const withhold = (reason: string) => (withheldTexts[reason] = (withheldTexts[reason] ?? 0) + 1);

	// Before the texts: the words for the speakers are labels.
	const told = dialogue(source.dialogues, dialogueTexts, { internalKeys, unfinishedKeys }, withhold, problems);

	// Texts: internal keys are replaced by the public owner, or the text is withheld.
	const owners = new Map<string, TextTarget[]>();
	const own = (dataset: string, id: string, ref: EntityRef, part: TextRow['part'] = null) => {
		const key = `${dataset}|${id}`;
		const known = owners.get(key);
		if (known) known.push({ ref, part });
		else owners.set(key, [{ ref, part }]);
	};
	const internalNames = new Set<string>();
	for (const [id, type] of types) if (type !== 'progression') own(type === 'bounty' ? 'bounties' : `${type}s`, String(id), { type, id: String(id) });
	for (const p of source.progressions) {
		internalNames.add(p.name);
		if (p.id === undefined) continue;
		const ref: EntityRef = { type: 'progression', id: String(p.id) };
		own('progressions', p.name, ref);
		own('festivals', String(p.id), ref);
		for (const l of p.levels)
			own('progression_levels', `${p.name}#${l.level}`, ref, { kind: 'level', position: l.level });
	}
	for (const q of source.quests)
		q.objectives.forEach((o, position) =>
			own('objectives', `${q.name}/${o.name}`, { type: 'quest', id: String(q.id) }, { kind: 'objective', position })
		);
	const hintNames = new Map<string, string[]>();
	for (const q of source.quests)
		for (const o of q.objectives)
			if (o.hint_args) hintNames.set(`${q.name}/${o.name}`, o.hint_args.map((a) => a.name));
	for (const i of source.items) for (const name of i.config_names) internalNames.add(name);
	for (const list of [source.characters, source.quests, source.recipes, source.collections, source.reward_tables, source.shops])
		for (const record of list) internalNames.add(record.name);

	const fields: Record<string, Record<string, TextField>> = {
		items: { name: 'name', description: 'description' },
		characters: { name: 'name', bio: 'bio', gift_hint: 'gift_hint' },
		quests: { name: 'name', description: 'description' },
		collections: { name: 'name' },
		progressions: { name: 'name' },
		progression_levels: { name: 'name', title: 'title', description: 'description' },
		objectives: { hint: 'hint' },
		festivals: { name: 'name' },
		guild_roles: { name: 'name', description: 'description', permissions: 'permissions' },
		landmarks: { name: 'name' },
		tournaments: { name: 'name', description: 'description' },
		announcements: { title: 'title', description: 'description', button: 'button' },
		shared_goals: { name: 'name', description: 'description' },
		bounties: { name: 'name', description: 'description' },
		controls: { name: 'name' },
		settings: { name: 'name', description: 'description' },
		signs: { title: 'title' }
	};
	const calendars = new Map(
		source.quests.flatMap((q) => (q.calendar_guidance === undefined ? [] : [[String(q.id), calendarGuidance(q) ?? null] as const]))
	);
	for (const e of entities) if (e.type === 'quest' && calendars.has(e.id)) e.calendarGuidance = calendars.get(e.id)!;

	const textStates: TextStateRow[] = [];
	const labels: LabelRow[] = [...literals].flatMap(([label, text]) => [...texts.keys()].map((locale) => ({ label, locale, text })));
	const labelled = new Set<string>();
	const kinds: KindRow[] = [];
	const usedKinds = new Set(source.quests.map((q) => q.kind_name));
	const templates: TemplateRow[] = [];
	const textNumbers = new Map(source.items.flatMap((i) => (i.text_numbers ? [[String(i.id), numbersOfText(i.text_numbers)] as const] : [])));
	const rows: TextRow[] = [];
	/** Things with a name that is unfinished or internal in at least one language. That we cannot read one is no such reason. */
	const namesWithheld = new Set<string>();
	const withheldFields: (TextTarget & { field: TextField })[] = [];
	/** Names of progressions so far, by ID and language; null: withheld. */
	const named = new Map<string, string | null>();
	for (const [locale, list] of texts)
		// A festival is known by its progression, and the progression's own name comes first.
		for (const t of [...list].sort((a, b) => Number(a.dataset === 'festivals') - Number(b.dataset === 'festivals'))) {
			const word = t.dataset === 'glossary' && t.id.startsWith(KIND_KEY) ? t.id.slice(KIND_KEY.length) : '';
			// Only of kinds that a quest here has: a name alone could tell of something not published.
			const questKind = isQuestKindWord(word) && usedKinds.has(QUEST_KIND_WORDS[word]) ? QUEST_KIND_WORDS[word] : null;
			const ofItems = itemText(t);
			if (t.dataset === 'glossary' && t.field === 'text' && !t.text_state && !t.display_state)
				for (const { word, numbers } of numbered.get(t.id)?.values() ?? []) {
					const text = showGaps(fillGaps(plainText(t.text, locale), numbers), locale);
					const label = labelNumbers.get(word);
					if (label !== undefined && textProblem(wordsOf(text)) === null) labels.push({ label, locale, text });
				}
			if (t.dataset === 'glossary' && !questKind && !ofItems) {
				withhold('glossary_has_no_public_id');
				continue;
			}
			const isName = t.field === 'name' || questKind !== null || (t.dataset === 'progression_levels' && t.field === 'title') || t.dataset === 'speakers' || t.dataset === 'features';
			const numbers = t.dataset === 'items' && !isName ? textNumbers.get(t.id) : undefined;
			const plain = fillGaps(plainText(t.text, locale), numbers);
			// In a text of an item too, what the game fills in is shown as a gap: it is a word for many, without a template of its own.
			const isPhrase = looseText(t)?.startsWith('phrase|') ?? false;
			const one = isName ? nameOfOne(plain) : ofItems || isPhrase ? plain : null;
			const clean = one === null ? plain : showGaps(one, locale);
			const gaps = splitGaps(clean);
			// Every text keeps its gaps; what is left between them is checked like any text. A name with a gap is an ordinary name.
			const isTemplate = !isName && gaps.length > 1;
			// The export's own word first; the rest also covers packages without it.
			const textState = t.text_state ?? null;
			const displayState =
				t.display_state ??
				(t.key === null
					? null
					: internalKeys.has(t.key)
						? ('internal_text' as const)
						: unfinishedKeys.has(t.key)
							? ('unfinished' as const)
							: null);
			const ownProblem = textState ?? (isTemplate
				? textProblem(gaps.map((s, i) => (i % 2 ? ' ' : s)).join('') || '-')
				: (textProblem(one === null ? clean : wordsOf(one)) ??
					(internalNames.has(one === null ? clean : wordsOf(one)) ? 'looks_like_internal_name' : null)));
			const problem = ownProblem ?? (displayState && KEY_PROBLEM[displayState]);
			if (questKind) {
				if (problem) withhold(problem);
				else kinds.push({ questKind, locale, text: clean });
				continue;
			}
			const labelKey = looseText(t) ?? ofItems ?? (t.dataset === 'tags' && t.field === 'name' ? t.id : null);
			if (labelKey !== null) {
				const label = labelNumbers.get(labelKey);
				if (label === undefined) withhold('label_not_used');
				else if (problem) withhold(problem);
				// One text can stand at several levels.
				else if (!labelled.has(`${label}|${locale}`)) {
					labelled.add(`${label}|${locale}`);
					labels.push({ label, locale, text: clean });
				}
				continue;
			}
			const message = t.dataset === 'tutorials' ? guidance.message(t.id, t.field) : undefined;
			const field = message?.field ?? (Object.hasOwn(fields, t.dataset) ? fields[t.dataset]![t.field] : undefined);
			if (field === undefined) {
				withhold('unknown_field');
				problems.hold('unknown_text_field', `localization/${locale}`);
				continue;
			}
			const owned = owners.get(`${t.dataset}|${t.id}`);
			const targets = message ? owned?.map((o) => ({ ...o, part: message.part })) : owned;
			if (!targets) {
				withhold('owner_not_published');
				problems.warn('text_without_record', `localization/${locale}: ${t.dataset}`);
				continue;
			}
			if (t.dataset === 'progressions' || t.dataset === 'festivals') {
				const key = `${targets[0]!.ref.id}|${locale}`;
				const known = named.get(key);
				if (known !== undefined) {
					if (known !== clean && !problem) problems.warn('festival_name_differs', `localization/${locale}`);
					withhold('name_of_the_progression_is_used');
					continue;
				}
				named.set(key, problem ? null : clean);
			}
			if (problem) {
				withhold(problem);
				if (field === 'name' && (textState || displayState || !UNREADABLE.has(problem)))
					for (const { ref, part } of targets) if (part === null) namesWithheld.add(ref.id);
				if (problem !== 'empty')
					for (const target of targets) withheldFields.push({ ...target, field });
				if (textState || displayState)
					for (const target of targets)
						textStates.push({ ...target, field, locale, textState, displayState });
				continue;
			}
			if (isTemplate) {
				const hint = hintNames.get(t.id);
				const names: readonly string[] | undefined = t.dataset === 'guild_roles' ? ROLE_GAPS : hint;
				const segments = gaps.flatMap((s, i): (string | number | null)[] => {
					if (i % 2 === 0) return s === '' ? [] : [s];
					const position = names?.indexOf(s) ?? -1;
					if (hint && position < 0) problems.warn('gap_without_argument', 'objectives.hint');
					return [position < 0 ? null : position];
				});
				for (const target of targets) templates.push({ ...target, field, locale, segments });
				continue;
			}
			for (const target of targets) rows.push({ ...target, field, locale, text: clean });
		}

	for (const { ref, part, field } of rows) if (field === 'name' && part === null) namesWithheld.delete(ref.id);
	for (const e of entities) if (namesWithheld.has(e.id)) e.nameWithheld = true;
	// A text that no language can show: the page says that it is not confirmed. A name and a hint say so by themselves.
	const placeOf = ({ ref, part, field }: Omit<TextRow, 'locale' | 'text'>) => `${ref.id}|${part?.kind}|${part?.position}|${field}`;
	const there = new Set([...rows, ...templates].map(placeOf));
	const byEntity = new Map(entities.map((e) => [e.id, e]));
	for (const lost of withheldFields) {
		const place = placeOf(lost);
		if (there.has(place)) continue;
		there.add(place);
		const e = byEntity.get(lost.ref.id);
		const { part, field } = lost;
		const owner = part === null && field !== 'name' ? e : part?.kind === 'level' && e?.type === 'progression' ? e.levels.find((l) => l.level === part.position) : undefined;
		if (owner) owner.withheld = [...(owner.withheld ?? []), field].sort();
	}

	const unused = new Set(rewardTables.keys());
	for (const q of source.quests) for (const name of q.reward_tables) unused.delete(name);
	for (const p of source.progressions)
		for (const l of p.levels) if (l.reward_table !== null) unused.delete(l.reward_table);

	return {
		projection: { entities, shops, texts: rows, templates, labels, kinds, textStates, dialogues: told.dialogues, dialogueTexts: told.texts },
		unfinishedKeys: unfinishedKeys.size,
		internalKeys: internalKeys.size,
		withheldTexts,
		withheldRecords: {
			glossary: source.glossary.length,
			progressions: progressionsWithoutId,
			dialogues_without_a_text: told.withoutText,
			reward_tables_without_a_public_owner: unused.size
		}
	};
}
