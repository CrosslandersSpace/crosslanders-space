/** What the fields about connections of quests need beside the readers that every field uses. */
import { nullable, object, optional, oneOf, count, id, key } from './decode.ts';
import { Rejected, type Problems } from './problems.ts';

/**
 * One step of a guidance. `no_text`: the quest is known, but no language has a name for it. The ID stands in
 * `target_ref` then, and only then.
 */
export const guideStep = object({
	stage: count,
	quest_id: nullable(id),
	reference_state: oneOf(['resolved', 'unavailable', 'unresolved', 'no_text']),
	target_ref: optional(object({ dataset: key, id }))
});
type GuideStep = ReturnType<typeof guideStep>;

/** The same step as a reference that has an ID exactly if the quest is known. A quest without a name stays one. */
export function stepReference(step: GuideStep, where: string): { state: 'resolved' | 'unavailable' | 'unresolved'; id: number | null } {
	const { reference_state: state, quest_id: quest, target_ref: target } = step;
	if (state !== 'no_text') {
		if (target) throw new Rejected('reference_contradicts_its_state', where);
		return { state, id: quest };
	}
	if (quest !== null || (target && target.dataset !== 'quests')) throw new Rejected('reference_contradicts_its_state', where);
	return target ? { state: 'resolved', id: target.id } : { state: 'unresolved', id: null };
}

type LevelLists = {
	quests: { id: number; progression_levels?: { progression_id: number | null; level: number }[] | undefined }[];
	progressions: { id?: number | undefined; levels: { level: number; quest_refs?: { quest_id: number | null }[] | undefined }[] }[];
};
/**
 * The page of a quest says which levels list it, and the page of the levels which quests they list. The export has
 * both. If they differ, each page still shows what its own record states.
 */
export function compareLevelLists({ quests, progressions }: LevelLists, problems: Problems): void {
	const ofLevels = new Set<string>();
	let known = false;
	for (const p of progressions)
		for (const { level, quest_refs: refs } of p.levels) {
			known ||= refs !== undefined;
			for (const r of refs ?? []) if (p.id !== undefined && r.quest_id !== null) ofLevels.add(`${p.id}|${level}|${r.quest_id}`);
		}
	if (!known || !quests.some((q) => q.progression_levels)) return;
	const ofQuests = new Set(
		quests.flatMap((q) => (q.progression_levels ?? []).flatMap((l) => (l.progression_id === null ? [] : [`${l.progression_id}|${l.level}|${q.id}`])))
	);
	ofLevels.symmetricDifference(ofQuests).forEach(() => problems.warn('level_lists_differ', 'quests[].progression_levels'));
}
