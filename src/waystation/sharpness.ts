/** Milliseconds from one picture to the next. */
export const FRAME = 1000 / 30;
/** Points for each point of the page, along each side. Fewer than one is never drawn: that hurts the eyes. */
export const FINEST = 2;
/** So many points at most, all together: with more of them the memory of a graphics card goes. */
const MOST = 8.4e6;
/** So much later than wished: one step down. And so little later that there is room for more. */
const SLOW = 1.45;
const CALM = 1.2;
/** Milliseconds between two pictures: from here on the scene is given up. */
const STILL = 160;
/** Milliseconds of calm before a step up is tried again. Each time that goes wrong it waits twice as long. */
const PATIENCE = 8000;

/** How fine the scene can be for a window of this size, in points of the page. */
export const finest = (width: number, height: number) => Math.min(FINEST, Math.max(1, Math.sqrt(MOST / Math.max(1, width * height))));

/**
 * How many points are drawn, by how long the pictures take: fewer where a device is slow, and more again when that has
 * passed. `canWait`: the last step is half as many pictures, for a scene in which little moves.
 */
export function sharpness(most: number, canWait: boolean) {
	const steps: { ratio: number; pause: number }[] = [];
	for (let ratio = most; ratio > 1.05; ratio *= 0.8) steps.push({ ratio, pause: FRAME });
	steps.push({ ratio: 1, pause: FRAME });
	if (canWait) steps.push({ ratio: 1, pause: 2 * FRAME });
	let at = 0;
	let late = 1;
	let count = 0;
	let calm = 0;
	let patience = PATIENCE;
	const go = (to: number) => {
		at = to;
		[late, count, calm] = [1, 0, 0];
		return 'other' as const;
	};
	return {
		get ratio() {
			return steps[at]!.ratio;
		},
		get pause() {
			return steps[at]!.pause;
		},
		/** `passed`: milliseconds since the last picture. */
		after(passed: number): 'same' | 'other' | 'too slow' {
			const { pause } = steps[at]!;
			late = late * 0.9 + (passed / pause) * 0.1;
			count++;
			if (late < CALM) {
				calm += passed;
				return at > 0 && calm >= patience ? go(at - 1) : 'same';
			}
			calm = 0;
			if (count < 30 || late < SLOW) return 'same';
			if (at < steps.length - 1) {
				patience = Math.min(patience * 2, 120_000);
				return go(at + 1);
			}
			// Other programs can make a good computer slow for a while: the scene goes only where it hardly moves for long.
			if (late * pause < STILL) count = 30;
			return count > 90 ? 'too slow' : 'same';
		}
	};
}
