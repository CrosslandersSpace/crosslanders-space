import { startSong } from './start-song.ts';

/** The button of a song. The player, the notes and the sounds come only when somebody asks. */
const SEEN = new WeakSet<Element>();
function connect(place: HTMLElement): void {
	if (SEEN.has(place)) return;
	SEEN.add(place);
	const part = (name: string) => place.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
	const open = part('open') as HTMLButtonElement;
	part('off').hidden = true;
	open.hidden = false;
	open.addEventListener('click', () => {
		open.disabled = true;
		part('status').textContent = place.dataset.loading!;
		startSong(place, () => {
			open.disabled = false;
			part('status').textContent = place.dataset.failed!;
		});
	});
}
const all = () => document.querySelectorAll<HTMLElement>('[data-song]').forEach(connect);
all();
document.addEventListener('screen-in', all);
