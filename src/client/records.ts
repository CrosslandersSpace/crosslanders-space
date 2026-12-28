import { messagesOf } from '../lib/messages-records.ts';
import { boardMessagesOf } from '../lib/messages-boards.ts';
import { connectBoardBackup } from './board-backup.ts';
import { connectBoardPanel } from './board-panel.ts';
import { openOwnBoards, problemOf as boardProblemOf } from './boards.ts';
import { connectBackup } from './backup.ts';
import { connectList } from './list.ts';
import { connectNarrow } from './narrow.ts';
import { connectOpen, connectOpenOfCollection } from './open.ts';
import { connectOverview } from './overview.ts';
import { openOwn, problemOf, type Own } from './page.ts';
import { connectPanel } from './panel.ts';
import { connectStudio } from './studio.ts';

/*
 * The only script of the site, and only on pages that have a place for the reader's own records or boards. It reads and
 * writes them on the device. What it asks the site for is the list of all names (see names.ts), what is known about
 * the ways and dyes of all items (see pieces.ts) and the list of all results of a search (see narrow.ts), whatever is noted.
 */
const placesOf = (kind: 'records' | 'boards') => [...document.querySelectorAll<HTMLElement>(`[data-${kind}]`)];
const partsOf = (place: HTMLElement) => [place, ...place.querySelectorAll<HTMLElement>('[data-when]')].filter((part) => part.dataset.when);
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

async function connectRecords(places: HTMLElement[]): Promise<Own> {
	const own = await openOwn();
	for (const place of places) {
		if (place.dataset.records === 'panel') connectPanel(place, own);
		if (place.dataset.records === 'narrow') connectNarrow(place, own);
		if (place.dataset.records === 'list') connectList(place as HTMLDetailsElement, own);
		if (place.dataset.records === 'backup') connectBackup(place, own);
		if (place.dataset.records === 'open') connectOpen(place as HTMLDetailsElement, own);
		if (place.dataset.records === 'collection') connectOpenOfCollection(place as HTMLDetailsElement, own);
		if (place.dataset.records === 'overview') connectOverview(place, own);
		showParts(place);
	}
	return own;
}
async function connectBoards(places: HTMLElement[], own: Own | null) {
	const boards = await openOwnBoards(own);
	for (const place of places) {
		if (place.dataset.boards === 'panel') connectBoardPanel(place, boards);
		if (place.dataset.boards === 'studio') connectStudio(place, boards);
		if (place.dataset.boards === 'backup') connectBoardBackup(place, boards);
		showParts(place);
	}
}
const [records, boards] = [placesOf('records'), placesOf('boards')];
// Each works without the other: they have a database of their own.
void connectRecords(records)
	.catch((error: unknown) => {
		sayWhy(records, messagesOf(document).problem[problemOf(error)]);
		return null;
	})
	.then((own) => (boards.length > 0 ? connectBoards(boards, own) : undefined))
	.catch((error: unknown) => sayWhy(boards, boardMessagesOf(document).problem[boardProblemOf(error)]));
