import { describe, expect, it } from 'vitest';
import { finest, FRAME, sharpness } from '../../src/waystation/sharpness.ts';

/** So many seconds on a device where a picture with one point for each point of the page takes `passed`; more points take longer only where they are what is slow. */
const run = (sharp: ReturnType<typeof sharpness>, passed: number, seconds: number, byPoints = false) => {
	const said = new Set<string>();
	for (let t = 0; t < seconds * 1000; ) {
		const took = Math.max(sharp.pause, byPoints ? passed * sharp.ratio ** 2 : passed);
		said.add(sharp.after(took));
		t += took;
	}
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

	it.each([1.58, 2])('goes down from %f where points are what is slow, and never below one', (most) => {
		const sharp = sharpness(most, true);
		expect(run(sharp, 45, 60, true).has('other')).toBe(true);
		expect([sharp.ratio, sharp.pause]).toEqual([1, FRAME]);
		// And where that is not enough, fewer pictures.
		run(sharp, 60, 60, true);
		expect([sharp.ratio, sharp.pause]).toEqual([1, 2 * FRAME]);
		const flying = sharpness(most, false);
		run(flying, 60, 60, true);
		expect([flying.ratio, flying.pause]).toEqual([1, FRAME]);
	});

	it('stays fine where fewer points do not help, such as beside a busy processor, and draws fewer pictures', () => {
		const sharp = sharpness(2, true);
		let [coarse, seldom] = [0, 0];
		for (let t = 0; t < 600_000; t += 80) {
			sharp.after(80);
			if (sharp.ratio < 2) coarse += 80;
			if (sharp.pause > FRAME) seldom += 80;
		}
		expect(coarse / 600_000).toBeLessThan(0.06);
		expect(seldom / 600_000).toBeGreaterThan(0.6);
	});

	it('comes back when the slow time is over', () => {
		const sharp = sharpness(2, true);
		run(sharp, 60, 20, true);
		expect(sharp.ratio).toBe(1);
		run(sharp, FRAME, 900);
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
