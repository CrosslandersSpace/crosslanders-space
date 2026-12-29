/** Milliseconds from one picture to the next. */
export const FRAME = 1000 / 30;
/** Milliseconds between two pictures: from here on with fewer points, from here on slower, and from here on none of it at all. */
const SLOW = 48;
const STILL = 160;
/** Points for each point of the page, along each side. The lines are drawn last, so only more points make them smooth. Fewer than one is never drawn: that hurts the eyes. */
export const FINEST = 2;
export const FINE = 1.5;
const LEAST = 1;
/** Milliseconds of calm before more points are tried again. Each time that goes wrong it waits longer. */
const CALM = 8000;

/** How many points are drawn, by how long the pictures take. It goes down where a device is slow, and up again when that has passed. */
export function sharpness(most: number) {
	let ratio = most;
	let waited = FRAME;
	let count = 0;
	let calm = 0;
	let patience = CALM;
	return {
		get ratio() {
			return ratio;
		},
		/** `passed`: milliseconds since the last picture. */
		after(passed: number): 'same' | 'other' | 'too slow' {
			waited = waited * 0.9 + passed * 0.1;
			count++;
			if (waited < FRAME * 1.2) {
				calm += passed;
				if (ratio === most || calm < patience) return 'same';
				ratio = Math.min(most, ratio * 1.25);
				[calm, count] = [0, 0];
				return 'other';
			}
			calm = 0;
			if (count < 30 || waited < SLOW) return 'same';
			if (ratio > LEAST) {
				ratio = Math.max(LEAST, ratio * 0.8);
				patience = Math.min(patience * 2, 120_000);
				[waited, count] = [FRAME, 0];
				return 'other';
			}
			// Other programs can make a good computer slow for a while: the scene goes only where it hardly moves for long.
			if (waited < STILL) count = 0;
			return count > 90 ? 'too slow' : 'same';
		}
	};
}
