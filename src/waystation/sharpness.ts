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
/** Fewer points have helped when a picture takes less than this part of the time it took before. */
const HELPED = 0.85;
/** Milliseconds without another try at fewer points after they did not help: something else is slow then, mostly a busy processor. */
const HOLD = 60_000;

/** How fine the scene can be for a window of this size, in points of the page. */
export const finest = (width: number, height: number) => Math.min(FINEST, Math.max(1, Math.sqrt(MOST / Math.max(1, width * height))));

/**
 * How many points are drawn, by how long the pictures take: fewer where that makes them quicker, and more again when the
 * slow time has passed. `canWait`: where fewer points do not help there are half as many pictures, for a scene in which
 * little moves.
 */
export function sharpness(most: number, canWait: boolean) {
	let ratio = most;
	let isWaiting = false;
	/** Of the wished time: how long pictures take, as a mean. */
	let late = 1;
	let count = 0;
	let calm = 0;
	let patience = PATIENCE;
	/** `late` before the last step down, until it is known whether that helped. */
	let before = 0;
	let held = 0;
	const pause = () => (isWaiting ? 2 * FRAME : FRAME);
	const again = () => void ([late, count, calm] = [1, 0, 0]);
	return {
		get ratio() {
			return ratio;
		},
		/** Milliseconds from one picture to the next. */
		get pause() {
			return pause();
		},
		/** `passed`: milliseconds since the last picture. */
		after(passed: number): 'same' | 'other' | 'too slow' {
			late = late * 0.9 + (passed / pause()) * 0.1;
			count++;
			held = Math.max(0, held - passed);
			if (late < CALM) {
				if (count >= 30) before = 0;
				calm += passed;
				if (calm < patience || (ratio === most && !isWaiting)) return 'same';
				again();
				if (isWaiting) {
					isWaiting = false;
					return 'same';
				}
				ratio = Math.min(most, ratio * 1.25);
				return 'other';
			}
			calm = 0;
			if (count < 30 || late < SLOW) return 'same';
			if (before && late > before * HELPED) {
				[ratio, before, held] = [most, 0, HOLD];
				again();
				return 'other';
			}
			before = 0;
			if (ratio > 1 && !held) {
				before = late;
				// Never a last step so small that it could not be seen to help.
				ratio = ratio * 0.8 < 1.15 ? 1 : ratio * 0.8;
				patience = Math.min(patience * 2, 120_000);
				again();
				return 'other';
			}
			if (canWait && !isWaiting) {
				isWaiting = true;
				patience = Math.min(patience * 2, 120_000);
				again();
				return 'same';
			}
			// Other programs can make a good computer slow for a while: the scene goes only where it hardly moves for long.
			if (late * pause() < STILL) count = 30;
			return count > 90 ? 'too slow' : 'same';
		}
	};
}
