import type { Point } from '../contracts/assets.ts';

/** Three corners, one after the other: seen from the side where they turn to the left. */
export type Face = readonly [Point, Point, Point];
/** Points along the longer side of the small picture in which is counted. */
const SIZE = 96;

/** The part of a thing that takes a dye, 0 to 1, of all that is seen of it from one side. `turn` and `lift` in degrees. */
export function dyedShare(faces: readonly { face: Face; dyed: boolean }[], { turn, lift }: { turn: number; lift: number }): number {
	const [a, b] = [turn, lift].map((n) => (n * Math.PI) / 180) as [number, number];
	// To the right, up, and towards the eye.
	const axes: [Point, Point, Point] = [[Math.cos(a), 0, -Math.sin(a)], [-Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b)], [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]];
	const turned = faces.map(({ face, dyed }) => ({ dyed, at: face.map((p) => axes.map((to) => to[0] * p[0] + to[1] * p[1] + to[2] * p[2]) as Point) as [Point, Point, Point] }));
	const least = [Infinity, Infinity];
	const most = [-Infinity, -Infinity];
	for (const { at } of turned)
		for (const p of at)
			for (const i of [0, 1]) {
				least[i] = Math.min(least[i]!, p[i]!);
				most[i] = Math.max(most[i]!, p[i]!);
			}
	const step = Math.max(most[0]! - least[0]!, most[1]! - least[1]!) / SIZE;
	if (!(step > 0)) return 0;
	const near = new Float64Array(SIZE * SIZE).fill(-Infinity);
	const seen = new Uint8Array(SIZE * SIZE);
	for (const { at, dyed } of turned) {
		const [p, q, r] = at.map(([x, y, z]) => [(x - least[0]!) / step, (y - least[1]!) / step, z]) as [Point, Point, Point];
		const twice = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
		if (twice <= 0) continue;
		const from = (i: 0 | 1) => Math.max(0, Math.ceil(Math.min(p[i], q[i], r[i]) - 0.5));
		const to = (i: 0 | 1) => Math.min(SIZE - 1, Math.floor(Math.max(p[i], q[i], r[i]) - 0.5));
		for (let y = from(1); y <= to(1); y++)
			for (let x = from(0); x <= to(0); x++) {
				const [dx, dy] = [x + 0.5 - p[0], y + 0.5 - p[1]];
				const u = (dx * (r[1] - p[1]) - dy * (r[0] - p[0])) / twice;
				const v = ((q[0] - p[0]) * dy - (q[1] - p[1]) * dx) / twice;
				if (u < 0 || v < 0 || u + v > 1) continue;
				const depth = p[2] + u * (q[2] - p[2]) + v * (r[2] - p[2]);
				const i = y * SIZE + x;
				if (depth <= near[i]!) continue;
				near[i] = depth;
				seen[i] = dyed ? 2 : 1;
			}
	}
	const all = seen.reduce((sum, one) => sum + Math.min(one, 1), 0);
	return all === 0 ? 0 : seen.filter((one) => one === 2).length / all;
}

/**
 * How far to turn the first view so that a chosen dye is seen: a piece of a wall takes it on one side only, and that is
 * often the back. Half a turn, or none.
 *
 * Only where little of it is seen and much more from behind. Measured on 2026-12-29 on 845 things that do not hang on a
 * wall and take a dye: the walls that it turns show it on 0 to 27 % of what is seen, and at least 2 times as much from
 * behind. Next come a lamp with a face (35 %) and picture frames (49 %), which have to keep their front.
 */
export function dyedSide(faces: readonly { face: Face; dyed: boolean }[], { turn, lift }: { turn: number; lift: number }): 0 | 180 {
	const front = dyedShare(faces, { turn, lift });
	return front < 0.31 && dyedShare(faces, { turn: turn + 180, lift }) > front * 1.85 + 0.02 ? 180 : 0;
}
