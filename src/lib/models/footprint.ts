import type { Point } from '../contracts/assets.ts';
import type { ItemSystems, Surface } from '../contracts/systems.ts';

/** Metres along one cell of the placement grid. */
export const CELL = 0.5;
export type Cells = { width: number; depth: number; height: number };
export type Box = [least: Point, most: Point];

/**
 * Where the box of cells lies around the origin of a model: along each axis, the part of it that is below 0. No file
 * says it. It was measured on 2026-12-28 on all 1,405 models of 1,045 items that have both, by how far a model reaches
 * out of the box on any side:
 *
 * | held by | models | origin in the middle of | ≤ 0.1 m | ≤ 0.25 m | the best corner, ≤ 0.25 m |
 * | ground  | 1,100  | the bottom              | 546     | 1,002    | 223 |
 * | wall    | 273    | the back                | 209     | 256      | 37  |
 * | ceiling | 30     | the top                 | 17      | 25       | 0   |
 *
 * A corner fits better by more than 2 cm for 2 models on the ground and for none of the others. The two things that hang
 * in the air fit nothing, and nothing with `corner` was there: for these no box is drawn.
 */
const BELOW: Partial<Record<Surface, Point>> = { ground: [0.5, 0, 0.5], wall: [0.5, 0.5, 0], ceiling: [0.5, 1, 0.5] };
/** Along this axis lies the side of the box by which it is held. */
const HELD = { ground: 1, wall: 2, ceiling: 1 } as const;

export function boxOf(held: Surface | null, { width, depth, height }: Cells): Box | null {
	const below = held && BELOW[held];
	if (!below) return null;
	const size = [width, height, depth].map((n) => n * CELL);
	return [size.map((s, i) => 0 - s * below[i]!) as Point, size.map((s, i) => s * (1 - below[i]!)) as Point];
}

/** The lines of the grid on the side by which it is held, and the edges of the rest. Each line once. */
export function linesOf(held: Surface | null, cells: Cells): Box[] {
	const box = boxOf(held, cells);
	if (!box) return [];
	const [least, most] = box;
	const across = HELD[held as keyof typeof HELD];
	const count = [cells.width, cells.height, cells.depth];
	const flat = [0, 1, 2].filter((i) => i !== across);
	const [at, far] = held === 'ceiling' ? [most[across], least[across]] : [least[across], most[across]];
	const line = (along: number, places: Record<number, number>): Box => {
		const point = (n: number) => [0, 1, 2].map((i) => (i === along ? n : places[i]!)) as Point;
		return [point(least[along]!), point(most[along]!)];
	};
	const ends = (i: number) => [...new Set([least[i]!, most[i]!])];
	const lines: Box[] = [];
	for (const [along, by] of [flat, [...flat].reverse()] as [number, number][]) {
		if (count[along] === 0) continue;
		for (let i = 0; i <= count[by]!; i++) lines.push(line(along, { [by]: least[by]! + i * CELL, [across]: at }));
		if (far !== at) for (const side of ends(by)) lines.push(line(along, { [by]: side, [across]: far }));
	}
	const [a, b] = flat as [number, number];
	if (far !== at) for (const p of ends(a)) for (const q of ends(b)) lines.push(line(across, { [a]: p, [b]: q }));
	return lines;
}

/** On what an item is held, and its cells if they can be drawn: only one size, and one side for all its settings. */
export function placeOf({ placement, footprint }: Pick<ItemSystems, 'placement' | 'footprint'>): { held: Surface | null; cells: Cells | null } {
	const sides = new Set(placement?.value?.map((p) => p.surface));
	const held = sides.size === 1 ? [...sides][0]! : null;
	const [size, ...others] = footprint?.value?.sizes ?? [];
	if (!size || others.length > 0) return { held, cells: null };
	const cells = { width: size.width, depth: size.depth, height: size.height };
	return { held, cells: linesOf(held, cells).length > 0 ? cells : null };
}

// ——— The view that compares sizes ———

/** How high above the ground the origin of a thing is there. The game leaves that to the player; this is only a choice of this site. */
export function hang(held: Surface | null, least: number): number {
	const usual = { ground: 0, wall: 1.4, ceiling: 2.6, air: 2.2, corner: 0 }[held ?? 'ground'];
	return usual === 0 ? 0 : Math.max(usual, -least);
}
/**
 * The plain piece of wall or ceiling to which a thing is held in the view: where its middle is, and its size. It
 * touches the thing, which may reach a little past its own origin. null: it stands on the ground, or nobody knows.
 */
export function backOf(held: Surface | null, [least, most]: Box): { middle: Point; size: [across: number, along: number] } | null {
	if (held !== 'wall' && held !== 'ceiling') return null;
	const size = [0, 1, 2].map((i) => most[i]! - least[i]!) as Point;
	const more = 0.25 + Math.max(...size) * 0.35;
	const middle = [0, 1, 2].map((i) => (least[i]! + most[i]!) / 2) as Point;
	if (held === 'wall') return { middle: [middle[0], middle[1], least[2] - 0.002], size: [size[0] + more, size[1] + more] };
	return { middle: [middle[0], most[1] + 0.002, middle[2]], size: [size[0] + more, size[2] + more] };
}
/** A ceiling, or something as flat: its colour is chosen by the lower side, which would always lie in the shade. */
export const isFlat = ([least, most]: Box): boolean => most[1] - least[1] < 0.1 * Math.max(most[0] - least[0], most[2] - least[2]);
/** Where the figure stands: from the start as far away as the thing, on its left. `half`: of the figure. */
export function besideAt([least, most]: Box, turn: number, half = 0.55, gap = 0.2): [x: number, z: number] {
	const angle = (turn * Math.PI) / 180;
	const to = [-Math.cos(angle), Math.sin(angle)] as const;
	const reach = Math.max(...[least[0], most[0]].flatMap((x) => [least[2], most[2]].map((z) => x * to[0] + z * to[1])));
	return [to[0] * (reach + gap + half), to[1] * (reach + gap + half)];
}
/** Half of what is seen from the one distance, in metres. Three of four pieces of furniture have room in it beside the figure. */
export const SEEN = 1.8;
export const USUAL_MIDDLE = 0.95;
/** The middle of what is seen, and how much of it: always the same, but for what is too large. */
export function sameView([least, most]: Box): { middle: Point; radius: number } {
	const x = (least[0] + most[0]) / 2;
	const z = (least[2] + most[2]) / 2;
	const reach = (y: number) => Math.hypot(most[0] - x, Math.max(most[1] - y, y - least[1]), most[2] - z);
	if (reach(USUAL_MIDDLE) <= SEEN) return { middle: [x, USUAL_MIDDLE, z], radius: SEEN };
	const y = (least[1] + most[1]) / 2;
	return { middle: [x, y, z], radius: Math.max(SEEN, reach(y)) };
}
