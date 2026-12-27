import { EDGE_KINDS, type QuestEdge } from './contracts/quest-relations.ts';
import { QUEST_KINDS, type WebQuest } from './contracts/web.ts';

/** `quest`: with another quest. `level`: a level of a progression lists it. `days`: a text speaks of days. */
export const LINK_CHOICES = ['quest', 'level', 'days'] as const;
/** What the list of the quests is limited to. It is all in the address. */
export type QuestConditions = {
	kind: WebQuest['questKind'] | null;
	/** The ID of a person. */
	giver: string | null;
	linked: (typeof LINK_CHOICES)[number] | null;
};
export type ReadQuestConditions = QuestConditions & {
	/** Part of the address says nothing this site knows and was left out. */
	ignored: boolean;
};

const ID = /^[1-9][0-9]{0,15}$/;
const KINDS = [...QUEST_KINDS, 'unknown', 'not_given'] as const;

/** Accepts any address. An empty value is what an untouched field of the form sends. */
export function readQuestConditions(params: URLSearchParams): ReadQuestConditions {
	const [kind, giver, linked] = ['kind', 'giver', 'linked'].map((name) => params.get(name) || null);
	const read: QuestConditions = {
		kind: KINDS.find((k) => k === kind) ?? null,
		giver: giver && ID.test(giver) ? giver : null,
		linked: LINK_CHOICES.find((l) => l === linked) ?? null
	};
	return { ...read, ignored: read.kind !== kind || read.giver !== giver || read.linked !== linked };
}

export function questQuery({ kind, giver, linked }: QuestConditions, page = 1): string {
	const params = new URLSearchParams();
	if (kind) params.set('kind', kind);
	if (giver) params.set('giver', giver);
	if (linked) params.set('linked', linked);
	if (page > 1) params.set('page', String(page));
	const query = params.toString();
	return query && `?${query}`;
}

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
