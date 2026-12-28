import type { ModelViews } from '../lib/models/views.ts';

/** Puts the other ways to see a thing into the place of its 3D view, where the page came without knowing the thing. */
export function fillViews(place: HTMLElement, { same, cells, lamp, size, sizeNote }: ModelViews): void {
	const part = <E extends HTMLElement>(name: string) => place.querySelector<E>(`[data-part="${name}"]`)!;
	for (const button of place.querySelectorAll<HTMLElement>('[data-size]')) {
		button.hidden = same === null;
		if (button.dataset.size === 'same') button.textContent = same;
	}
	part('cells').hidden = !cells;
	part('dark').hidden = !lamp;
	part('dark').dataset.lamp = lamp ?? '';
	for (const [name, text] of [['size', size], ['size-note', sizeNote]] as const) {
		part(name).textContent = text;
		part(name).hidden = text === '';
	}
}
