import { messagesOf } from '../lib/messages-records.ts';
import { connectBackup } from './backup.ts';
import { connectList } from './list.ts';
import { connectNarrow } from './narrow.ts';
import { connectOpen, connectOpenOfCollection } from './open.ts';
import { connectOverview } from './overview.ts';
import { openOwn, problemOf } from './page.ts';
import { connectPanel } from './panel.ts';

/*
 * The only script of the site, and only on pages that have a place for the reader's own records. It reads and
 * writes them on the device. What it asks the site for is the list of all names (see names.ts)
 * and the list of all results of a search (see narrow.ts), whatever is noted.
 */
const places = [...document.querySelectorAll<HTMLElement>('[data-records]')];
async function connect() {
	const own = await openOwn();
	for (const place of places) {
		if (place.dataset.records === 'panel') connectPanel(place, own);
		if (place.dataset.records === 'narrow') connectNarrow(place, own);
		if (place.dataset.records === 'list') connectList(place as HTMLDetailsElement, own);
		if (place.dataset.records === 'backup') connectBackup(place, own);
		if (place.dataset.records === 'open') connectOpen(place as HTMLDetailsElement, own);
		if (place.dataset.records === 'collection') connectOpenOfCollection(place as HTMLDetailsElement, own);
		if (place.dataset.records === 'overview') connectOverview(place, own);
		for (const part of [place, ...place.querySelectorAll<HTMLElement>('[data-when]')]) if (part.dataset.when) part.hidden = part.dataset.when !== 'on';
	}
}
connect().catch((error: unknown) => {
	for (const place of places) {
		const words = messagesOf(document).problem[problemOf(error)];
		for (const part of place.querySelectorAll<HTMLElement>('[data-when="off"]')) part.textContent = words;
		for (const part of [place, ...place.querySelectorAll<HTMLElement>('[data-when="on"]')]) if (part.hidden) part.dataset.when = 'never';
	}
});
