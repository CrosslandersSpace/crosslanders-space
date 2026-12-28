import type { ModelViews } from '../lib/models/views.ts';

/** Puts the other ways to see a thing into the place of its 3D view, where the page came without knowing the thing. */
export function fillViews(place: HTMLElement, { same, cells, lamp, size, sizeNote }: ModelViews): void {
	const part = <E extends HTMLElement>(name: string) => place.querySelector<E>(`[data-part="${name}"]`)!;
	part('same').hidden = part('same-note').hidden = !same;
	part('cells').hidden = !cells;
	part('dark').hidden = part('dark-note').hidden = !lamp;
	part('dark').dataset.lamp = lamp ?? '';
	part('size').textContent = size;
	// Only with the cells in the picture.
	part('size').hidden = true;
	part('size-note').textContent = sizeNote;
	part('size-note').hidden = sizeNote === '';
}
