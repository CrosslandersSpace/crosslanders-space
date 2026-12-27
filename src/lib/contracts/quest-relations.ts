import type { Claim } from './systems.ts';
import type { Quantity, Tags, Target, TextField, TextRow, WebQuest } from './web.ts';

/**
 * How a quest is connected. All but the level join two quests, and lead from one to the other:
 * - `completion_requires`: from a quest to the one that cannot be completed before it is. This says nothing
 *   about accepting either of them.
 * - `guide_step`: from a quest to the one whose guidance has it as a step. The steps are not joined with each other.
 * - `narrative_transition`: from a quest to where the story goes on. No condition of the game.
 * - `listed_at_level`: a level of a progression lists the quest. A list, not a condition.
 * - `unknown`: the data states a connection of a kind that this site has no words for. It leads nowhere.
 */
export const QUEST_RELATION_KINDS = [
	'completion_requires',
	'guide_step',
	'narrative_transition',
	'listed_at_level',
	'unknown'
] as const;
export type QuestRelationKind = (typeof QUEST_RELATION_KINDS)[number];

/** Those that join two quests, and can be drawn. */
export const EDGE_KINDS = QUEST_RELATION_KINDS.filter((k) => k !== 'listed_at_level');

/** One stage of a guidance. Without quests: the stage names none, which stays in view. Those of one stage have no order. */
export type GuideStage = { stage: number; quests: Target[] };
export type GuideSteps = Claim<GuideStage[]>;

/** Words of the game about days. They join no quests, and are no condition. */
export const CALENDAR_EXPRESSIONS = ['next_calendar_day', 'tomorrow', 'overnight'] as const;
export type CalendarEntry = {
	expression: (typeof CALENDAR_EXPRESSIONS)[number];
	/** What the text with these words belongs to, and which of its texts it is. */
	target: Target;
	part: TextRow['part'];
	field: TextField | null;
};
export type CalendarGuidance = Claim<CalendarEntry[]>;

/** Kinds that a quest states in `relations`, at the quest that they lead from. The others have fields of their own. */
export const STATED_RELATION_KINDS = ['narrative_transition', 'unknown'] as const;
export type StatedRelationKind = (typeof STATED_RELATION_KINDS)[number];
export type StatedRelation = { kind: StatedRelationKind; target: Target };

/** A later release can have words that this version of the site does not know. They stay in view as `unknown`. */
export const statedKind = (kind: string): StatedRelationKind =>
	STATED_RELATION_KINDS.find((known) => known === kind) ?? 'unknown';

/** What one quest says about its connections. */
export type LinkedQuest = Pick<WebQuest, 'id' | 'progressions'> & {
	completionRequires: NonNullable<WebQuest['completionRequires']>;
	guide: GuideStage[];
	relations: StatedRelation[];
	/** Whether a text about it speaks of days. */
	days: boolean;
};
/** null: the quest states none. That is no statement that it has none. */
export function linkedQuest({
	id,
	completionRequires,
	progressions,
	guideSteps,
	calendarGuidance,
	relations
}: Pick<WebQuest, 'id'> & {
	completionRequires?: WebQuest['completionRequires'];
	progressions?: WebQuest['progressions'];
	guideSteps?: GuideSteps | null | undefined;
	calendarGuidance?: CalendarGuidance | null | undefined;
	relations?: { kind: string; target: Target }[] | null | undefined;
}): LinkedQuest | null {
	const own = {
		id,
		completionRequires: completionRequires ?? [],
		progressions: progressions ?? [],
		guide: guideSteps?.value ?? [],
		days: (calendarGuidance?.value ?? []).length > 0,
		relations: (relations ?? []).map(({ kind, target }) => ({ kind: statedKind(kind), target }))
	};
	const { length } = [...own.completionRequires, ...own.progressions, ...own.guide, ...own.relations];
	return length > 0 || own.days ? own : null;
}

/** A connection of two quests with an ID. One of each kind and stage of a guidance, however often it is stated. */
export type QuestEdge = { kind: (typeof EDGE_KINDS)[number]; from: string; to: string; /** Of the guidance. */ stage: number | null };
const questId = (target: Target) => (target.state === 'resolved' && target.ref.type === 'quest' ? target.ref.id : null);

export function edgesOf(linked: LinkedQuest[]): QuestEdge[] {
	const edges = new Map<string, QuestEdge>();
	const add = (kind: QuestEdge['kind'], from: string | null, to: string | null, stage: number | null = null) => {
		if (from !== null && to !== null) edges.set(`${kind}|${from}|${to}|${stage}`, { kind, from, to, stage });
	};
	for (const { id, completionRequires, guide, relations } of linked) {
		for (const { target } of completionRequires) add('completion_requires', questId(target), id);
		for (const { stage, quests } of guide) for (const target of quests) add('guide_step', questId(target), id, stage);
		for (const { kind, target } of relations) add(kind, id, questId(target));
	}
	return [...edges.values()];
}

/** One line on the page of a quest. */
export type Connection = {
	/** null: a stage of the guidance that names no quest. */
	target: Target | null;
	/** Of the quest whose completion refers to the target, or of the guidance. */
	stage: number | null;
	level: number | null;
	quantity: Quantity | null;
	/** Anything that meets it, instead of a target. */
	condition: Tags | undefined;
};
/** `direction`: the arrow leads `to` this quest or `from` it. */
export type ConnectionGroup = { kind: QuestRelationKind; direction: 'to' | 'from'; rows: Connection[] };

/** All connections of one quest, also those that other quests state. */
export function connectionsOf(id: string, linked: LinkedQuest[]): ConnectionGroup[] {
	const groups = new Map<string, ConnectionGroup>();
	const add = (kind: QuestRelationKind, direction: ConnectionGroup['direction'], row: Partial<Connection> & Pick<Connection, 'target'>) => {
		const key = `${kind}|${direction}`;
		const group = groups.get(key) ?? { kind, direction, rows: [] };
		groups.set(key, group);
		group.rows.push({ stage: null, level: null, quantity: null, condition: undefined, ...row });
	};
	const own = linked.find((q) => q.id === id);
	for (const r of own?.completionRequires ?? [])
		add('completion_requires', 'to', { target: r.target, stage: r.stage, quantity: r.quantity, condition: r.conditional ? r.tags : undefined });
	for (const { stage, quests } of own?.guide ?? [])
		for (const target of quests.length > 0 ? quests : [null]) add('guide_step', 'to', { target, stage });
	for (const { kind, target } of own?.relations ?? []) add(kind, 'from', { target });
	for (const { target, level } of own?.progressions ?? []) add('listed_at_level', 'to', { target, level });
	for (const { kind, from, to, stage } of edgesOf(linked)) {
		const target = (other: string): Target => ({ state: 'resolved', ref: { type: 'quest', id: other } });
		// The other end of what the quest has said itself is not said again.
		const statedAtEnd = kind === 'completion_requires' || kind === 'guide_step';
		if (statedAtEnd && from === id) add(kind, 'from', { target: target(to), stage });
		if (!statedAtEnd && to === id) add(kind, 'to', { target: target(from) });
	}
	return QUEST_RELATION_KINDS.flatMap((kind) =>
		(['to', 'from'] as const).flatMap((direction) => groups.get(`${kind}|${direction}`) ?? [])
	);
}
