import { describe, expect, it } from 'vitest';
import { finest, FRAME, sharpness } from '../../src/waystation/sharpness.ts';

/** Pictures that take this long, for so many seconds. */
const run = (sharp: ReturnType<typeof sharpness>, passed: number, seconds: number) => {
	const said = new Set<string>();
	for (let t = 0; t < seconds * 1000; t += passed) said.add(sharp.after(passed));
	return said;
};

describe('How fine the scene is drawn', () => {
	it('has two points for each point of the page in a usual window, and never fewer than one', () => {
		expect([finest(1366, 650), finest(1920, 1000), finest(390, 760)]).toEqual([2, 2, 2]);
		expect(finest(2560, 1300)).toBeGreaterThan(1.5);
		expect(finest(7680, 4320)).toBe(1);
	});

	it('stays as fine as it can be where the device is quick', () => {
		const sharp = sharpness(2, true);
		expect(run(sharp, FRAME, 60)).toEqual(new Set(['same']));
		expect(sharp.ratio).toBe(2);
	});

	it('goes down on a slow device, first in points and then in pictures', () => {
		const sharp = sharpness(2, true);
		run(sharp, 100, 5);
		expect([sharp.ratio < 2, sharp.pause]).toEqual([true, FRAME]);
		run(sharp, 100, 55);
		expect([sharp.ratio, sharp.pause]).toEqual([1, 2 * FRAME]);
		const flying = sharpness(2, false);
		run(flying, 100, 60);
		expect([flying.ratio, flying.pause]).toEqual([1, FRAME]);
	});

	it('comes back when the slow time is over', () => {
		const sharp = sharpness(2, true);
		run(sharp, 100, 20);
		expect(sharp.ratio).toBe(1);
		for (let t = 0; t < 900_000; t += sharp.pause) sharp.after(sharp.pause);
		expect([sharp.ratio, sharp.pause]).toEqual([2, FRAME]);
	});

	it('tries more seldom each time it goes wrong', () => {
		const sharp = sharpness(2, true);
		let changes = 0;
		// Only the least is quick enough here.
		for (let t = 0; t < 600_000; ) {
			const passed = sharp.ratio > 1 ? 70 : sharp.pause;
			if (sharp.after(passed) === 'other') changes++;
			t += passed;
		}
		expect(changes).toBeLessThan(22);
	});

	it('gives the scene up only where it hardly moves', () => {
		expect(run(sharpness(2, true), 120, 60).has('too slow')).toBe(false);
		expect(run(sharpness(2, true), 200, 60).has('too slow')).toBe(true);
	});
});
