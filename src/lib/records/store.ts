import { changed, keyOf, type Change, type OwnRecord } from './model.ts';

/*
 * The records of the reader in the database of the browser. A write counts only when the browser says that
 * its transaction is complete: until then, and if it fails, everything is as it was.
 */

/** `newer`: a later version of this site wrote them. `meanwhile`: another tab changed them. */
export type RecordProblem = 'unavailable' | 'full' | 'newer' | 'meanwhile' | 'failed';
export class RecordError extends Error {
	readonly problem: RecordProblem;
	constructor(problem: RecordProblem, cause?: unknown) {
		super(`records: ${problem}`, { cause });
		this.problem = problem;
	}
}
const problemOf = (error: unknown): RecordError => {
	if (error instanceof RecordError) return error;
	const name = (error as { name?: string } | null)?.name;
	return new RecordError(name === 'QuotaExceededError' ? 'full' : name === 'VersionError' ? 'newer' : 'failed', error);
};

export const DATABASE = 'crosslanders-space-records';
const RECORDS = 'records';
/** Each makes a database of its place into one of the next version. Never change one that was published: add one. */
export type Step = (db: IDBDatabase, transaction: IDBTransaction) => void;
export const STEPS: readonly Step[] = [(db) => db.createObjectStore(RECORDS, { keyPath: ['type', 'id'] })];

export interface RecordStore {
	all(): Promise<OwnRecord[]>;
	/** All of them or none. A field that no change names keeps what another tab has written. Returns all records. */
	change(changes: Change[], at?: string): Promise<OwnRecord[]>;
	/** Writes finished records, if everything is still as in `seen`. */
	put(records: OwnRecord[], seen: OwnRecord[]): Promise<OwnRecord[]>;
	/** Tells of changes in other tabs. */
	watch(tell: () => void): void;
	close(): void;
}

const same = (a: OwnRecord[], b: OwnRecord[]) => {
	const text = (r: OwnRecord) => JSON.stringify(Object.entries(r).sort(([x], [y]) => (x < y ? -1 : 1)));
	const known = new Map(a.map((r) => [keyOf(r), text(r)]));
	return a.length === b.length && b.every((r) => known.get(keyOf(r)) === text(r));
};

function open(factory: IDBFactory, steps: readonly Step[]): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = factory.open(DATABASE, steps.length);
		request.onupgradeneeded = ({ oldVersion }) => {
			for (const step of steps.slice(oldVersion)) step(request.result, request.transaction!);
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(problemOf(request.error));
	});
}

export async function openRecords(factory: IDBFactory | undefined, steps = STEPS): Promise<RecordStore> {
	if (!factory) throw new RecordError('unavailable');
	let db: IDBDatabase;
	try {
		db = await open(factory, steps);
	} catch (error) {
		// Some browsers forbid it in private windows or by a setting, each with an error of its own.
		throw problemOf(error).problem === 'newer' ? problemOf(error) : new RecordError('unavailable', error);
	}
	// A tab with a later version of the site waits for this one.
	db.onversionchange = () => db.close();
	const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DATABASE);

	/** `use` gets all records and says what to write; it must not wait for anything. */
	function run(mode: IDBTransactionMode, use: (all: OwnRecord[]) => { put: OwnRecord[]; remove: OwnRecord[] }): Promise<OwnRecord[]> {
		return new Promise((resolve, reject) => {
			let after: OwnRecord[] = [];
			let own: unknown = null;
			let transaction: IDBTransaction;
			try {
				transaction = db.transaction(RECORDS, mode, { durability: 'strict' });
			} catch (error) {
				return reject(problemOf(error));
			}
			transaction.oncomplete = () => resolve(after);
			transaction.onabort = () => reject(problemOf(own ?? transaction.error));
			const store = transaction.objectStore(RECORDS);
			const request = store.getAll() as IDBRequest<OwnRecord[]>;
			request.onsuccess = () => {
				try {
					const { put, remove } = use(request.result);
					const now = new Map(request.result.map((r) => [keyOf(r), r]));
					for (const record of remove) {
						store.delete([record.type, record.id]);
						now.delete(keyOf(record));
					}
					for (const record of put) {
						store.put(record);
						now.set(keyOf(record), record);
					}
					after = [...now.values()];
				} catch (error) {
					own = error;
					transaction.abort();
				}
			};
		});
	}
	async function write(use: Parameters<typeof run>[1]): Promise<OwnRecord[]> {
		const after = await run('readwrite', use);
		channel?.postMessage('changed');
		return after;
	}

	return {
		all: () => run('readonly', () => ({ put: [], remove: [] })),
		change: (changes, at = new Date().toISOString()) =>
			write((all) => {
				const before = new Map(all.map((r) => [keyOf(r), r]));
				const put: OwnRecord[] = [];
				const remove: OwnRecord[] = [];
				for (const change of changes) {
					const old = before.get(keyOf(change.ref));
					const next = changed(old, change, at);
					if (next && next !== old) put.push(next);
					else if (!next && old) remove.push(old);
				}
				return { put, remove };
			}),
		put: (records, seen) =>
			write((all) => {
				if (!same(all, seen)) throw new RecordError('meanwhile');
				return { put: records, remove: [] };
			}),
		watch(tell) {
			if (channel) channel.onmessage = () => tell();
		},
		close() {
			channel?.close();
			db.close();
		}
	};
}
