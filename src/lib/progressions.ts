import type { WebProgression } from './contracts/web.ts';

/** The festival states its rewards itself; other progressions have those of their levels. */
export const rewardsOf = ({ festival }: WebProgression, l: WebProgression['levels'][number]) =>
	festival?.rewards?.value?.find((r) => r.level === l.level)?.entries ?? l.rewards;

/** Nothing says what its levels belong to. */
export const isUnplaced = (p: WebProgression) => !['festival', 'guild', 'house'].includes(p.progressionKind);
