import { searchKey } from '../lib/contracts/search-key.ts';
import { startSong } from './start-song.ts';

/**
 * The songs that a page offers: one press on the button of a song plays it in the one player that there is. It
 * stands on the card of its own song, and otherwise at the foot of the list; when the reader goes on it moves along.
 * What is typed narrows a list at once.
 */
const SLOT = '[data-player-slot]';
const LIST = '[data-songs]';
const playerNow = () => document.querySelector<HTMLElement>('[data-song]');
const part = <E extends HTMLElement>(name: string, within: ParentNode) => within.querySelector<E>(`[data-part="${name}"]`)!;

function mark(): void {
	const now = playerNow();
	for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-hear]')) {
		const playing = button.dataset['hear'] === now?.dataset['song'] && now?.dataset['playing'] === 'true';
		const { play, pause } = button.closest<HTMLElement>('[data-pause]')!.dataset;
		button.dataset['playing'] = String(playing);
		button.setAttribute('aria-label', (playing ? pause! : play!).replace('{song}', () => button.dataset['name']!));
	}
	for (const slot of document.querySelectorAll<HTMLElement>(SLOT)) slot.hidden = !now || !slot.contains(now);
}
/** What one sets while it plays: beside the player as the rest behind its mark, and on the card of its own song among the details of that. */
const FINE = '[data-fine]';
const fineOf = (now: HTMLElement | null) => now?.querySelector<HTMLDetailsElement>(FINE) ?? document.querySelector<HTMLDetailsElement>(FINE);
function placeFine(now: HTMLElement, leaving: Element[] | null): void {
	// The script of the player takes hold of all its parts first.
	if (!('playing' in now.dataset)) return;
	const fine = fineOf(now);
	if (!fine) return;
	const own = 'own' in now.dataset ? [...document.querySelectorAll<HTMLElement>('[data-player-fine]')].find((p) => p.dataset['playerFine'] === now.dataset['song'] && !leaving?.some((l) => l.contains(p))) : undefined;
	const to = own ?? part('player', now);
	if (fine.parentElement !== to) {
		const before = fine.parentElement!;
		to.append(fine);
		fine.open = own !== undefined;
		if (before.matches('[data-player-fine]')) before.hidden = true;
	}
	if (own) own.hidden = false;
}
/** The song is silent, and its player gone. */
function closeSong(): void {
	const now = playerNow();
	if (!now) return;
	now.dispatchEvent(new CustomEvent('song-close'));
	const fine = fineOf(now);
	const place = fine?.closest<HTMLElement>('[data-player-fine]');
	fine?.remove();
	if (place) place.hidden = true;
	now.remove();
	mark();
}
/** The slot for the song, where it can be seen. `leaving`: what is taken out of the page now. What stays can still be out of sight then, as the list behind a card on a phone. */
function slotFor(song: string, leaving: Element[] | null = null): HTMLElement | undefined {
	const slots = [...document.querySelectorAll<HTMLElement>(SLOT)].filter((s) => (leaving ? !leaving.some((l) => l.contains(s)) : s.closest('[data-pane]')!.checkVisibility()));
	return slots.find((s) => s.dataset['playerSlot'] === song) ?? slots.find((s) => s.dataset['playerSlot'] === '') ?? slots[0];
}
/** Puts the player where the reader sees it. Without a place for it the song ends, as it does with a page that is left. */
function settle(leaving: Element[] | null = null): void {
	const now = playerNow();
	if (!now) return mark();
	const slot = slotFor(now.dataset['song']!, leaving);
	if (!slot) return closeSong();
	// The large button and the title of the card say these already.
	now.toggleAttribute('data-own', slot.dataset['playerSlot'] === now.dataset['song']);
	if (!slot.contains(now)) {
		const held = now.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
		slot.hidden = false;
		slot.replaceChildren(now);
		held?.focus({ preventScroll: true });
	}
	placeFine(now, leaving);
	mark();
}

