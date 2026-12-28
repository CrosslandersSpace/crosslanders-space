import { EDGE_KINDS, type QuestEdge } from './contracts/quest-relations.ts';
import { OBJECTIVE_KINDS, QUEST_KINDS, type Objective, type WebQuest } from './contracts/web.ts';
import { readText } from './search-address.ts';

/** `quest`: with another quest. `level`: a level of a progression lists it. `days`: a text speaks of days. */
export const LINK_CHOICES = ['quest', 'level', 'days'] as const;
/**
 * What it opens up. `recipe`: a reward that stands for a recipe, which is only a candidate. `completion`: another quest cannot be
 * completed before it is. Neither is a reward that the files name as a thing, nor a condition to accept something.
 */
export const UNLOCK_CHOICES = ['recipe', 'completion'] as const;
export type UnlockChoice = (typeof UNLOCK_CHOICES)[number];
/** What the text is compared with. `goal`: named by an objective itself. `goal_condition`: only meets a condition of one. `unlock`: its recipe is a reward. */
export const QUEST_WAYS = ['name', 'goal', 'goal_condition', 'unlock'] as const;
export type QuestWay = (typeof QUEST_WAYS)[number];
/** What the list of the quests is limited to. It is all in the address. */
export type QuestConditions = {
	kind: WebQuest['questKind'] | null;
	/** The ID of a person. */
	giver: string | null;
	linked: (typeof LINK_CHOICES)[number] | null;
	/** The kind of one of its objectives. */
	goal: Objective['kind'] | null;
	unlock: UnlockChoice | null;
	text: string;
	/** Of no meaning without a text. */
	way: QuestWay;
};
export const ALL_QUESTS: QuestConditions = { kind: null, giver: null, linked: null, goal: null, unlock: null, text: '', way: 'name' };
export type ReadQuestConditions = QuestConditions & {
	/** Part of the address says nothing this site knows and was left out. */
	ignored: boolean;
	/** The text is too long to look for. */
	tooLong: boolean;
};

const ID = /^[1-9][0-9]{0,15}$/;
const KINDS = [...QUEST_KINDS, 'unknown', 'not_given'] as const;
const GOALS = [...OBJECTIVE_KINDS, 'unknown', 'not_given'] as const;

/** Accepts any address. An empty value is what an untouched field of the form sends. */
export function readQuestConditions(params: URLSearchParams): ReadQuestConditions {
	const [kind, giver, linked, goal, unlock, by] = ['kind', 'giver', 'linked', 'goal', 'unlock', 'by'].map((name) => params.get(name) || null);
	const { text, tooLong } = readText(params);
	const way = QUEST_WAYS.find((w) => w === by) ?? null;
	const read: QuestConditions = {
		kind: KINDS.find((k) => k === kind) ?? null,
		giver: giver && ID.test(giver) ? giver : null,
		linked: LINK_CHOICES.find((l) => l === linked) ?? null,
		goal: GOALS.find((g) => g === goal) ?? null,
		unlock: UNLOCK_CHOICES.find((u) => u === unlock) ?? null,
		text,
		way: way ?? 'name'
	};
	const ignored =
		read.kind !== kind || read.giver !== giver || read.linked !== linked || read.goal !== goal || read.unlock !== unlock || way !== by;
	return { ...read, ignored, tooLong };
}

export function questQuery({ kind, giver, linked, goal, unlock, text, way }: QuestConditions, page = 1): string {
	const params = new URLSearchParams();
	if (kind) params.set('kind', kind);
	if (giver) params.set('giver', giver);
	if (linked) params.set('linked', linked);
	if (goal) params.set('goal', goal);
	if (unlock) params.set('unlock', unlock);
	if (text) params.set('q', text);
	if (text && way !== 'name') params.set('by', way);
	if (page > 1) params.set('page', String(page));
	const query = params.toString();
	return query && `?${query}`;
}

/** The list from what is unlocked to what unlocks it. */
export const OPENINGS = '?opens=all';
/** undefined: the address does not ask for it. null: there cannot be such a list. */
export const readOpeningsPlace = (params: URLSearchParams) => {
	const opens = params.get('opens');
	return opens === null ? undefined : opens === 'all' || null;
};

/** The start of the map: the choice of a group. */
export const ALL_GROUPS = 'groups';
/** `quest` null: no group is chosen. */
export type MapPlace = { quest: string | null; only: QuestEdge['kind'] | null; ignored: boolean };

/** undefined: the address does not ask for the map. null: there cannot be such a place. */
export function readMapPlace(params: URLSearchParams): MapPlace | null | undefined {
	const map = params.get('map');
	if (map === null) return undefined;
	if (map !== ALL_GROUPS && !ID.test(map)) return null;
	const wanted = params.get('only') || null;
	const only = EDGE_KINDS.find((k) => k === wanted) ?? null;
	return { quest: map === ALL_GROUPS ? null : map, only, ignored: only !== wanted };
}
export const mapQuery = (quest: string | null, only: MapPlace['only'] = null) =>
	`?map=${quest ?? ALL_GROUPS}${only ? `&only=${only}` : ''}`;
