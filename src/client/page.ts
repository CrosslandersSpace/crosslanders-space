import { messagesOf, type RecordMessages } from '../lib/messages-records.ts';
import { RecordError, openRecords, type RecordProblem, type RecordStore } from '../lib/records/store.ts';
import type { Notes, OwnRecord } from '../lib/records/model.ts';
import { fieldsOf } from '../lib/records/model.ts';

/** What the parts of a page share. */
export type Own = {
	m: RecordMessages;
	store: RecordStore;
	/** As last read or written. */
	records(): OwnRecord[];
	/** Tells every part of the page what is noted now. */
	show(records: OwnRecord[]): void;
	onShow(part: (records: OwnRecord[]) => void): void;
};

/** Every part has all its places in the HTML of the server. One that is missing is a mistake of ours. */
export function find<E extends HTMLElement = HTMLElement>(root: ParentNode, part: string): E {
	const found = root.querySelector<E>(`[data-part="${part}"]`);
	if (!found) throw new Error(`no part ${part}`);
	return found;
}
export function element<K extends keyof HTMLElementTagNameMap>(
	name: K,
	set: Partial<HTMLElementTagNameMap[K]> = {},
	...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
	const made = Object.assign(document.createElement(name), set);
	made.append(...children);
	return made;
}
/** A status is read out only if it changes, so the same words are said anew. */
export function say(place: HTMLElement, words: string) {
	place.textContent = '';
	setTimeout(() => (place.textContent = words));
}
export const problemOf = (error: unknown): RecordProblem => (error instanceof RecordError ? error.problem : 'failed');

/** What is noted, in one line. */
export const wordsOf = (m: RecordMessages, type: OwnRecord['type'], notes: Notes | undefined): string =>
	fieldsOf(type)
		.flatMap((f) => (notes?.[f] === undefined ? [] : [notes[f] ? m.yes[f] : m.no[f]]))
		.join(' · ');

export async function openOwn(): Promise<Own> {
	const store = await openRecords(typeof indexedDB === 'undefined' ? undefined : indexedDB);
	let known = await store.all();
	const parts: ((records: OwnRecord[]) => void)[] = [];
	const show = (records: OwnRecord[]) => {
		known = records;
		for (const part of parts) part(records);
	};
	const again = () => void store.all().then(show, () => {});
	store.watch(again);
	// A page that the browser kept while the reader was on another one shows what was noted there.
	addEventListener('pageshow', (event) => event.persisted && again());
	return { m: messagesOf(document), store, records: () => known, show, onShow: (part) => (parts.push(part), part(known)) };
}
