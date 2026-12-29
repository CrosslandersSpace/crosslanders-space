import { describe, expect, it } from 'vitest';
import type { Footprint, Placement, Surface } from '../../src/lib/contracts/systems.ts';
import { backOf, besideAt, type Box, boxOf, hang, isFlat, linesOf, placeOf, sameView, SEEN } from '../../src/lib/models/footprint.ts';

const cells = { width: 4, depth: 2, height: 3 };
const lengthOf = ([a, b]: Box) => a.reduce((sum, n, i) => sum + Math.abs(n - b[i]!), 0);

describe('the box of cells', () => {
	// Half a metre for each cell. How often the models fit this is written beside the code.
	it.each<[Surface, Box]>([
		['ground', [[-1, 0, -0.5], [1, 1.5, 0.5]]],
		['wall', [[-1, -0.75, 0], [1, 0.75, 1]]],
		['ceiling', [[-1, -1.5, -0.5], [1, 0, 0.5]]]
	])('lies around the origin of a thing on the %s', (held, box) => expect(boxOf(held, cells)).toEqual(box));

	it.each([null, 'air', 'corner'] as const)('is not drawn where nobody knows it: %s', (held) => {
		expect(boxOf(held, cells)).toBeNull();
		expect(linesOf(held, cells)).toEqual([]);
	});

	it.each<[Surface, number, number]>([['ground', 1, 0], ['wall', 2, 0], ['ceiling', 1, 0]])('has its grid where the thing is held: %s', (held, across, at) => {
		const lines = linesOf(held, cells);
		const [a, b] = held === 'wall' ? [4, 3] : [4, 2];
		const grid = lines.filter((l) => l.every((p) => p[across] === at));
		expect(grid).toHaveLength(a + 1 + b + 1);
		// Four more edges on the other side and four between.
		expect(lines).toHaveLength(grid.length + 8);
		expect(new Set(lines.map(String)).size).toBe(lines.length);
		// Each line goes along one axis, over the whole box.
		const [least, most] = boxOf(held, cells)!;
		for (const line of lines) expect(most.map((n, i) => n - least[i]!)).toContain(lengthOf(line));
	});

	it('is flat for a rug, and a line for what has only a width', () => {
		expect(linesOf('ground', { width: 2, depth: 1, height: 0 })).toHaveLength(3 + 2);
		expect(linesOf('ground', { width: 2, depth: 0, height: 0 })).toEqual([[[-0.5, 0, 0], [0.5, 0, 0]]]);
		expect(linesOf('wall', { width: 3, depth: 0, height: 2 })).toHaveLength(4 + 3);
	});
});

describe('the cells of an item', () => {
	const placement = (...surfaces: (Surface | null)[]) => ({ state: 'candidate' as const, reasons: [], value: surfaces.map((surface): Placement => ({ tags: [], surface, surfaceState: 'read_in_client', surfaceByTag: [], settings: 1 })) });
	const footprint = (...widths: number[]) => ({ state: 'candidate' as const, reasons: [], value: { axisBasis: 'read_in_client', sizes: widths.map((width) => ({ width, depth: 1, height: 1, settings: 1 })) } satisfies Footprint });
	it('are drawn if there is one size and one side', () => {
		expect(placeOf({ placement: placement('wall', 'wall'), footprint: footprint(2) })).toEqual({ held: 'wall', cells: { width: 2, depth: 1, height: 1 } });
	});
	it.each([
		['two sizes', { placement: placement('wall'), footprint: footprint(2, 3) }, 'wall'],
		['two sides', { placement: placement('wall', 'ground'), footprint: footprint(2) }, null],
		['no side', { placement: placement(null), footprint: footprint(2) }, null],
		['in the air', { placement: placement('air'), footprint: footprint(2) }, 'air'],
		['no cells', { placement: placement('ground') }, 'ground'],
		['nothing', {}, null]
	])('are not drawn: %s', (_, systems, held) => expect(placeOf(systems)).toEqual({ held, cells: null }));
});

describe('the view that compares sizes', () => {
	const beside = (box: Box): Box => {
		const [x, z] = besideAt(box, 30);
		return [[Math.min(box[0][0], x - 0.4), 0, Math.min(box[0][2], z - 0.4)], [Math.max(box[1][0], x + 0.4), Math.max(box[1][1], 1.9), Math.max(box[1][2], z + 0.4)]];
	};
	it('is from the same distance for a cup and a cupboard', () => {
		for (const box of [[[-0.05, 0, -0.05], [0.05, 0.1, 0.05]], [[-0.5, 0, -0.3], [0.5, 2, 0.3]]] as Box[]) {
			const { middle, radius } = sameView(beside(box));
			expect([middle[1], radius]).toEqual([0.95, SEEN]);
		}
	});
	it('goes back for what is too large, so that all of it is seen', () => {
		const [least, most] = beside([[-2, 0, -2], [2, 7, 2]]);
		const { middle, radius } = sameView([least, most]);
		expect(radius).toBeGreaterThan(SEEN);
		expect(radius).toBeCloseTo(Math.hypot(...most.map((n, i) => n - middle[i]!)), 6);
	});
	it('has the figure clear of the thing, from the start as far away as its origin', () => {
		const [x, z] = besideAt([[-1, 0, -0.5], [1, 1, 0.5]], 30);
		// Towards the camera and away from it: nothing.
		expect(x * Math.sin(Math.PI / 6) + z * Math.cos(Math.PI / 6)).toBeCloseTo(0, 9);
		// To the left, past the corner of the thing that reaches farthest.
		expect(-x * Math.cos(Math.PI / 6) + z * Math.sin(Math.PI / 6)).toBeCloseTo(Math.cos(Math.PI / 6) + 0.25 + 0.75, 9);
	});
	it('has a piece of wall behind and of ceiling above what hangs, and nothing for the rest', () => {
		const box: Box = [[-0.5, -1, 0.1], [0.5, 1, 0.3]];
		const wall = backOf('wall', box)!, ceiling = backOf('ceiling', box)!;
		// They touch the thing where it is held and reach past it on all sides.
		expect(wall.middle).toEqual([0, 0, 0.1 - 0.002]);
		expect(ceiling.middle).toEqual([0, 1 + 0.002, 0.2]);
		for (const [{ size }, wide, long] of [[wall, 1, 2], [ceiling, 1, 0.2]] as const) expect(size[0] > wide && size[1] > long).toBe(true);
		expect([backOf('ground', box), backOf(null, box)]).toEqual([null, null]);
	});
	it('knows a ceiling from a thing that hangs', () => {
		expect([isFlat([[-4, 0, -4], [4, 0.49, 4]]), isFlat([[-0.3, -0.23, -0.3], [0.3, 0, 0.3]]), isFlat([[-1, 0, -0.1], [1, 0.08, 0.1]])]).toEqual([true, false, true]);
	});
	it('hangs things so that they do not touch the ground', () => {
		expect([hang('ground', -0.2), hang(null, 0), hang('wall', -0.5), hang('wall', -2), hang('ceiling', -1), hang('ceiling', -4.7)]).toEqual([0, 0, 1.4, 2, 2.6, 4.7]);
	});
});
