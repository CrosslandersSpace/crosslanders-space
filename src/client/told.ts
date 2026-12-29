/** Puts words into a line of state. `waits`: a quiet movement stands there for them, and only screen readers have the words. */
export function tell(line: HTMLElement, words: string | undefined, waits = false, isSeen = !waits): void {
	const text = document.createElement('span');
	text.className = isSeen ? '' : 'raw';
	text.textContent = words ?? '';
	line.replaceChildren(...(words ? [text] : []));
	line.classList.toggle('waits', waits);
}
