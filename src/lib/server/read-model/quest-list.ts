import type { Locale } from '../../contracts/locales.ts';
import { columnsOf, groupsOf, questsOf } from '../../contracts/quest-graph.ts';
import { EDGE_KINDS, edgeOf, edgesOf, linkedQuest, type QuestEdge } from '../../contracts/quest-relations.ts';
import type { EntityRef, Target, WebQuest } from '../../contracts/web.ts';
import type { MapPlace, QuestConditions, ReadQuestConditions } from '../../quest-address.ts';
import { entityKey, kindLists } from './lists.ts';
import { namesPage, textsOf, type KindList, type PageTexts, type Paging } from './read.ts';
import type { PageSource } from './source.ts';

type Quest = { ref: EntityRef };
const quest = (id: string): Quest => ({ ref: { type: 'quest', id } });

export type QuestListContent = {
	kind: 'quests';
	/** What was applied. */
	conditions: QuestConditions;
	ignored: boolean;
	/** What there is to choose from. */
	kinds: KindList[];
	givers: { ref: EntityRef; quests: number }[];
	/** Groups of connected quests on the map. */
	groups: number;
	rows: (Quest & { questKind: WebQuest['questKind']; giver: Target; onMap: boolean })[];
	total: number;
	/** Of these, without a name in any language: they come last. */
	unnamed: number;
	/** Without a name because it is withdrawn: also last. */
	notShown: number;
	/** Not among them, because their names are not for readers. */
	withheld: number;
	paging: Paging;
	texts: PageTexts;
};

/** null: there is no such page. */
export async function readQuests(
	source: PageSource,
	{ ignored, ...read }: ReadQuestConditions,
	locale: Locale,
	page: number
): Promise<QuestListContent | null> {
	const { kinds: counts, givers, links, levels, days } = await source.questOutline();
	const kinds = kindLists(counts);
	const conditions: QuestConditions = {
		kind: kinds.some((k) => k.questKind === read.kind) ? read.kind : null,
		giver: givers.some((g) => g.id === read.giver) ? read.giver : null,
		linked: read.linked
	};
	const edges = links.map(edgeOf);
	const onMap = new Set(questsOf(edges));
	const idsWith = { quest: [...onMap], level: levels, days };
	const found = await namesPage(
		source,
		{
			type: 'quest',
			...(conditions.kind && { questKind: conditions.kind }),
			...(conditions.giver && { giver: conditions.giver }),
			...(conditions.linked && { ids: idsWith[conditions.linked] })
		},
		locale,
		page
	);
	if (!found) return null;
	const facts = new Map((await source.resultFacts(found.refs)).map((f) => [entityKey(f.ref), f.quest!]));
	const rows = found.refs.map((ref) => ({ ref, ...facts.get(entityKey(ref))!, onMap: onMap.has(ref.id) }));
	const people = givers.map(({ id, quests }) => ({ ref: { type: 'character' as const, id }, quests }));
	return {
		kind: 'quests',
		conditions,
		ignored: ignored || conditions.kind !== read.kind || conditions.giver !== read.giver,
		kinds,
		givers: people,
		groups: groupsOf(edges).length,
		rows,
		total: found.total,
		unnamed: found.unnamed,
		notShown: found.notShown,
		withheld: found.withheld,
		paging: found.paging,
		texts: await textsOf(source, [rows, kinds, people], [], locale)
	};
}

export type QuestMapContent = {
	kind: 'quest_map';
	/** Kinds of connections that there are, and the one that the map is limited to. */
	kinds: QuestEdge['kind'][];
	only: QuestEdge['kind'] | null;
	ignored: boolean;
	/** The quests of each group, those with the most connections first. */
	groups: Quest[][];
	/** null: no quest is chosen. */
	chosen: Quest | null;
	/** Of the chosen quest. `gaps`: stages of a guidance that name no quest. null: it has no connection of this kind that this site knows. */
	group: { columns: Quest[][]; circles: Quest[][]; edges: QuestEdge[]; unnamed: { id: string; count: number }[]; gaps: { id: string; stages: number[] }[] } | null;
	texts: PageTexts;
};

/** One group of connected quests at a time. null: there is no such quest. */
export async function readQuestMap(source: PageSource, place: MapPlace, locale: Locale): Promise<QuestMapContent | null> {
	const all = (await source.questOutline()).links.map(edgeOf);
	const kinds = EDGE_KINDS.filter((k) => all.some((e) => e.kind === k));
	const only = kinds.find((k) => k === place.only) ?? null;
	const groups = groupsOf(only ? all.filter((e) => e.kind === only) : all);
	const { quest: id } = place;
	const found = id === null ? undefined : groups.find((g) => questsOf(g).includes(id));
	if (id !== null && !found && (await source.facts([quest(id).ref])).length === 0) return null;

	const degree = (id: string, group: QuestEdge[]) => group.filter((e) => e.from === id || e.to === id).length;
	const ids = groups.map((group) => questsOf(group).sort((a, b) => degree(b, group) - degree(a, group)));
	const own = new Set(found && questsOf(found));
	// Only the records know the stages of a guidance, and what names no quest with an ID.
	const linked = (found ? await source.entities([...own].map((id) => quest(id).ref)) : []).flatMap(
		(e) => (e.type === 'quest' && linkedQuest(e)) || []
	);
	const edges = found && edgesOf(linked).filter((e) => only === null || e.kind === only);
	const shape = edges && columnsOf(edges);
	const content = {
		kinds,
		only,
		ignored: place.ignored || only !== place.only,
		groups: ids.map((group) => group.map(quest)),
		chosen: id === null ? null : quest(id),
		group:
			edges && shape
				? {
						columns: shape.columns.map((c) => c.map(quest)),
						circles: shape.circles.map((c) => c.map(quest)),
						edges,
						/** Connections whose other end has no ID: the page of the quest says what is known of it. */
						unnamed: linked
							.map((q) => ({
								id: q.id,
								count: [
									...(only === null || only === 'completion_requires' ? q.completionRequires.map((r) => r.target) : []),
									...(only === null || only === 'guide_step' ? q.guide.flatMap((s) => s.quests) : []),
									...q.relations.filter((r) => only === null || only === r.kind).map((r) => r.target)
								].filter((target) => target.state !== 'resolved').length
							}))
							.filter((q) => q.count > 0),
						gaps: linked
							.filter(() => only === null || only === 'guide_step')
							.map((q) => ({ id: q.id, stages: q.guide.filter((s) => s.quests.length === 0).map((s) => s.stage) }))
							.filter((q) => q.stages.length > 0)
					}
				: null
	};
	return { kind: 'quest_map', ...content, texts: await textsOf(source, content, [], locale) };
}
