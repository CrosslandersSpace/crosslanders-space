import type { Board } from '../lib/boards/model.ts';
import { openBoards, type BoardStore } from '../lib/boards/store.ts';
import type { BoardMessages } from '../lib/messages-boards.ts';
import { problemOf as recordProblemOf, type Own } from './page.ts';
import { said } from './said.ts';

/** What the parts of a page about boards share. */
export type Boards = {
	m: BoardMessages;
	store: BoardStore;
	/** As last read or written, by name. */
	boards(): Board[];
	show(boards: Board[]): void;
	onShow(part: (boards: Board[]) => void): void;
	/** The reader's own records, only to be shown beside the things. null: the browser has none to give. */
	own: Own | null;
};

/** A key that no other board, group or entry has, on this device or another one. */
export const newKey = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

export const problemOf = (error: unknown): keyof BoardMessages['problem'] => {
	const problem = (error as { problem?: unknown } | null)?.problem;
	return problem === 'gone' || problem === 'too_much' ? problem : recordProblemOf(error);
};

export async function openOwnBoards(own: Own | null): Promise<Boards> {
	const store = await openBoards(typeof indexedDB === 'undefined' ? undefined : indexedDB);
	let known = await store.all();
	const parts: ((boards: Board[]) => void)[] = [];
	const show = (boards: Board[]) => {
		known = boards;
		for (const part of parts) part(known);
	};
	const again = () => void store.all().then(show, () => {});
	store.watch(again);
	// A page that the browser kept while the reader was on another one shows what was changed there.
	addEventListener('pageshow', (event) => event.persisted && again());
	return { m: said().boards, store, boards: () => known, show, onShow: (part) => (parts.push(part), part(known)), own };
}
