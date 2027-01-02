import { describe, expect, it } from 'vitest';
import type { Point } from '../../src/lib/contracts/assets.ts';
import { awayAround, awayAt, awayBetween, awayFrom, FILLED, frameOf, middleAt, nearIn, partOf, shifted, shiftedAt } from '../../src/lib/models/closer.ts';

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
	// What needs all the room from the start needs a little more or less of it in another pose.
	expect(nearIn(0.9, 0.9, 0.8)).toBeCloseTo(0.8);
});

describe('what is worn', () => {
	it('has one size for everything on the same part of the body, and only what is larger is seen from farther away', () => {
		const far = (points: Point[], covers: string[]) => {
			const frame = frameOf(partOf(covers)!);
			return Math.max(...awayAt([...frame.points, ...points], frame.middle, 4, 0.27, 0.27));
		};
		const worn = (high: number): Point[] => [[-0.2, 1, 0], [0.2, high, 0.1]];
		expect(far(worn(1.3), ['torso'])).toBe(far(worn(1.6), ['torso']));
		expect(far(worn(2.5), ['torso'])).toBeGreaterThan(far(worn(1.6), ['torso']));
		// A dress is seen with the legs.
		expect(partOf(['torso', 'legs'])).toEqual({ low: partOf(['legs'])!.low, high: partOf(['torso'])!.high, round: partOf(['torso'])!.round });
		expect(partOf(['wing'])).toBeNull();
	});

	it('is never cut off while somebody goes around it', () => {
		const points: Point[] = [[0.1, 0, 2], [-0.1, 0, -2], [0.1, 1, 0]];
		const sides = awayAt(points, [0, 0.5, 0], 0, 0.25, 0.25);
		// From the side it is wider.
		expect(awayBetween(sides, 90)).toBeGreaterThan(awayBetween(sides, 0) * 1.5);
		expect(awayBetween(sides, 0)).toBe(sides[0]);
		expect(awayBetween(sides, 360 + 7.5)).toBeCloseTo((sides[0]! + sides[1]!) / 2);
		expect(awayBetween(sides, -7.5)).toBeCloseTo((sides[0]! + sides[23]!) / 2);
	});

	it('as a whole figure fills the height, where the picture is not too narrow for turning', () => {
		expect(awayAround([0.6, 2, 0.4], 0.25, 0.6)).toBe(awayAround([0.6, 2, 0.4], 0.25, 2));
		expect(awayAround([0.6, 2, 0.4], 0.25, 0.1)).toBeGreaterThan(awayAround([0.6, 2, 0.4], 0.25, 0.6));
	});
});

describe('a picture that is moved', () => {
	it('keeps what is under the pointer there while it comes closer', () => {
		// A point at 0.5 that is seen twice as large about itself: the middle goes away from it.
		expect(shiftedAt({ x: 0, y: 0 }, { x: 0.5, y: -0.25 }, 2)).toEqual({ x: -0.5, y: 0.25 });
		expect(shiftedAt({ x: 0.2, y: 0 }, { x: 0.2, y: 0 }, 3)).toEqual({ x: 0.2, y: 0 });
	});
	it('cannot be lost', () => {
		expect(shifted({ x: 9, y: -9 }, 1)).toEqual({ x: 0.25, y: -0.25 });
		expect(shifted({ x: 9, y: 0.1 }, 3)).toEqual({ x: 2.25, y: 0.1 });
		expect(Math.abs(shifted({ x: 9, y: 0 }, 0.5).x)).toBe(0);
	});
});
