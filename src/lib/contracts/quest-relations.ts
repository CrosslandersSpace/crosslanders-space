import type { ReferenceKind } from './references.ts';
import type { Claim } from './systems.ts';
import type { Quantity, Tags, Target, TextField, TextRow, WebQuest } from './web.ts';

/**
 * How a quest is connected. All but the level join two quests:
 * - `completion_requires`: from a quest to the one that cannot be completed before it is. This says nothing
 *   about accepting either of them.
 * - `guide_step`: from a quest to the one whose guidance points to it. It is no condition and no order, so it is drawn
 *   without an arrow. The steps are not joined with each other.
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
/** With what the step ends whose hint has the words. None ends with a date. `listedBy`: quests that list what has to be unlocked; that they give it is not said. */
export type StepEnd = { kind: 'quest_completed'; quest: Target } | { kind: 'unlock_owned'; listedBy: Target[] } | { kind: 'other' };
export const STEP_ENDS = ['quest_completed', 'unlock_owned', 'other'] as const satisfies readonly StepEnd['kind'][];
export type CalendarEntry = {
	expression: (typeof CALENDAR_EXPRESSIONS)[number];
	/** What the text with these words belongs to, and which of its texts it is. */
	target: Target;
	part: TextRow['part'];
	field: TextField | null;
	/** Absent: no step has these words, or the export has no such field. */
	ends?: StepEnd;
};
/** `flag`: the quest has a setting that only quests with such words have. That it is about days is inferred. */
export type CalendarGuidance = Claim<CalendarEntry[]> & { flag?: boolean };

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
/** `direction`: the quest of the page is the end (`to`) or the beginning (`from`) of the connection. */
export type ConnectionGroup = { kind: QuestRelationKind; direction: 'to' | 'from'; rows: Connection[] };

/** What one quest states itself. What others state about it are references to it, and stand in `game.reference`. */
export function connectionsOf(own: LinkedQuest | null): ConnectionGroup[] {
	const groups: ConnectionGroup[] = [];
	const add = (kind: QuestRelationKind, direction: ConnectionGroup['direction'], row: Partial<Connection> & Pick<Connection, 'target'>) => {
		let group = groups.find((g) => g.kind === kind);
		if (!group) groups.push((group = { kind, direction, rows: [] }));
		group.rows.push({ stage: null, level: null, quantity: null, condition: undefined, ...row });
	};
	for (const r of own?.completionRequires ?? [])
		add('completion_requires', 'to', { target: r.target, stage: r.stage, quantity: r.quantity, condition: r.conditional ? r.tags : undefined });
	for (const { stage, quests } of own?.guide ?? [])
		for (const target of quests.length > 0 ? quests : [null]) add('guide_step', 'to', { target, stage });
	for (const { kind, target } of own?.relations ?? []) add(kind, 'from', { target });
	for (const { target, level } of own?.progressions ?? []) add('listed_at_level', 'to', { target, level });
	return QUEST_RELATION_KINDS.flatMap((kind) => groups.filter((g) => g.kind === kind));
}

/** The references that join two quests, and what they are on the map. */
export const EDGE_REFERENCES = {
	completion: 'completion_requires',
	guide_step: 'guide_step',
	narrative_transition: 'narrative_transition',
	unknown_relation: 'unknown'
} as const satisfies Partial<Record<ReferenceKind, QuestEdge['kind']>>;
export type QuestLink = { kind: keyof typeof EDGE_REFERENCES; from: string; to: string };
export const isQuestLink = (kind: ReferenceKind): kind is QuestLink['kind'] => Object.hasOwn(EDGE_REFERENCES, kind);
/** As on the map, but without the stage: it ends at the quest that needs the one it names or points to it. */
export const edgeOf = ({ kind, from, to }: QuestLink): QuestEdge =>
	kind === 'completion' || kind === 'guide_step'
		? { kind: EDGE_REFERENCES[kind], from: to, to: from, stage: null }
		: { kind: EDGE_REFERENCES[kind], from, to, stage: null };
