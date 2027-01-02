import { openTable, RecordError, type Step } from './database.ts';
import { changed, FIELDS, keyOf, type Change, type OwnRecord, type Step as Changed } from './model.ts';

/* The records of the reader in the database of the browser. */

export { RecordError, type RecordProblem, type Step } from './database.ts';
export const DATABASE = 'crosslanders-space-records';
const RECORDS = 'records';
export const STEPS: readonly Step[] = [(db) => db.createObjectStore(RECORDS, { keyPath: ['type', 'id'] })];

export interface RecordStore {
	all(): Promise<OwnRecord[]>;
	/** All of them or none. A field that no change names keeps what another tab has written. `steps`: what became different. */
	change(changes: Change[], at?: string): Promise<{ records: OwnRecord[]; steps: Changed[] }>;
	/** Takes steps back, but only answers that are still as the step left them. `left`: how many were not. */
	undo(steps: Changed[], at?: string): Promise<{ records: OwnRecord[]; left: number }>;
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

export async function openRecords(factory: IDBFactory | undefined, steps = STEPS): Promise<RecordStore> {
	const { all, write, watch, close } = await openTable<OwnRecord>(factory, { database: DATABASE, table: RECORDS, keyOf, placeOf: ({ type, id }) => [type, id] }, steps);

	/** `changesIn` sees the records as they are when nobody else can write. */
	async function change(changesIn: (before: Map<string, OwnRecord>) => Change[], at: string) {
		let steps: Changed[] = [];
		const records = await write((all) => {
			const before = new Map(all.map((r) => [keyOf(r), r]));
			const after = new Map(before);
			for (const change of changesIn(before)) {
				const next = changed(after.get(keyOf(change.ref)), change, at);
				if (next) after.set(keyOf(change.ref), next);
				else after.delete(keyOf(change.ref));
			}
			const put = [...after].flatMap(([key, r]) => (before.get(key) === r ? [] : [r]));
			const remove = all.filter((r) => !after.has(keyOf(r)));
			steps = [...put, ...remove].flatMap(({ type, id }) => {
				const key = keyOf({ type, id });
				const [old, now] = [before.get(key), after.get(key)];
				return FIELDS.flatMap((field) => (old?.[field] === now?.[field] ? [] : [{ ref: { type, id }, field, from: old?.[field], to: now?.[field] }]));
			});
			return { put, remove };
		});
		return { records, steps };
	}

	return {
		all,
		change: (changes, at = new Date().toISOString()) => change(() => changes, at),
		undo: async (steps, at = new Date().toISOString()) => {
			let left = 0;
			const { records } = await change((before) => {
				const still = steps.filter(({ ref, field, to }) => before.get(keyOf(ref))?.[field] === to);
				left = steps.length - still.length;
				return still.map(({ ref, field, from }): Change => ({ ref, set: { [field]: from } }));
			}, at);
			return { records, left };
		},
		put: (records, seen) =>
			write((all) => {
				if (!same(all, seen)) throw new RecordError('meanwhile');
				return { put: records, remove: [] };
			}),
		watch,
		close
	};
}
