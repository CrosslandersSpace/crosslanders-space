/*
 * A button that is replaced while it is held down gets no click. What is drawn anew because something was kept, or came
 * from elsewhere, waits until the reader has let go.
 */
let isDown = false;
const waiting = new Set<() => void>();
let ending: ReturnType<typeof setTimeout> | undefined;
const letGo = () => {
	clearTimeout(ending);
	// The click comes after the release and before this.
	ending = setTimeout(() => {
		isDown = false;
		const all = [...waiting];
		waiting.clear();
		for (const draw of all) draw();
	});
};
addEventListener(
	'pointerdown',
	() => {
		// On a slow device the end of the press before this one may still be to come. It would draw under the finger.
		clearTimeout(ending);
		isDown = true;
	},
	true
);
for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, letGo, true);
addEventListener('blur', letGo);

/** The same, but not while the pointer is down. Asked for several times, it is done once. */
export const whenLetGo = (draw: () => void) => (): void => (isDown ? void waiting.add(draw) : draw());
