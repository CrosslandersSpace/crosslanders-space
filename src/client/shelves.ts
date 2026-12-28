import type { ShelfWord, Shelves } from '../lib/contracts/shelves.ts';
import { asked, itemBag } from './item-bag.ts';
import { articleRows, stepCard } from './path-shelf.ts';
import { songList } from './song-list.ts';
import { roomForMark } from './test-mark.ts';

/**
 * The places of the island where one can hear a song, read an answer, look at an item or see the next quest at once. What stands on a shelf is asked for
 * when its place is opened, never before. Without this the links to the full pages are there.
 */
const part = <E extends HTMLElement>(name: string, within: ParentNode) => within.querySelector<E>(`[data-part="${name}"]`)!;
const copy = (template: string, within: ParentNode) => part<HTMLTemplateElement>(template, within).content.firstElementChild!.cloneNode(true) as HTMLElement;
const words = (all: ShelfWord[]) =>
	all.map(({ text, lang, picture }) => {
		const word = document.createElement('span');
		word.textContent = text;
		if (picture) {
			const image = document.createElement('img');
			image.className = 'mini';
			image.alt = '';
			image.src = picture;
			word.prepend(image);
		}
		if (lang) word.lang = lang;
		return word;
	});

type Fill = { [P in keyof Shelves]: (shelf: HTMLElement, all: Shelves[P]) => { leave?: () => void } };
const fill: Fill = {
	songs: (shelf, songs) => {
		part('rows', shelf).replaceChildren(
			...songs.map(({ id, name, page, keys, get }) => {
				const row = copy('row', shelf);
				row.dataset.keys = JSON.stringify(keys);
				const button = row.querySelector('button')!;
				Object.assign(button.dataset, { hear: shelf.dataset.hearAt!.replace('{id}', id), page, name: name.text, ...(name.lang && { lang: name.lang }) });
				button.setAttribute('aria-label', shelf.dataset.play!.replace('{song}', () => name.text));
				part<HTMLAnchorElement>('title', row).href = page;
				part('title', row).replaceChildren(...words([name]));
				part('get', row).replaceChildren(...words(get));
				return row;
			})
		);
		part('found', shelf).textContent = shelf.dataset.found!.replace('{n}', String(songs.length));
		return songList(shelf);
	},
	questions: (shelf, questions) => {
		const answer = part('answer', shelf);
		const greeting = shelf.parentElement!.querySelector<HTMLElement>('.hi');
		const buttons = questions.map(({ page, question, answer: said }) => {
			const item = copy('row', shelf);
			const button = item.querySelector('button')!;
			button.replaceChildren(...words([question]));
			button.addEventListener('click', () => {
				for (const other of buttons) other.querySelector('button')!.setAttribute('aria-pressed', String(other === item));
				part('asked', answer).replaceChildren(...words([question]));
				part('said', answer).replaceChildren(...words(said));
				part<HTMLAnchorElement>('page', answer).href = page;
				answer.hidden = false;
				if (greeting) greeting.hidden = true;
				part('filled', shelf).scrollTop = 0;
			});
			return item;
		});
		part('rows', shelf).replaceChildren(...buttons);
		return {
			leave: () => {
				for (const item of buttons) item.querySelector('button')!.setAttribute('aria-pressed', 'false');
				answer.hidden = true;
				if (greeting) greeting.hidden = false;
			}
		};
	},
	items: (shelf, leaf) => itemBag(shelf, leaf, words),
	start: (shelf, steps) => stepCard(shelf, steps, words),
	world: (shelf, articles) => articleRows(shelf, articles, words)
};

/** The room below the header, and below the button that leads back where that is in the way. The header has more rows in some languages. */
function makeRoom(shelf: HTMLElement): void {
	const speech = shelf.parentElement!;
	const back = speech.parentElement!.querySelector('.back')!.getBoundingClientRect();
	const { bottom, right } = speech.getBoundingClientRect();
	const header = document.querySelector('.shell > header')!.getBoundingClientRect().bottom;
	speech.style.maxHeight = `${bottom - Math.max(header, back.left < right ? back.bottom : 0) - 8}px`;
}

function connect<P extends keyof Shelves>(place: P): void {
	const shelf = document.querySelector<HTMLElement>(`[data-shelf="${place}"]`);
	if (!shelf) return;
	let state: 'empty' | 'asked' | { leave?: () => void } = 'empty';
	const look = async () => {
		const open = location.hash.slice(1).split('-')[0] === place;
		if (!open) {
			if (typeof state === 'object') state.leave?.();
			return;
		}
		makeRoom(shelf);
		if (state !== 'empty') return;
		state = 'asked';
		shelf.hidden = false;
		const status = part('state', shelf);
		status.textContent = shelf.dataset.loading!;
		try {
			const answer = await fetch(shelf.dataset.from! + (place === 'items' ? asked() : ''));
			if (!answer.ok) throw new Error();
			const all = (await answer.json()) as Shelves[P];
			state = fill[place](shelf, all);
			status.textContent = '';
			// There is nothing to choose from: the link to the page is enough.
			if (Array.isArray(all) && all.length === 0) shelf.hidden = true;
			else part('filled', shelf).hidden = false;
		} catch {
			status.textContent = shelf.dataset.failed!;
			// Opening the place again tries again.
			state = 'empty';
		}
	};
	addEventListener('hashchange', () => void look());
	const again = () => shelf.parentElement!.checkVisibility() && makeRoom(shelf);
	addEventListener('resize', again);
	// The letters come later than the page, and then a line above can become two.
	const watch = new ResizeObserver(again);
	for (const e of [document.body, document.querySelector('.shell > header')!]) watch.observe(e, { box: 'border-box' });
	void look();
}
roomForMark();
connect('songs');
connect('questions');
connect('items');
connect('start');
connect('world');
