import type { WebProgression } from './contracts/web.ts';

/** The festival states its rewards itself; other progressions have those of their levels. */
export const rewardsOf = ({ festival }: WebProgression, l: WebProgression['levels'][number]) =>
	festival?.rewards?.value?.find((r) => r.level === l.level)?.entries ?? l.rewards;

/**
 * The points up to each level, added up by this site. null: one of them is not stated, and a sum without it
 * would be too low. The levels come in their order.
 */
export function pointsUpTo(levels: WebProgression['levels']): (number | null)[] {
	let sum: number | null = 0;
	// With a level missing between two others its points would be missing too.
	return levels.map(({ level, points }, i) => {
		const follows = i === 0 ? level <= 1 : level === levels[i - 1]!.level + 1;
		sum = sum !== null && follows && points.state === 'given' ? sum + points.value : null;
		return sum;
	});
}

/** Nothing says what its levels belong to. */
export const isUnplaced = (p: WebProgression) => !['festival', 'guild', 'house'].includes(p.progressionKind);
