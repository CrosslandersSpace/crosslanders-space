import type { Target } from '../contracts/web.ts';
import type { QuestPage } from './read-model/read.ts';

const itemOf = (target: Target) => (target.state === 'resolved' && target.ref.type === 'item' ? [target.ref.id] : []);

/** The items that a quest asks for and gives: what stands on its screen with a picture. */
export const itemsOfQuest = ({ rewards, recipeUnlocks, objectives }: Pick<QuestPage, 'rewards' | 'recipeUnlocks' | 'objectives'>): string[] => [
	...rewards.flat().flatMap((s) => (s.kind === 'target' ? itemOf(s.target) : ((s.kind === 'choice' ? s.items : s.matches) ?? []).flatMap(itemOf))),
	...(recipeUnlocks?.value ?? []).flatMap(({ item }) => itemOf(item)),
	...objectives.flatMap((o) => [o.target, ...(o.matches?.rows ?? [])].flatMap(itemOf))
];
/** The items that the words of articles name: each stands there as `{ target }`. */
export function itemsInWords(words: unknown): string[] {
	if (Array.isArray(words)) return words.flatMap(itemsInWords);
	if (typeof words !== 'object' || words === null) return [];
	const own = 'target' in words ? itemOf(words.target as Target) : [];
	return [...own, ...Object.values(words).flatMap(itemsInWords)];
}
