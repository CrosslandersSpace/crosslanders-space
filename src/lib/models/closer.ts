import type { Point } from '../contracts/assets.ts';
import type { Look } from './scene.ts';

/** So much of the picture is filled, in the direction in which the piece is larger. */
export const FILLED = 0.86;

/**
 * How far away the camera has to be from `middle` so that all these points fill the picture, seen from this side.
 * `tall`, `wide`: half of what is seen up and across, at a distance of 1.
 */
export function awayFrom(points: Iterable<Point>, middle: Point, { turn, lift }: Pick<Look, 'turn' | 'lift'>, tall: number, wide: number): number {
	const [t, l] = [(turn * Math.PI) / 180, (lift * Math.PI) / 180];
	const towards = [Math.sin(t) * Math.cos(l), Math.sin(l), Math.cos(t) * Math.cos(l)];
	const right = [Math.cos(t), 0, -Math.sin(t)];
	const up = [-Math.sin(t) * Math.sin(l), Math.cos(l), -Math.cos(t) * Math.sin(l)];
	let away = 0;
	for (const point of points) {
		const along = (axis: number[]) => axis.reduce((sum, a, i) => sum + a * (point[i]! - middle[i]!), 0);
		away = Math.max(away, along(towards) + Math.max(Math.abs(along(up)) / tall, Math.abs(along(right)) / wide) / FILLED);
	}
	return away;
}

/** The same for somebody who stands, whoever goes around them: their size stays, and all of them is seen from every side. */
export function awayAround([wide, high, deep]: Point, tall: number, aspect: number): number {
	const round = Math.max(wide, deep) / 2;
	return round / 2 + Math.max(high / 2, round / aspect) / tall;
}

/** Where to look: at the piece while it is as near as at the start, and at all of it once all of it is seen. */
export function middleAt(near: number, start: number, piece: Point, all: Point): Point {
	const share = start > 1 ? Math.min(1, Math.max(0, (near - 1) / (start - 1))) : 0;
	return all.map((n, i) => n + (piece[i]! - n) * share) as Point;
}

/** In another pose the piece needs `now` to fill the picture and no longer `start`. The steps of the reader mean the same: 1 shows all, `start` the piece. */
export const nearIn = (near: number, start: number, now: number): number => (start <= 1 ? (near * now) / start : near > 1 ? 1 + ((near - 1) / (start - 1)) * (Math.max(1, now) - 1) : near);

/** Parts of a standing body, in metres: from where to where, and how far out to the sides. */
type Part = { low: number; high: number; round: number };
const HEAD: Part = { low: 1.42, high: 2, round: 0.25 };
const PARTS: Record<string, Part> = {
	hat: { low: 1.36, high: 2.1, round: 0.34 },
	hair: { low: 1.3, high: 2.08, round: 0.32 },
	glasses: HEAD,
	beard: HEAD,
	// With the head, which would be cut off else.
	torso: { low: 0.7, high: 1.92, round: 0.42 },
	back: { low: 0.7, high: 1.92, round: 0.5 },
	legs: { low: -0.03, high: 1.2, round: 0.36 },
	feet: { low: -0.04, high: 0.46, round: 0.34 }
};
/** What is shown of a body for something that covers these parts: the same for everything there, so that two shirts have one size. null: of none of them anything is known. */
export function partOf(covers: readonly string[]): Part | null {
	const parts = covers.flatMap((c) => PARTS[c] ?? []);
	return parts.length === 0 ? null : { low: Math.min(...parts.map((p) => p.low)), high: Math.max(...parts.map((p) => p.high)), round: Math.max(...parts.map((p) => p.round)) };
}
/** The height of the picture that a part has, as points around the body, and its middle. */
export function frameOf({ low, high, round }: Part): { middle: Point; points: Point[] } {
	return { middle: [0, (low + high) / 2, 0], points: [low, high].flatMap((y) => [-round, round].flatMap((x): Point[] => [[x, y, 0], [0, y, x]])) };
}
const AROUND = Array.from({ length: 24 }, (_, i) => i * 15);
/** How far away the camera has to be at each of 24 sides. */
export const awayAt = (points: Point[], middle: Point, lift: number, tall: number, wide: number): number[] => AROUND.map((turn) => awayFrom(points, middle, { turn, lift }, tall, wide));
/** The same between two of them. */
export function awayBetween(sides: number[], turn: number): number {
	const at = ((((turn % 360) + 360) % 360) / 360) * sides.length;
	const [a, b] = [sides[Math.floor(at) % sides.length]!, sides[(Math.floor(at) + 1) % sides.length]!];
	return a + (b - a) * (at % 1);
}

/** How far the picture is moved on the screen, in halves of its height: to the right and up. */
export type Shift = { x: number; y: number };
/** Something of the thing stays in sight: the nearer, the farther it can be moved. */
export function shifted({ x, y }: Shift, near: number): Shift {
	const most = Math.max(0, near - 0.75);
	return { x: Math.min(most, Math.max(-most, x)), y: Math.min(most, Math.max(-most, y)) };
}
/** Comes closer by `times`, and what is under the pointer stays there. */
export const shiftedAt = (shift: Shift, at: Shift, times: number): Shift => ({ x: at.x + (shift.x - at.x) * times, y: at.y + (shift.y - at.y) * times });
