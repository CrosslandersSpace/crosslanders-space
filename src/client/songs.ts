import { songList } from './song-list.ts';

/** The page of all songs. What is typed stays in its address. */
const list = document.querySelector<HTMLElement>('[data-songs]')!;
songList(list, (text) => {
	const address = new URL(location.href);
	if (text === '') address.searchParams.delete('q');
	else address.searchParams.set('q', text);
	history.replaceState(history.state, '', address);
});
list.querySelector<HTMLElement>('[data-part="off"]')!.hidden = true;