function hear(button: HTMLButtonElement): void {
	const before = playerNow();
	if (before?.dataset['song'] === button.dataset['hear']) {
		if ('playing' in before!.dataset) return part('play', before!).click();
		// It is still on its way.
		if (!before!.dataset['gone']) return;
	}
	closeSong();
	const now = part<HTMLTemplateElement>('one', document).content.firstElementChild!.cloneNode(true) as HTMLElement;
	now.dataset['song'] = button.dataset['hear']!;
	const name = part<HTMLAnchorElement>('name', now);
	name.textContent = button.dataset['name']!;
	name.href = button.dataset['page']!;
	if (button.dataset['lang']) name.lang = button.dataset['lang'];
	const slot = slotFor(now.dataset['song']);
	if (!slot) return;
	now.toggleAttribute('data-own', slot.dataset['playerSlot'] === now.dataset['song']);
	slot.hidden = false;
	slot.replaceChildren(now);
	part('status', now).textContent = now.dataset['loading']!;
	startSong(now, () => {
		now.dataset['gone'] = 'yes';
		part('status', now).textContent = now.dataset['failed']!;
	});
}

/** Only the list has its words in its address, not what is open beside it. */
function keep(text: string): void {
	const address = new URL(location.href);
	if (address.searchParams.get('songs') === null) return;
	if (text === '') address.searchParams.delete('q');
	else address.searchParams.set('q', text);
	history.replaceState(history.state, '', address);
}
function narrow(list: HTMLElement, field: HTMLInputElement): void {
	const key = field.value.trim() && searchKey(field.value);
	let found = 0;
	for (const row of list.querySelectorAll<HTMLElement>('[data-keys]')) {
		row.hidden = key !== '' && !(JSON.parse(row.dataset['keys']!) as string[]).some((k) => k.includes(key));
		if (!row.hidden) found++;
	}
	for (const group of list.querySelectorAll<HTMLElement>('[data-part=group]')) group.hidden = !group.querySelector('[data-keys]:not([hidden])');
	part('found', list).textContent = found === 0 ? list.dataset['none']! : list.dataset['found']!.replace('{n}', String(found));
	keep(key === '' ? '' : field.value);
}
const fieldOf = (e: Element) => (e.matches('input[type=search]') ? e.closest<HTMLElement>(LIST) : null);

/** What has come into the page can be used. */
function showSongs(): void {
	for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-hear][hidden]')) button.hidden = false;
	settle();
}
export function listenToSongs(): void {
	const { dataset } = document.documentElement;
	if (!('hearing' in dataset)) {
		dataset['hearing'] = '';
		document.addEventListener('click', (event) => {
			const button = (event.target as Element).closest<HTMLButtonElement>('button[data-hear]');
			if (button) hear(button);
		});
		document.addEventListener('song-state', () => {
			const now = playerNow();
			if (now) placeFine(now, null);
			mark();
		});
		document.addEventListener('input', (event) => {
			const list = fieldOf(event.target as Element);
			if (list) narrow(list, event.target as HTMLInputElement);
		});
		// All of the list is there already. Before the steps from screen to screen hear of it.
		document.addEventListener(
			'submit',
			(event) => {
				const field = (event.target as Element).closest(LIST) && (event.target as Element).querySelector<HTMLInputElement>('input[type=search]');
				if (!field) return;
				event.preventDefault();
				narrow(field.closest<HTMLElement>(LIST)!, field);
			},
			{ capture: true }
		);
		document.addEventListener('screen-out', (event) => {
			const leaving = (event as CustomEvent<Element[]>).detail;
			const now = playerNow();
			if (now && leaving.some((l) => l.contains(now) || l.contains(fineOf(now)))) settle(leaving);
		});
		document.addEventListener('screen-in', showSongs);
		// On the front page the place can be closed with all that lies in it.
		addEventListener('hashchange', () => settle());
		// The card or the list can be out of sight on a narrow window.
		matchMedia('(min-width: 52.01rem)').addEventListener('change', () => settle());
	}
	showSongs();
	// The browser can fill in what stood there before.
	for (const field of document.querySelectorAll<HTMLInputElement>(`${LIST} input[type=search]`)) if (field.value !== field.defaultValue) narrow(field.closest<HTMLElement>(LIST)!, field);
}
