import { describe, expect, it } from 'vitest';
import { sharpness } from '../../src/waystation/sharpness.ts';

const QUICK = 1000 / 30;
/** Pictures that take this long, for so many seconds. */
const run = (sharp: ReturnType<typeof sharpness>, passed: number, seconds: number) => {
	const said = new Set<string>();
	for (let t = 0; t < seconds * 1000; t += passed) said.add(sharp.after(passed));
	return said;
};

describe('How fine the scene is drawn', () => {
	it('stays as fine as it can be where the device is quick', () => {
		const sharp = sharpness(1.5);
		expect(run(sharp, QUICK, 60)).toEqual(new Set(['same']));
		expect(sharp.ratio).toBe(1.5);
	});

	it('goes down on a slow device, and never below one point for each point of the page', () => {
		const sharp = sharpness(2);
		expect(run(sharp, 100, 60).has('other')).toBe(true);
		expect(sharp.ratio).toBe(1);
	});

	it('comes back when the slow time is over', () => {
		const sharp = sharpness(1.5);
		run(sharp, 100, 20);
		expect(sharp.ratio).toBe(1);
		run(sharp, QUICK, 120);
		expect(sharp.ratio).toBe(1.5);
	});

	it('tries more seldom each time it goes wrong', () => {
		const sharp = sharpness(1.5);
		let changes = 0;
		// Only the least is quick enough here.
		for (let t = 0; t < 600_000; ) {
			const passed = sharp.ratio > 1 ? 70 : QUICK;
			if (sharp.after(passed) === 'other') changes++;
			t += passed;
		}
		expect(changes).toBeLessThan(22);
	});

	it('gives the scene up only where it hardly moves', () => {
		expect(run(sharpness(1.5), 120, 60).has('too slow')).toBe(false);
		expect(run(sharpness(1.5), 200, 60).has('too slow')).toBe(true);
	});
});
