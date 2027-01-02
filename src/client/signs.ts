import type { Sign } from '../lib/book/signs.ts';
import { element } from './page.ts';

export function signOf(sign: Sign): HTMLElement {
	const shown = element('span', { className: 'sign', ariaHidden: 'true' });
	shown.dataset.sign = sign;
	return shown;
}
/** A sign that stands for these words: they are there for who does not see it, and with the mouse. */
export const saying = (sign: Sign, words: string): HTMLElement => element('span', { className: 'says', title: words }, signOf(sign), element('span', { className: 'raw', textContent: words }));
/** A button with nothing but a sign. */
export function signed<E extends HTMLElement>(button: E, sign: Sign, words: string): E {
	button.replaceChildren(signOf(sign));
	button.ariaLabel = button.title = words;
	return button;
}
/** Those of the release instead of our own drawings. */
export function useSigns(root: HTMLElement, paths: Partial<Record<Sign, string>>): void {
	for (const [sign, path] of Object.entries(paths)) root.style.setProperty(`--sign-${sign}`, `url("${path}")`);
}
