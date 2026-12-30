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

/** Where to look: at the piece while it is as near as at the start, and at all of it once all of it is seen. */
export function middleAt(near: number, start: number, piece: Point, all: Point): Point {
	const share = start > 1 ? Math.min(1, Math.max(0, (near - 1) / (start - 1))) : 0;
	return all.map((n, i) => n + (piece[i]! - n) * share) as Point;
}

/** In another pose the piece needs `now` to fill the picture and no longer `start`. The steps of the reader mean the same: 1 shows all, `start` the piece. */
export const nearIn = (near: number, start: number, now: number): number => (start > 1 && near > 1 ? 1 + ((near - 1) / (start - 1)) * (Math.max(1, now) - 1) : near);
