import type { PlaceId } from './places.ts';

export type Point = readonly [x: number, y: number, z: number];
/** `at`: what is looked at. `from`: from which side. `wide`, `high`: the metres that have to fit. */
export type Framing = { at: Point; from: Point; wide: number; high: number; /** On a high window: what is looked at there instead. */ narrow?: Point };
/** Degrees from the lower to the upper edge of the whole picture. */
export const FIELD = 30;
/** The whole picture is as wide as this, times its height. */
export const SHAPE = 16 / 9;
/** Of the height of the window from its upper edge: where the eyes are of whoever speaks. The words lie below. */
export const EYES = { wide: 0.3, narrow: { talk: 0.26, menu: 0.22 } } as const;
/**
 * Near to somebody. `eyes`: their height; `side`: the camera stands so far to the right of the one who looks to the
 * front, for one metre before; `high`: metres from the lower to the upper edge. Somebody at a place with panels at both
 * sides stands a little to the left, and the middle is free for a thing.
 */
function near([x, eyes, z]: Point, side: number, high: number, kind: 'talk' | 'menu'): Framing {
	const from: Point = [side, 0.1, 1];
	const [rx, , rz] = unit(cross([-from[0], 0, -from[2]], [0, 1, 0]));
	const shift = kind === 'menu' ? 0.12 * high * SHAPE : 0;
	const at = (share: number, aside: number): Point => [x + rx * aside, eyes - (0.5 - share) * high, z + rz * aside];
	return { at: at(EYES.wide, shift), from, wide: high, high, narrow: at(EYES.narrow[kind], 0) };
}
export const VIEWS: Record<PlaceId | 'home', Framing> = {
	home: { at: [0, 3.3, -3], from: [0, 0.2, 1], wide: 33, high: 14.5 },
	world: near([-2, 1.9, -8], 0.12, 4.6, 'talk'),
	start: near([3.4, 1.5, 6], -0.25, 4, 'talk'),
	items: near([-9.3, 2, -5.6], 0.75, 4.8, 'menu'),
	furniture: near([-10.4, 1.5, 3.2], 0.5, 5, 'menu'),
	fashion: near([-7.8, 1.7, 6.7], 0.4, 4.4, 'menu'),
	photos: near([10.4, 1.7, -0.9], -0.6, 4.6, 'talk'),
	questions: near([9.4, 1.8, 3.9], -0.6, 4.4, 'talk'),
	songs: near([7.9, 1.7, -5.6], -0.6, 4.6, 'menu')
};
/** The same place on a window that is higher than wide. */
export const onWindow = (view: Framing, isHigh: boolean): Framing => (isHigh && view.narrow ? { ...view, at: view.narrow, wide: view.high * 0.45 } : view);
/** Where the name of each place hangs. */
export const SIGNS: Record<PlaceId, Point> = {
	world: [-2, 3.7, -8],
	start: [3.9, 2.9, 6],
	items: [-10.6, 4.2, -7],
	furniture: [-12.6, 3, 1.6],
	fashion: [-8.4, 3, 6.7],
	photos: [12, 5, -1.6],
	questions: [10.4, 3.1, 4.4],
	songs: [8.8, 3.2, -6]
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
function minus(a: Point, b: Point): Point {
	return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function dot(a: Point, b: Point): number {
	return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a: Point, b: Point): Point {
	return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function unit(a: Point): Point {
	const long = Math.hypot(...a);
	return [a[0] / long, a[1] / long, a[2] / long];
}
