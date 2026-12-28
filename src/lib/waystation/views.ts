import type { PlaceId } from './places.ts';

export type Point = readonly [x: number, y: number, z: number];
/** `at`: what is looked at. The words lie over the lowest third, so it is rather low. `from`: from which side. `wide`, `high`: the metres that have to fit. */
export type Framing = { at: Point; from: Point; wide: number; high: number; /** On a high window: the X of whoever speaks there, where that is not the middle. */ narrow?: number };
/** Degrees from the lower to the upper edge of the whole picture. */
export const FIELD = 30;
/** The whole picture is as wide as this, times its height. */
export const SHAPE = 16 / 9;
export const VIEWS: Record<PlaceId | 'home', Framing> = {
	home: { at: [0, 4.3, 0], from: [0, 0.1, 1], wide: 33, high: 14.5 },
	world: { at: [-1.3, 0.3, 6.3], from: [0.1, 0.15, 1], wide: 6, high: 4 },
	start: { at: [3.3, 0.25, 5.1], from: [-0.12, 0.16, 1], wide: 6.4, high: 4.4, narrow: 4.7 },
	items: { at: [-3.7, 1.05, -4], from: [0.12, 0.14, 1], wide: 7, high: 4.6 },
	furniture: { at: [-11.2, 0.35, 5.6], from: [0.25, 0.42, 1], wide: 7, high: 5.6 },
	fashion: { at: [7.9, 0.75, 4.4], from: [0.1, 0.14, 1], wide: 5.4, high: 4, narrow: 9 },
	photos: { at: [6.4, 1.5, -1.2], from: [0, 0.03, 1], wide: 6.4, high: 5, narrow: 5.6 },
	questions: { at: [11.6, 0.6, 3.6], from: [-0.2, 0.26, 1], wide: 7.4, high: 5.2, narrow: 10.2 },
	songs: { at: [0.4, 0.8, -3.2], from: [0.1, 0.12, 1], wide: 7, high: 4 }
};
/** Where the name of each place hangs. */
export const SIGNS: Record<PlaceId, Point> = {
	world: [-1.6, 2.5, 6.4],
	start: [4.0, 2.1, 5.4],
	items: [-3.9, 3.7, -4.4],
	furniture: [-11.4, 2.7, 5.2],
	fashion: [8.2, 2.7, 4.2],
	photos: [6.4, 5.1, -1.4],
	questions: [12.8, 2.7, 3.2],
	songs: [0.9, 2.3, -3.4]
};

const slope = Math.tan((FIELD * Math.PI) / 360);
/**
 * Where the camera stands so that a view fits. `seen`: the part of the whole picture that the window shows, 1 for all of it.
 */
export function standFor({ at, from, wide, high }: Framing, seen: { wide: number; high: number } = { wide: 1, high: 1 }): Point {
	const away = Math.max(high / 2 / slope / seen.high, wide / 2 / slope / SHAPE / seen.wide);
	const long = Math.hypot(...from);
	return [at[0] + (from[0] / long) * away, at[1] + (from[1] / long) * away, at[2] + (from[2] / long) * away];
}

/** In percent of the whole picture from its left and upper edge. */
export function placeInPicture(point: Point, view: Framing = VIEWS.home): { left: number; top: number } {
	const eye = standFor(view);
	const ahead = unit(minus(view.at, eye));
	const right = unit(cross(ahead, [0, 1, 0]));
	const up = cross(right, ahead);
	const to = minus(point, eye);
	const far = dot(to, ahead) * slope;
	return { left: 50 + (50 * dot(to, right)) / far / SHAPE, top: 50 - (50 * dot(to, up)) / far };
}
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Point): Point => {
	const long = Math.hypot(...a);
	return [a[0] / long, a[1] / long, a[2] / long];
};
