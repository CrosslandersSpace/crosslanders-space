import { openTable, RecordError, type Step } from '../records/database.ts';
import { isTooMuch } from './file.ts';
import { saying, type Board, type Change } from './model.ts';

/*
 * The boards of the reader, in a database of their own beside that of the records: neither can hold up or damage the
 * other when one of them gets another version.
 */
export const DATABASE = 'crosslanders-space-boards';
const BOARDS = 'boards';
export const STEPS: readonly Step[] = [(db) => db.createObjectStore(BOARDS, { keyPath: 'key' })];

/** `gone`: another tab has deleted the board. `too_much`: a file of all boards could not be read again. */
export class BoardError extends Error {
	readonly problem: 'gone' | 'too_much';
	constructor(problem: 'gone' | 'too_much') {
		super(`boards: ${problem}`);
		this.problem = problem;
	}
}

export interface BoardStore {
	all(): Promise<Board[]>;
	/** One that is there already is not touched. */
	create(board: Board): Promise<Board[]>;
	/** Changes the board as it is when nobody else can write. */
	change(key: string, change: Change, at?: string): Promise<Board[]>;
	remove(key: string): Promise<Board[]>;
	/** Writes finished boards, if everything is still as in `seen`. */
	put(boards: Board[], seen: readonly Board[]): Promise<Board[]>;
	watch(tell: () => void): void;
	close(): void;
}

export async function openBoards(factory: IDBFactory | undefined, steps = STEPS): Promise<BoardStore> {
	const { all, write, watch, close } = await openTable<Board>(factory, { database: DATABASE, table: BOARDS, keyOf: (b) => b.key, placeOf: (b) => b.key }, steps);
	const put = (now: Board[], changed: Board[]) => {
		const keys = new Set(changed.map((b) => b.key));
		if (changed.length > 0 && isTooMuch([...now.filter((b) => !keys.has(b.key)), ...changed])) throw new BoardError('too_much');
		return { put: changed, remove: [] };
	};
	return {
		all,
		create: (board) => write((now) => put(now, now.some((b) => b.key === board.key) ? [] : [board])),
		change: (key, change, at = new Date().toISOString()) =>
			write((now) => {
				const board = now.find((b) => b.key === key);
				if (!board) throw new BoardError('gone');
				const after = change(board);
				return put(now, after === board ? [] : [{ ...after, changed: at }]);
			}),
		remove: (key) => write((now) => ({ put: [], remove: now.filter((b) => b.key === key) })),
		put: (boards, seen) =>
			write((now) => {
				const known = new Map(seen.map((b) => [b.key, saying(b)]));
				if (now.length !== seen.length || now.some((b) => known.get(b.key) !== saying(b))) throw new RecordError('meanwhile');
				return put(now, boards);
			}),
		watch,
		close
	};
}
