import { messagesOf } from '../lib/messages-records.ts';
import { boardMessagesOf } from '../lib/messages-boards.ts';
import { connectBoardBackup } from './board-backup.ts';
import { connectBoardPanel } from './board-panel.ts';
import { openOwnBoards, problemOf as boardProblemOf, type Boards } from './boards.ts';
import { connectBackup } from './backup.ts';
import { connectList } from './list.ts';
import { connectNarrow } from './narrow.ts';
import { connectOpen, connectOpenOfCollection } from './open.ts';
import { connectFashion } from './fashion.ts';
import { connectOutfit } from './outfit.ts';
import { connectOverview } from './overview.ts';
import { openOwn, problemOf } from './page.ts';
import { connectPanel } from './panel.ts';
import { connectStudio, type Studio } from './studio.ts';

/*
 * The only script of the site, and only on pages that have a place for the reader's own records or boards. It reads and
 * writes them on the device. What it asks the site for is the list of all names (see names.ts), what is known about
 * the ways and dyes of all items (see pieces.ts) and the list of all results of a search (see narrow.ts), whatever is noted. Only the models of an outfit
 * are asked for one by one, when the reader wants to see it (see outfit.ts); the page says so.
 */
const placesOf = (kind: 'records' | 'boards') => [...document.querySelectorAll<HTMLElement>(`[data-${kind}]`)];
/** `data-of`: it belongs to a place that it does not stand in. */
const partsOf = (place: HTMLElement) => [place, ...place.querySelectorAll<HTMLElement>('[data-when]'), ...document.querySelectorAll<HTMLElement>(`[data-when][data-of="${place.dataset.records}"]`)].filter((part) => part.dataset.when);
const showParts = (place: HTMLElement) => {
	for (const part of partsOf(place)) part.hidden = part.dataset.when !== 'on';
};
/** They stay hidden, and the page says why. */
const sayWhy = (places: HTMLElement[], words: string) => {
	for (const part of places.flatMap(partsOf)) {
		if (part.dataset.when === 'off') part.textContent = words;
		else if (part.dataset.when === 'on' && part.hidden) part.dataset.when = 'never';
	}
};

/** Opened once, also when more places come with the next screen. */
const once = <T>(open: () => Promise<T>) => {
	let opened: Promise<T> | null = null;
	return () => (opened ??= open());
};
const ownRecords = once(openOwn);
const ownBoards = once(async () => openOwnBoards(await ownRecords().catch(() => null)));

async function connectRecords(places: HTMLElement[]): Promise<void> {
	const own = await ownRecords();
	for (const place of places) {
		// The reader can have gone on, or typed on, meanwhile.
		if (!place.isConnected) continue;
		if (place.dataset.records === 'panel') connectPanel(place, own);
		if (place.dataset.records === 'narrow') connectNarrow(place, own);
		if (place.dataset.records === 'list') connectList(place as HTMLDetailsElement, own);
		if (place.dataset.records === 'backup') connectBackup(place, own);
		if (place.dataset.records === 'open') connectOpen(place as HTMLDetailsElement, own);
		if (place.dataset.records === 'collection') connectOpenOfCollection(place as HTMLDetailsElement, own);
		if (place.dataset.records === 'overview') connectOverview(place, own);
		showParts(place);
	}
}
async function connectBoards(places: HTMLElement[]) {
	const boards = await ownBoards();
	let studio: Studio | null = null;
	for (const place of places) {
		if (place.dataset.boards === 'panel') connectBoardPanel(place, boards);
		if (place.dataset.boards === 'studio') studio = connectStudio(place, boards);
		if (place.dataset.boards === 'backup') connectBoardBackup(place, boards);
		showParts(place);
	}
	return { studio, boards };
}
/** What has not been connected yet. Each kind has its own note: one element can be a place for boards and for outfits. */
const freshOf = () => {
	const seen = new WeakSet<Element>();
	return (places: Iterable<HTMLElement>) =>
		[...places].filter((place) => {
			if (seen.has(place)) return false;
			seen.add(place);
			return true;
		});
};
const fresh = { records: freshOf(), boards: freshOf(), outfits: freshOf(), fashions: freshOf() };
function connect(): void {
	const [records, boards] = [fresh.records(placesOf('records')), fresh.boards(placesOf('boards'))];
	const [outfits, fashions] = [fresh.outfits(document.querySelectorAll<HTMLElement>('[data-outfit]')), fresh.fashions(document.querySelectorAll<HTMLElement>('[data-fashion]'))];
	// Each works without the other: they have a database of their own.
	void (records.length > 0 ? connectRecords(records) : Promise.resolve())
		.catch((error: unknown) => sayWhy(records, messagesOf(document).problem[problemOf(error)]))
		.then(() => (boards.length > 0 ? connectBoards(boards) : null))
		.catch((error: unknown) => {
			sayWhy(boards, boardMessagesOf(document).problem[boardProblemOf(error)]);
			return null;
		})
		// An outfit from an address can be seen without a place for boards.
		.then((own: { studio: Studio | null; boards: Boards } | null) => {
			for (const place of outfits) connectOutfit(place, own?.studio ?? null);
			for (const place of fashions) connectFashion(place, own?.boards ?? null);
		});
}
connect();
document.addEventListener('screen-in', connect);
