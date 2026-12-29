import { edgeOf } from '../../contracts/quest-relations.ts';
import type { EntityRef, Objective, Target, WebQuest } from '../../contracts/web.ts';
import type { PageSource } from '../read-model/source.ts';

/*
 * The order in which the game itself lists its first quests, to read their story again. The game has two lists of its
 * own: the guidance, a quest whose stages point to other quests, and a quest that only asks to finish others, one after
 * the other. Neither says when a quest can be accepted, and this site sends nobody along them.
 */
export type GuidedOrder = { /** The quests that are such a list, and tell nothing themselves. */ lists: string[]; quests: string[] };

const questRef = (id: string): EntityRef => ({ type: 'quest', id });
const idOf = (target: Target) => (target.state === 'resolved' && target.ref.type === 'quest' ? target.ref.id : null);
const inOrder = (goals: Objective[]) => [...goals].sort((a, b) => a.stage - b.stage || a.position - b.position);

/** The quests that only ask to finish others, one in each stage, in this order. null: it is no such list. */
function listOf(quest: WebQuest): string[] | null {
	const goals = inOrder(quest.objectives);
	const ids = goals.flatMap((o) => (o.kind === 'finish_quest' && idOf(o.target)) || []);
	const stages = new Set(goals.map((o) => o.stage));
	return goals.length > 1 && ids.length === goals.length && stages.size === goals.length ? ids : null;
}

/** null: the release has no guidance. */
export async function readGuidedOrder(source: PageSource): Promise<GuidedOrder | null> {
	const edges = (await source.questOutline()).links.map(edgeOf);
	const countOf = (kind: string) => {
		const found = new Map<string, Set<string>>();
		for (const e of edges) if (e.kind === kind) found.set(e.to, (found.get(e.to) ?? new Set()).add(e.from));
		return found;
	};
	const [chosen] = [...countOf('guide_step')].sort(([a, x], [b, y]) => y.size - x.size || Number(a) - Number(b));
	if (!chosen) return null;
	const [id, guided] = chosen;
	const lists = [...countOf('completion_requires')].filter(([other, all]) => other !== id && all.size > 1 && all.intersection(guided).size > 1).map(([other]) => other);
	const heads = new Map((await source.entities([id, ...lists].map(questRef))).flatMap((e) => (e.type === 'quest' ? [[e.id, e] as const] : [])));
	const guide = heads.get(id);
	if (!guide) return null;
	const listed = lists
		.flatMap((other) => {
			const quest = heads.get(other);
			const ids = quest && listOf(quest);
			return ids ? [{ id: other, ids }] : [];
		})
		.sort((a, b) => b.ids.length - a.ids.length || Number(a.id) - Number(b.id))[0];
	const before = listed?.ids.slice(0, listed.ids.findIndex((q) => guided.has(q))) ?? [];
	const stages = [...(guide.guideSteps?.value ?? [])].sort((a, b) => a.stage - b.stage).flatMap((s) => s.quests.flatMap((t) => idOf(t) ?? []));
	return { lists: [id, ...(listed ? [listed.id] : [])], quests: [...before, ...stages] };
}
