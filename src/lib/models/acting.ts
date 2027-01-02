import type { Lack, Point, Role } from '../contracts/assets.ts';

/** A movement as the viewer gets it. */
export type Acting = { path: string; roles: Role[]; box: [Point, Point]; /** From this side all figures are seen. null: from the usual one. */ view: number | null; lacks: Lack[] };
/** How the face of a head changes, for the model at `model`. */
export type Face = { model: string; eyes: { path: string; material: number }; mouth: { path: string; material: number }; brows: { path: string; left: string; right: string } };

export const BEATS = ['enter', 'loop', 'exit'] as const;
export type Beat = (typeof BEATS)[number];
/** Seconds of each part that a movement has. */
export type Lengths = Partial<Record<Beat, number>>;
/** In the game a loop goes on until the player ends it. Here it goes on for about so many seconds, so that the end is seen too. */
const LOOPING = 6;
/** The last picture stays so long before it all begins again. */
const RESTING = 0.8;

/** What is seen so many seconds after the beginning. Without an end the loop goes on for ever, as in the game. */
export function beatAt(seconds: number, { enter = 0, loop = 0, exit = 0 }: Lengths): { beat: Beat; at: number } {
	if (loop > 0 && exit === 0) return seconds < enter ? { beat: 'enter', at: seconds } : { beat: 'loop', at: (seconds - enter) % loop };
	const looping = loop > 0 ? loop * Math.max(1, Math.round(LOOPING / loop)) : 0;
	const now = seconds % (enter + looping + exit + RESTING);
	if (now < enter) return { beat: 'enter', at: now };
	if (now < enter + looping) return { beat: 'loop', at: (now - enter) % loop };
	return exit > 0 ? { beat: 'exit', at: Math.min(now - enter - looping, exit) } : { beat: 'enter', at: enter };
}

/** Of a face: from this second on this small picture of its sheet. */
export type FaceStep = [seconds: number, column: number, row: number];
export function cellAt(steps: FaceStep[] | undefined, seconds: number): [column: number, row: number] {
	const now = steps?.findLast(([from]) => from <= seconds + 1e-4);
	return now ? [now[1], now[2]] : [0, 0];
}
