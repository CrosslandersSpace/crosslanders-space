import { LINE_ENDS, PIECES, type DialogueText } from '../../src/lib/contracts/dialogue.ts';
import * as details from '../../src/lib/contracts/details.ts';
import * as guidance from '../../src/lib/contracts/guidance.ts';
import { isLocale } from '../../src/lib/contracts/locales.ts';
import { CALENDAR_EXPRESSIONS, QUEST_RELATION_KINDS, STEP_ENDS } from '../../src/lib/contracts/quest-relations.ts';
import * as listed from '../../src/lib/contracts/listed.ts';
import * as links from '../../src/lib/contracts/item-links.ts';
import { NEED_GOALS } from '../../src/lib/contracts/item-needs.ts';
import * as lore from '../../src/lib/contracts/lore.ts';
import * as offered from '../../src/lib/contracts/offered.ts';
import * as openings from '../../src/lib/contracts/openings.ts';
import { SONG_PARTS } from '../../src/lib/contracts/songs.ts';
import * as recorded from '../../src/lib/contracts/recorded.ts';
import * as seen from '../../src/lib/contracts/seen.ts';
import { STAND_KINDS } from '../../src/lib/contracts/stands.ts';
import * as systems from '../../src/lib/contracts/systems.ts';
import * as web from '../../src/lib/contracts/web.ts';
import { hasClientMarkup } from './markup.ts';
import { hasFormat } from './names.ts';
import { Rejected } from './problems.ts';

const WORDS = new Set<string>([
	...web.ENTITY_TYPES,
	...web.ACQUISITION_METHODS,
	...web.VIA_KINDS,
	...web.MATCHES,
	...web.USES,
	...web.PREFERENCES,
	...web.CLASSIFICATION_KINDS,
	...web.HOLDER_KINDS,
	...web.SHOP_REASONS,
	...recorded.PERIODS,
	...recorded.PERIOD_MEANINGS,
	...recorded.PERIOD_SUBJECTS,
	...STEP_ENDS,
	...web.ITEM_KINDS,
	...web.GATHERINGS,
	...web.COLLECTION_KINDS,
	...web.LABEL_GAPS,
	...web.TAG_ROLES,
	...web.OBJECTIVE_KINDS,
	...web.UNIT_STATES,
	...web.THING_SLOTS,
	...web.THING_RELATIONS,
	...web.NUMBER_SLOTS,
	...web.NAMED_AS,
	...web.QUEST_KINDS,
	...QUEST_RELATION_KINDS,
	...CALENDAR_EXPRESSIONS,
	...web.PROGRESSION_KINDS,
	...web.ACCEPT_CONDITIONS,
	...web.REPEAT_RULES,
	...web.TEXT_FIELDS,
	...web.TEXT_PARTS,
	...web.TEXT_STATES,
	...web.DISPLAY_STATES,
	...systems.CLAIM_STATES,
	...systems.EMPTY_CLAIM_STATES,
	...systems.CLAIM_REASONS,
	...systems.AMOUNT_UNITS,
	...systems.STATED_RECIPIENTS,
	...guidance.BETTER,
	...guidance.CONDITIONS_READ,
	...links.SOURCE_KINDS,
	...links.USE_LINK_KINDS,
	links.OWN_COLOUR,
	...NEED_GOALS,
	...links.DYED,
	...links.CHOICE_LISTS,
	...openings.OPENED_KINDS,
	...openings.FEATURE_USES,
	...openings.LISTED_AS,
	...openings.GATED,
	...STAND_KINDS,
	...offered.OFFERED_IN,
	...offered.OPENS,
	...offered.LISTED_HOW,
	...SONG_PARTS,
	...lore.NATURES,
	...lore.BOTH_SIDES,
	...listed.GOAL_DIFFERENCES,
	...listed.DEVICES,
	...listed.PLAIN_KEYS,
	...listed.NAMED_KEYS,
	...listed.LISTED_STATES,
	...lore.LORE_RELATIONS,
	...systems.SURFACES,
	...systems.SURFACE_STATES,
	...systems.TOOL_STEPS,
	...web.REQUIRED_BASES,
	...systems.AXIS_BASES,
	...systems.HOLDING_SIDES,
	...systems.FOOTPRINT_SHAPES,
	...systems.FOOTPRINT_TURNS,
	...systems.SUPPORT_MEASURES,
	...systems.SEEN_ON,
	...systems.SEEN_AS,
	...systems.ASSET_KINDS,
	...systems.PLAYS,
	...systems.PHASES,
	...systems.RESOURCE_GROUPS,
	...systems.RECIPIENT_KINDS,
	...details.PERIODS,
	...details.ACCEPT_BASES,
	...recorded.FOUND_HOW,
	...recorded.LIMIT_MEANINGS,
	...recorded.LIMIT_REASONS,
	...recorded.TRADE_MARKS,
	...recorded.SALE_UNLOCKS,
	...recorded.BUILDING_AREAS,
	...seen.SEEN_WHAT,
	...seen.SEEN_STATES,
	...seen.DISCOVERED_BY,
	seen.NO_NUMBER,
	...recorded.COOPERATION_MARKS,
	...recorded.PERIOD_SOURCES,
	...recorded.ACTIVITY_BASES,
	...recorded.MEMBER_GATES,
	...guidance.PLACE_KINDS,
	...guidance.DIFFERENCES,
	...guidance.INPUTS,
	...guidance.GUIDANCE_STATES,
	...LINE_ENDS,
	...PIECES,
	'shop',
	'inferred',
	'resolved',
	'unresolved',
	'unavailable',
	'not_given',
	'given',
	'target',
	'choice',
	'condition'
]);
const ID = /^[1-9][0-9]*$/;

