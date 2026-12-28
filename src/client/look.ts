import { openViewer } from './viewer.ts';

/** The button of the 3D view of a thing. */
for (const place of document.querySelectorAll<HTMLElement>('[data-model]')) {
	const part = (name: string) => place.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
	const open = part('open') as HTMLButtonElement;
	part('off').hidden = true;
	open.hidden = false;
	open.addEventListener('click', () => {
		open.disabled = true;
		part('status').textContent = place.dataset.loading!;
		openViewer(place);
	});
}
