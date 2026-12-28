import { CLASSIFICATION_KINDS, type EntityRef, type LabelRef, type WebQuest } from './contracts/web.ts';
import { listQuery, MAX_TEXT, readText } from './search-address.ts';

/*
 * How a reader narrows a long list of a guide page: by a text and by marks. It is a plain form, and all
 * of it is in the address, in words that mean the same in every language and in every release.
 */

/**
 * What the text is compared with. `named` ways find only what a record names; a `..._condition` way finds
 * what merely meets a condition, so that a possibility is never listed among the stated uses.
 */
export const WAYS = {
	recipes: ['name', 'material', 'material_condition'],
	people: ['name', 'liked', 'liked_condition', 'disliked', 'disliked_condition'],
	errands: ['name', 'reward', 'reward_condition', 'goal', 'goal_condition'],
	shops: ['merchant', 'offer', 'cost', 'cost_condition'],
	resources: ['name'],
	harvest: ['name'],
	/** Things that merchants offer or take, or that give something when sold. */
	goods: ['name'],
	sales: ['name'],
	buildings: ['name', 'material', 'material_condition'],
	offerings: ['name', 'recipient'],
	tournaments: ['name', 'reward', 'reward_condition'],
	landmarks: ['name'],
	emotes: ['name'],
	/** These have no names of their own that a search knows. */
	events: [],
	tutorials: []
} as const;
export type FilteredList = keyof typeof WAYS;
export type Way = (typeof WAYS)[FilteredList][number];

/** Closed words that a mark can be. What the game names itself is a label or an entity instead. */
export const PERSON_ROLES = ['gifts', 'levels', 'quests', 'shop'] as const;
export type PersonRole = (typeof PERSON_ROLES)[number];

/** What the game files state of some emotes. Of the others they state nothing. */
export const EMOTE_KINDS = ['several', 'music'] as const;
export type EmoteKind = (typeof EMOTE_KINDS)[number];

/**
 * What the game files state of a thing in trade: merchants offer it, it gives something when sold, an offer asks for it
 * itself, or for something of which it is one.
 */
export const DEALS = ['buy', 'sell', 'exchange', 'exchange_condition'] as const;
export type Deal = (typeof DEALS)[number];

/** The word of a mark whose name has no text in any language. */
export const NO_TEXT = 'no_text';

/** In the order in which they are offered. One mark of each group can be chosen. */
export const GROUPS = [
	'role',
	'deal',
	'errand_list',
	'quest_kind',
	'goal',
	'station',
	'tool',
	'gives',
	'category',
	'family',
	'type',
	'season',
	'recipient_kind',
	'method',
	'emote_kind',
	'input',
	'event_part',
	...CLASSIFICATION_KINDS
] as const;
export type Group = (typeof GROUPS)[number];
/** What a mark stands for: a name of the game, a word of this site, or a thing. */
export type Mark = { key: string; group: Group } & (
	| { name: LabelRef }
	| { questKind: WebQuest['questKind'] }
	| { word: string }
	| { ref: EntityRef }
);
/** `count`: how many it would leave, with all the other conditions as they are. */
export type FilterOption = Mark & { count: number };

export type FilterConditions = { text: string; way: Way | null; marks: string[] };
export type ReadFilter = FilterConditions & { tooLong: boolean; ignored: boolean };
export const NO_FILTER: ReadFilter = { text: '', way: null, marks: [], tooLong: false, ignored: false };

const groupOf = (key: string) => key.slice(0, key.indexOf(':'));

/** Accepts any address. What the list does not know is left out later, because only its data tells. */
export function readFilter(params: URLSearchParams): ReadFilter {
	const named = params.getAll('kind').filter((k) => k !== '');
	const known = named.filter((k) => k.length <= 2 * MAX_TEXT && (GROUPS as readonly string[]).includes(groupOf(k)));
	const wanted = params.get('by') || null;
	const way = Object.values(WAYS).flat().find((w) => w === wanted) ?? null;
	return {
		...readText(params),
		way,
		marks: [...new Map(known.map((k) => [groupOf(k), k])).values()],
		ignored: known.length < named.length || way !== wanted
	};
}

/** `list`: which list of the view it is; null: its first one. */
export function filterQuery(list: string | null, { text, way, marks }: FilterConditions, page = 1): string {
	return listQuery([['list', list], ['q', text], ['by', text ? way : null], ...marks.map((k): [string, string] => ['kind', k])], page);
}
