/** The mark of the test site has as many lines as its language and the window ask for. The style sheet only guesses its height. */
export function roomForMark(): void {
	const mark = document.querySelector<HTMLElement>('.test-mark');
	if (mark) new ResizeObserver(() => document.documentElement.style.setProperty('--above', `${mark.offsetHeight}px`)).observe(mark);
}