/** The one place among the records with words of the game: what somebody read on the screen, in a language that is not known. */
const isWords = (value: unknown, where: string): value is { words: string } =>
	/^entities\.seenInGame\.answers\.(value|inFiles)$/.test(where) && Object.keys(value ?? {}).join() === 'words';

function check(value: unknown, where: string): void {
	if (typeof value === 'string') {
		if (!ID.test(value) && !WORDS.has(value)) throw new Rejected('internal_text_in_projection', where);
	} else if (Array.isArray(value)) for (const v of value) check(v, where);
	else if (isWords(value, where)) row({}, 'en', [value.words], where);
	else if (typeof value === 'object' && value !== null)
		for (const [name, v] of Object.entries(value)) check(v, `${where}.${name}`);
}

/** No text may still have a named gap, an element of the game or a path: they are internal and unfinished. */
function row(rest: unknown, locale: unknown, words: unknown[], where: string) {
	check(rest, where);
	if (!isLocale(locale) || words.some((w) => typeof w !== 'string' || /\{[^{}]*\}/.test(w) || hasFormat(w) || hasClientMarkup(w)))
		throw new Rejected('invalid_text_row', where);
}

/** `is` of a piece is a word of the list; everything else in it is words for readers. */
const wordsOfDialogue = (text: DialogueText | null, where: string): string[] => {
	if (text === null || typeof text === 'string') return text === null ? [] : [text];
	return text.flatMap((piece) => {
		if (typeof piece === 'string') return [piece];
		check(piece.is, where);
		return 'forms' in piece ? piece.forms : [];
	});
};

/**
 * Last check before anything leaves the importer: outside the texts for readers only IDs and words of the
 * contract are possible, whatever a change in the projection does.
 */
export function assertPublic(projection: web.WebProjection): void {
	const version = projection.release?.gameVersion;
	if (version != null && !web.GAME_VERSION.test(version))
		throw new Rejected('internal_text_in_projection', 'release');
	check(projection.entities, 'entities');
	check(projection.shops, 'shops');
	check(projection.dialogues, 'dialogues');
	for (const { texts, locale, ...rest } of projection.dialogueTexts)
		row(rest, locale, texts.flatMap((t) => wordsOfDialogue(t, 'dialogueTexts')), 'dialogueTexts');
	const keyOf = ({ ref, part, field, locale }: Omit<web.TextRow, 'text'>) =>
		JSON.stringify([ref.type, ref.id, part?.kind, part?.position, field, locale]);
	const hidden = new Set(projection.textStates.map(keyOf));
	for (const t of [...projection.texts, ...projection.templates])
		if (hidden.has(keyOf(t))) throw new Rejected('hidden_text_in_projection', 'texts');
	for (const { locale, ...rest } of projection.textStates) row(rest, locale, [], 'textStates');
	for (const { text, locale, ...rest } of projection.texts) row(rest, locale, [text], 'texts');
	for (const { text, locale, ...rest } of projection.labels) row(rest, locale, [text], 'labels');
	for (const { text, locale, ...rest } of projection.kinds) row(rest, locale, [text], 'kinds');
	for (const { segments, locale, ...rest } of projection.templates)
		row(rest, locale, segments.filter((s) => typeof s !== 'number' && s !== null), 'templates');
}
