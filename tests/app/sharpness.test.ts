import { describe, expect, it } from 'vitest';
import { sharpness } from '../../src/waystation/sharpness.ts';

const QUICK = 1000 / 30;
/** So many seconds on a device where a picture with one point for each point of the page takes `passed`; more points take longer only where they are what is slow. */
const run = (sharp: ReturnType<typeof sharpness>, passed: number, seconds: number, byPoints = false) => {
	const said = new Set<string>();
	for (let t = 0; t < seconds * 1000; ) {
		const took = byPoints ? Math.max(QUICK, passed * sharp.ratio ** 2) : passed;
		said.add(sharp.after(took));
		t += took;
	}
	return said;
};

describe('How fine the scene is drawn', () => {
	it('stays as fine as it can be where the device is quick', () => {
		const sharp = sharpness(1.5);
		expect(run(sharp, QUICK, 60)).toEqual(new Set(['same']));
		expect(sharp.ratio).toBe(1.5);
	});

	it.each([1.5, 1.75, 2])('goes down from %f on a slow device, and never below one point for each point of the page', (most) => {
		const sharp = sharpness(most);
		expect(run(sharp, 60, 60, true).has('other')).toBe(true);
		expect(sharp.ratio).toBe(1);
	});

	it('stays fine where fewer points do not help, such as beside a busy processor', () => {
		const sharp = sharpness(1.5);
		let coarse = 0;
		for (let t = 0; t < 600_000; t += 80) {
			sharp.after(80);
			if (sharp.ratio < 1.5) coarse += 80;
		}
		expect(coarse / 600_000).toBeLessThan(0.06);
	});

	it('comes back when the slow time is over', () => {
		const sharp = sharpness(1.5);
		run(sharp, 60, 20, true);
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
