import { describe, expect, it } from 'vitest';
import type { Point } from '../../src/lib/contracts/assets.ts';
import { awayFrom, FILLED, middleAt, nearIn } from '../../src/lib/models/closer.ts';

const MIDDLE: Point = [1, 2, 3];
/** The corners of a box, from half its size. */
const box = (w: number, h: number, d: number) => [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z): Point => [1 + x * w, 2 + y * h, 3 + z * d])));

describe('the first view of a dye on its sample', () => {
	it('is so near that the larger side fills the picture', () => {
		const front = { turn: 0, lift: 0 };
		// A flat thing from the front: half its height over half of what is seen.
		expect(awayFrom(box(0.1, 1, 0), MIDDLE, front, 0.25, 0.5)).toBeCloseTo(1 / 0.25 / FILLED);
		expect(awayFrom(box(4, 1, 0), MIDDLE, front, 0.25, 0.5)).toBeCloseTo(4 / 0.5 / FILLED);
		// Its front is nearer than its middle.
		expect(awayFrom(box(0.1, 1, 0.5), MIDDLE, front, 0.25, 0.5)).toBeCloseTo(0.5 + 1 / 0.25 / FILLED);
		// From the side its depth is its width.
		expect(awayFrom(box(4, 1, 0.1), MIDDLE, { turn: 90, lift: 0 }, 0.25, 0.25)).toBeCloseTo(4 + 1 / 0.25 / FILLED);
	});

	it('goes over to the whole thing as the reader goes away', () => {
		const at = (near: number, start = 3) => middleAt(near, start, [0, 1.5, 0], [0, 0.5, 0])[1];
		expect([at(6), at(3), at(2), at(1), at(0.5)]).toEqual([1.5, 1.5, 1, 0.5, 0.5]);
		// A thing alone is its own whole.
		expect([at(0.94, 1), at(3, 1)]).toEqual([0.5, 0.5]);
	});
});

it('in another pose the first step still shows the piece, and 1 still shows all', () => {
	expect([nearIn(4, 4, 2), nearIn(1, 4, 2), nearIn(0.5, 4, 2), nearIn(4, 4, 4), nearIn(2, 1, 1)]).toEqual([2, 1, 0.5, 4, 2]);
	// Nowhere farther by coming closer, also where the piece is all that there is.
	expect(nearIn(3, 4, 0.9)).toBe(1);
});
