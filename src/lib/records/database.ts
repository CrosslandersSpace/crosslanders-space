/*
 * One table of the reader's own things in the database of the browser. A write counts only when the browser says that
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
/** A problem that a rule of the table itself names stays the one it is. */
const problemOf = (error: unknown): Error => {
	if (error instanceof Error && 'problem' in error) return error;
	const name = (error as { name?: string } | null)?.name;
	return new RecordError(name === 'QuotaExceededError' ? 'full' : name === 'VersionError' ? 'newer' : 'failed', error);
};

/** Each makes a database of its place into one of the next version. Never change one that was published: add one. */
export type Step = (db: IDBDatabase, transaction: IDBTransaction) => void;

/** `keyOf`: tells two entries apart. `placeOf`: the same as the key of the table. */
export type TableOf<T> = { database: string; table: string; keyOf(entry: T): string; placeOf(entry: T): IDBValidKey };
export interface Table<T> {
	all(): Promise<T[]>;
	/** `use` gets all entries as they are when nobody else can write. It must not wait for anything. */
	write(use: (all: T[]) => { put: T[]; remove: T[] }): Promise<T[]>;
	/** Tells of changes in other tabs. */
	watch(tell: () => void): void;
	close(): void;
}

function open(database: string, factory: IDBFactory, steps: readonly Step[]): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = factory.open(database, steps.length);
		request.onupgradeneeded = ({ oldVersion }) => {
			for (const step of steps.slice(oldVersion)) step(request.result, request.transaction!);
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(problemOf(request.error));
	});
}

export async function openTable<T>(factory: IDBFactory | undefined, { database, table, keyOf, placeOf }: TableOf<T>, steps: readonly Step[]): Promise<Table<T>> {
	if (!factory) throw new RecordError('unavailable');
	let db: IDBDatabase;
	try {
		db = await open(database, factory, steps);
	} catch (error) {
		// Some browsers forbid it in private windows or by a setting, each with an error of its own.
		const own = problemOf(error);
		throw own instanceof RecordError && own.problem === 'newer' ? own : new RecordError('unavailable', error);
	}
	// A tab with a later version of the site waits for this one.
	db.onversionchange = () => db.close();
	const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(database);

	function run(mode: IDBTransactionMode, use: (all: T[]) => { put: T[]; remove: T[] }): Promise<T[]> {
		return new Promise((resolve, reject) => {
			let after: T[] = [];
			let own: unknown = null;
			let transaction: IDBTransaction;
			try {
				transaction = db.transaction(table, mode, { durability: 'strict' });
			} catch (error) {
				return reject(problemOf(error));
			}
			transaction.oncomplete = () => resolve(after);
			transaction.onabort = () => reject(problemOf(own ?? transaction.error));
			const store = transaction.objectStore(table);
			const request = store.getAll() as IDBRequest<T[]>;
			request.onsuccess = () => {
				try {
					const { put, remove } = use(request.result);
					const now = new Map(request.result.map((entry) => [keyOf(entry), entry]));
					for (const entry of remove) {
						store.delete(placeOf(entry));
						now.delete(keyOf(entry));
					}
					for (const entry of put) {
						store.put(entry);
						now.set(keyOf(entry), entry);
					}
					after = [...now.values()];
				} catch (error) {
					own = error;
					transaction.abort();
				}
			};
		});
	}
	return {
		all: () => run('readonly', () => ({ put: [], remove: [] })),
		async write(use) {
			const after = await run('readwrite', use);
			channel?.postMessage('changed');
			return after;
		},
		watch(tell) {
			if (channel) channel.onmessage = () => tell();
		},
		close() {
			channel?.close();
			db.close();
		}
	};
}
