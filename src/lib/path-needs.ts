import type { LabelRef, Target } from './contracts/web.ts';
import type { PageContext } from './page-context.ts';
import type { PathGoal, PathStep } from './server/editorial/first-steps.ts';

/** What the game calls it; null: nothing that a reader could go by. */
export function namedBy(page: PageContext, label: LabelRef): string | null {
	const word = page.labelOf(label);
	return 'text' in word && !word.nameless ? word.text : null;
}

/** Kinds whose thing somebody has to have in the end, however it is had. */
const GATHERED: PathGoal['kind'][] = ['own_item', 'deliver', 'buy', 'craft'];

/** What a step asks somebody to have, each thing once with the highest number, in the order of the step. */
export function neededFor({ goals }: Pick<PathStep, 'goals'>): PathGoal[] {
	const needs = new Map<string, PathGoal>();
	for (const goal of goals) {
		if (!GATHERED.includes(goal.kind)) continue;
		// A condition that one thing alone meets is as good as its name.
		const target = goal.target.state === 'resolved' ? goal.target : (goal.only ?? goal.target);
		const tags = target === goal.target ? goal.targetTags : [];
		if (target.state !== 'resolved' && (tags ?? []).length === 0) continue;
		const key = target.state === 'resolved' ? `${target.ref.type}|${target.ref.id}` : JSON.stringify(tags);
		const known = needs.get(key);
		const amount = (g: PathGoal) => (g.quantity.state === 'given' ? g.quantity.value : 0);
		if (!known || amount(goal) > amount(known)) needs.set(key, { ...goal, target, targetTags: tags });
	}
	return [...needs.values()];
}

/** Whom somebody talks to, each once. `giver` first. */
export function peopleOf({ giver, goals }: Pick<PathStep, 'giver' | 'goals'>): Target[] {
	const people = new Map<string, Target>();
	for (const target of [giver, ...goals.filter((g) => g.kind === 'talk').map((g) => g.target)])
		if (target.state === 'resolved' && target.ref.type === 'character') people.set(target.ref.id, target);
	return [...people.values()];
}
