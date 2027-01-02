import { heightIn, HOST, inGarden, LAID, type PlanId, PLANS } from './garden.ts';
import { type PlaceId } from './places.ts';

export type Point = readonly [x: number, y: number, z: number];
/** `at`: what is looked at. `from`: from which side. `wide`, `high`: the metres that have to fit. */
export type Framing = { at: Point; from: Point; wide: number; high: number };
export type ViewName = PlaceId | 'home';
/** Degrees from the lower to the upper edge of the whole picture. Narrow, so that what is at the back stays large. */
export const FIELD = 22;
/** The garden with all its places is as wide as this, times its height. A window of another shape shows more around it. */
export const SHAPE: Record<PlanId, number> = { wide: 1.95, high: 0.53 };
/** The stills of the first view are so much larger than the garden, for windows of such shapes. They are cut to the window. */
export const STILLS = {
	wide: { plan: 'wide', across: 1.24, down: 1.03 },
	broad: { plan: 'wide', across: 1, down: 1.9 },
	tall: { plan: 'high', across: 1.85, down: 1 },
	high: { plan: 'high', across: 1.25, down: 1.2 }
} as const satisfies Record<string, { plan: PlanId; across: number; down: number }>;
/** Near a place the picture is as high as the window, and cut at the sides. */
export const NEAR_STILLS = { wide: { plan: 'wide', across: 1.13, down: 1 }, high: { plan: 'high', across: 1.25, down: 1 } } as const satisfies Record<string, { plan: PlanId; across: number; down: number }>;
/**
 * So far from the middle of the picture somebody stands, in parts of its width; more is further right. The panel of a
 * place lies at the other side of a wide window: the lists at the left, and at the items and the songs also a card at the right.
 */
const ASIDE: Partial<Record<PlaceId, number>> = { items: 0.06, songs: 0.06, furniture: -0.12, fashion: -0.12 };
/** Of the height of the window from its upper edge: so much is the header, and the eyes are not above the second one. */
const HEADER: Record<PlanId, readonly [header: number, eyes: number]> = { wide: [0.14, 0.24], high: [0.13, 0.19] };

const slope = Math.tan((FIELD * Math.PI) / 360);
const HOME: Record<PlanId, Framing> = {
	wide: { at: [0, 1.1, -0.6], from: [0, 0.7, 1], wide: 37, high: 19 },
	high: { at: [0, 0.9, -2.2], from: [0, 0.9, 1], wide: 17, high: 31 }
};
/** Metres from the lower to the upper edge near somebody. */
const NEAR = 4.6;
/** Near to the resident of a place, a little from the side. The whole head is below the header, and the words lie below the face. */
function near(plan: PlanId, id: PlaceId): Framing {
	const { host, eyes, hat } = LAID[id];
	const spot = inGarden(plan, id, host);
	const aside = ASIDE[id] ?? 0;
	const high = NEAR * PLANS[plan].places[id].size;
	const turn = ((PLANS[plan].places[id].turn + (aside ? 14 : 4)) * Math.PI) / 180;
	// As in a talk of the game: as high as the eyes. Under a large hat a little lower, or it would hide them.
	const from: Point = [Math.sin(turn), id === 'fashion' ? 0 : id === 'records' ? 0.3 : 0.08, Math.cos(turn)];
	const [header, least] = HEADER[plan];
	const share = Math.max(least, header + hat / NEAR);
	const by = plan === 'wide' ? -aside * high * SHAPE.wide : 0;
	const y = heightIn(plan)(spot.x, spot.z) + eyes * PLANS[plan].places[id].size;
	return { at: [spot.x + Math.cos(turn) * by, y - (0.5 - share) * high, spot.z - Math.sin(turn) * by], from, wide: plan === 'high' ? high * SHAPE.high : high, high };
}
export const viewOf = (plan: PlanId, name: ViewName): Framing => (name === 'home' ? HOME[plan] : near(plan, name));
/** Where the name of a place hangs. */
export function signOf(plan: PlanId, id: PlaceId): Point {
	const { sign, signHigh } = LAID[id];
	const [x, up, z] = (plan === 'high' && signHigh) || sign;
	const to = inGarden(plan, id, { x, z, up });
	const { x: a, z: b } = PLANS[plan].places[id];
	return [to.x, heightIn(plan)(a, b) + to.up, to.z];
}
export { HOST };

/**
 * Where the camera stands so that a view fits. `seen`: the part of the whole picture that the window shows, 1 for all of it.
 */
export function standFor({ at, from, wide, high }: Framing, shape: number, seen: { wide: number; high: number } = { wide: 1, high: 1 }): Point {
	const away = Math.max(high / 2 / slope / seen.high, wide / 2 / slope / shape / seen.wide);
	const long = Math.hypot(...from);
	return [at[0] + (from[0] / long) * away, at[1] + (from[1] / long) * away, at[2] + (from[2] / long) * away];
}

/**
 * In percent of the whole first picture from its left and upper edge. Near a place `shape` is the width of the window for
 * its height, and `part` how much of the height of the picture it shows.
 */
export function placeInPicture(point: Point, plan: PlanId, name: ViewName = 'home', shape = SHAPE[plan], part = 1): { left: number; top: number } {
	const view = viewOf(plan, name);
	const eye = standFor(view, SHAPE[plan], { wide: (part * shape) / SHAPE[plan], high: part });
	const ahead = unit(minus(view.at, eye));
	const right = unit(cross(ahead, [0, 1, 0]));
	const up = cross(right, ahead);
	const to = minus(point, eye);
	const far = dot(to, ahead) * slope * part;
	return { left: 50 + (50 * dot(to, right)) / far / shape, top: 50 - (50 * dot(to, up)) / far };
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
