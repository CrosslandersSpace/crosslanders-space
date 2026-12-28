import { searchKey } from '../lib/contracts/search-key.ts';
import { startSong } from './start-song.ts';

/** The list of songs: one press on a song plays it, in the one player at the foot of the list, and what is typed narrows the list at once. */
const list = document.querySelector<HTMLElement>('[data-songs]')!;
const part = <E extends HTMLElement>(name: string, within: ParentNode = list) => within.querySelector<E>(`[data-part="${name}"]`)!;
const bar = part('bar');
const pattern = part<HTMLTemplateElement>('one');
let now: { button: HTMLButtonElement; place: HTMLElement } | null = null;

const mark = (button: HTMLButtonElement, playing: boolean) => {
	button.dataset.playing = String(playing);
	button.setAttribute('aria-label', (playing ? list.dataset.pause! : list.dataset.play!).replace('{song}', () => button.dataset.name!));
};
/** The song of before is silent, and its player gone. */
const leave = () => {
	if (!now) return;
	now.place.dispatchEvent(new CustomEvent('song-close'));
	mark(now.button, false);
	now = null;
};
bar.addEventListener('song-state', (event) => now?.place === event.target && mark(now.button, now.place.dataset.playing === 'true'));

for (const button of list.querySelectorAll<HTMLButtonElement>('button[data-hear]')) {
	button.hidden = false;
	button.addEventListener('click', () => {
		if (now?.button === button && 'playing' in now.place.dataset) return part('play', now.place).click();
		// It is still on its way.
		if (now?.button === button && !now.place.dataset.gone) return;
		leave();
		const place = pattern.content.firstElementChild!.cloneNode(true) as HTMLElement;
		now = { button, place };
		place.dataset.song = button.dataset.hear;
		const name = part<HTMLAnchorElement>('name', place);
		name.textContent = button.dataset.name!;
		name.href = button.dataset.page!;
		if (button.dataset.lang) name.lang = button.dataset.lang;
		bar.replaceChildren(place);
		bar.hidden = false;
		part('status', place).textContent = place.dataset.loading!;
		startSong(place, () => {
			place.dataset.gone = 'yes';
			part('status', place).textContent = place.dataset.failed!;
		});
	});
}
part('off').hidden = true;

const field = list.querySelector<HTMLInputElement>('input[type=search]')!;
const rows = [...list.querySelectorAll<HTMLElement>('[data-keys]')].map((row) => ({ row, keys: JSON.parse(row.dataset.keys!) as string[] }));
const narrow = () => {
	const key = field.value.trim() && searchKey(field.value);
	let found = 0;
	for (const { row, keys } of rows) {
		row.hidden = key !== '' && !keys.some((k) => k.includes(key));
		if (!row.hidden) found++;
	}
	for (const group of list.querySelectorAll<HTMLElement>('[data-part=group]')) group.hidden = !group.querySelector('[data-keys]:not([hidden])');
	part('found').textContent = found === 0 ? list.dataset.none! : list.dataset.found!.replace('{n}', String(found));
	const address = new URL(location.href);
	if (key === '') address.searchParams.delete('q');
	else address.searchParams.set('q', field.value);
	history.replaceState(history.state, '', address);
};
field.addEventListener('input', narrow);
part<HTMLFormElement>('find').addEventListener('submit', (event) => {
	event.preventDefault();
	narrow();
});
// The browser can fill in what stood there before.
if (field.value !== field.defaultValue) narrow();
