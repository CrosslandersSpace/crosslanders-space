import type { Locale } from '../../contracts/locales.ts';
import { columnsOf, groupsOf, questsOf } from '../../contracts/quest-graph.ts';
import { EDGE_KINDS, edgeOf, edgesOf, linkedQuest, type QuestEdge } from '../../contracts/quest-relations.ts';
import { OBJECTIVE_KINDS, type EntityRef, type Objective, type Target, type WebQuest } from '../../contracts/web.ts';
import { UNLOCK_CHOICES, type MapPlace, type QuestConditions, type QuestWay, type ReadQuestConditions, type UnlockChoice } from '../../quest-address.ts';
import { MAX_RESULTS } from '../../search-address.ts';
import { entityKey, kindLists } from './lists.ts';
import { namesPage, textsOf, type KindList, type PageTexts, type Paging } from './read.ts';
import type { NearName } from './near.ts';
import type { NameHit } from './search.ts';
import type { Holder } from './outline.ts';
import type { PageSource } from './source.ts';

const GOALS = [...OBJECTIVE_KINDS, 'unknown', 'not_given'] as const;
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
	goals: { goal: Objective['kind']; quests: number }[];
	/** Only what some quest opens up. */
	unlocks: { unlock: UnlockChoice; quests: number }[];
	/** What the text finds by the other half of the objectives: named, or only meeting a condition. With all other conditions. */
	other: { way: QuestWay; found: number } | null;
	/** If no name has the text in it: names written nearly like it that find a quest in the same way, without the other conditions. */
	near: NearName[];
	tooLong: boolean;
	/** Groups of connected quests on the map. */
	groups: number;
	rows: (Quest & { questKind: WebQuest['questKind']; giver: Target; onMap: boolean; match: NameHit['match'] })[];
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

type FoundQuests = { ids: string[]; other: string[] | null; near: NearName[]; matches?: Map<string, NameHit['match']> };
/**
 * The quests that the text finds. `other`: by the other half of what objectives ask for. The levels of a person are
 * found by the name of the person, because an objective about them names nothing else.
 */
async function findQuests(source: PageSource, { text, way }: QuestConditions, locale: Locale): Promise<FoundQuests> {
	const types = way === 'name' ? (['quest'] as const) : way === 'unlock' ? (['item'] as const) : (['item', 'character', 'quest', 'landmark'] as const);
	const { hits } = await source.search.find({ text, types, categories: [], method: null, locale, offset: 0, limit: MAX_RESULTS, bare: way !== 'name' });
	const relation = way === 'unlock' ? 'quest_unlock' : 'quest_goal';
	/** What only meets a condition is said to do so, and is found in another way. */
	const inWay = (h: Holder) => way === 'unlock' || h.named === (way === 'goal');
	const levelsOf = async (people: Set<string>) =>
		way === 'unlock' || people.size === 0
			? new Map<string, string>()
			: new Map((await source.progressions()).flatMap(({ id, character: c }) => (c.state === 'resolved' && people.has(c.ref.id) ? [[id, c.ref.id]] : [])));
	const ids = hits.map((h) => h.ref.id);
	if (ids.length === 0) {
		const fits = async (things: string[]) => {
			const levels = await levelsOf(new Set(things));
			return new Set((await source.held(relation, [...things, ...levels.keys()])).filter(inWay).map((h) => levels.get(h.thing) ?? h.thing));
		};
		return { ids, other: null, near: await source.search.near({ text, types, locale, ...(way !== 'name' && { fits }) }) };
	}
	if (way === 'name') return { ids, other: null, near: [], matches: new Map(hits.map((h) => [h.ref.id, h.match])) };
	const levels = await levelsOf(new Set(hits.flatMap((h) => (h.ref.type === 'character' ? h.ref.id : []))));
	const holders = await source.holders(relation, [...ids, ...levels.keys()]);
	const of = (which: boolean) => holders.filter((h) => inWay(h) === which).map((h) => h.id);
	return { ids: of(true), other: way === 'unlock' ? null : of(false), near: [] };
}

/** null: there is no such page. */
export async function readQuests(
	source: PageSource,
	{ ignored, tooLong, ...read }: ReadQuestConditions,
	locale: Locale,
	page: number
): Promise<QuestListContent | null> {
	const { kinds: counts, givers, links, levels, days, goals: byGoal, recipes } = await source.questOutline();
	const kinds = kindLists(counts);
	const goals = GOALS.map((goal) => ({ goal, quests: byGoal[goal]?.length ?? 0 })).filter((g) => g.quests > 0);
	const opening = { recipe: recipes, completion: [...new Set(links.flatMap((l) => (l.kind === 'completion' ? l.to : [])))] };
	const unlocks = UNLOCK_CHOICES.map((unlock) => ({ unlock, quests: opening[unlock].length })).filter((u) => u.quests > 0);
	// Without a recipe among the rewards, such a search could only say that nothing was found.
	const canFind = read.way !== 'unlock' || opening.recipe.length > 0;
	const conditions: QuestConditions = {
		kind: kinds.some((k) => k.questKind === read.kind) ? read.kind : null,
		giver: givers.some((g) => g.id === read.giver) ? read.giver : null,
		linked: read.linked,
		goal: goals.some((g) => g.goal === read.goal) ? read.goal : null,
		unlock: unlocks.some((u) => u.unlock === read.unlock) ? read.unlock : null,
		text: canFind ? read.text : '',
		way: canFind ? read.way : 'name'
	};
	const edges = links.map(edgeOf);
	const onMap = new Set(questsOf(edges));
	const idsWith = { quest: [...onMap], level: levels, days };
	const byText = conditions.text === '' ? null : tooLong ? { ids: [], other: null, near: [], matches: undefined } : await findQuests(source, conditions, locale);
	const limits = [
		conditions.linked && idsWith[conditions.linked],
		conditions.goal && byGoal[conditions.goal]!,
		conditions.unlock && opening[conditions.unlock]
	].filter((ids) => ids !== null);
	const filterBy = (text: string[] | null | undefined) => {
		const [first, ...rest] = [...limits, ...(text ? [text] : [])].map((ids) => new Set(ids));
		return {
			type: 'quest' as const,
			...(conditions.kind && { questKind: conditions.kind }),
			...(conditions.giver && { giver: conditions.giver }),
			...(first && { ids: [...rest.reduce((left, ids) => left.intersection(ids), first)] })
		};
	};
	const found = await namesPage(source, filterBy(byText?.ids), locale, page);
	if (!found) return null;
	const other = byText?.other?.length ? (await source.names(filterBy(byText.other), locale, 0, 0)).total : 0;
	const facts = new Map((await source.resultFacts(found.refs)).map((f) => [entityKey(f.ref), f.quest!]));
	const rows = found.refs.map((ref) => ({ ref, ...facts.get(entityKey(ref))!, onMap: onMap.has(ref.id), match: byText?.matches?.get(ref.id) ?? null }));
	const people = givers.map(({ id, quests }) => ({ ref: { type: 'character' as const, id }, quests }));
	return {
		kind: 'quests',
		conditions,
		ignored:
			ignored ||
			!canFind ||
			conditions.kind !== read.kind ||
			conditions.giver !== read.giver ||
			conditions.goal !== read.goal ||
			conditions.unlock !== read.unlock,
		tooLong,
		kinds,
		givers: people,
		goals,
		unlocks,
		other: other > 0 ? { way: conditions.way === 'goal' ? 'goal_condition' : 'goal', found: other } : null,
		near: byText?.near ?? [],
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
