import { FIELDS, inOrder, isEmpty, isOnlyYes, isRecordType, keyOf, notesOf, type Field, type Notes, type OwnRecord, type RecordRef, type Said } from './model.ts';

/*
 * The file that a reader keeps. It has the format, typed IDs and what the reader noted, and nothing else:
 * no name, nothing about the device or an account. The whole file is checked before anything is said of it.
 */

const FORMAT = 'crosslanders-space-records';
export const VERSION = 1;
/** Far more than one of all things of the game. */
export const MAX_BYTES = 5 * 1024 * 1024;
const MAX_RECORDS = 50_000;

/** What makes a file of one version into one of the next, by the older version. Nothing is older than 1. */
type Steps = Record<number, (file: Record<string, unknown>) => Record<string, unknown>>;
const STEPS: Steps = {};

export type FileProblem = 'too_large' | 'empty' | 'not_json' | 'not_ours' | 'newer' | 'damaged';
export type ReadFile = { records: OwnRecord[]; written: string } | { problem: FileProblem };

const ID = /^[1-9][0-9]{0,15}$/;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isTime = (value: unknown): value is string => {
	if (typeof value !== 'string') return false;
	const time = new Date(value);
	return !Number.isNaN(time.getTime()) && time.toISOString() === value;
};
const hasOnly = (value: Record<string, unknown>, names: readonly string[]) => Object.keys(value).every((k) => names.includes(k));

export const writeBackup = (records: OwnRecord[], at: string): string =>
	JSON.stringify(
		{
			format: FORMAT,
			version: VERSION,
			written: at,
			records: inOrder(records).map((r) => ({ type: r.type, id: r.id, ...notesOf(r), changed: r.changed }))
		},
		null,
		'\t'
	);

function readRecord(value: unknown): OwnRecord | null {
	if (!isObject(value)) return null;
	const { type, id, changed } = value;
	if (!isRecordType(type) || typeof id !== 'string' || !ID.test(id) || !isTime(changed)) return null;
	// Any known question: one that this type no longer has may have been answered before.
	if (!hasOnly(value, ['type', 'id', 'changed', ...FIELDS])) return null;
	const right = FIELDS.every((f) => value[f] === undefined || value[f] === true || (!isOnlyYes(f) && value[f] === false));
	const notes = notesOf(value as Notes);
	return right && !isEmpty(notes) ? { type, id, ...notes, changed } : null;
}

/** Reads the whole file or nothing of it. */
export function readBackup(text: string, { version: current = VERSION, steps = STEPS } = {}): ReadFile {
	if (text.trim() === '') return { problem: 'empty' };
	if (new TextEncoder().encode(text).length > MAX_BYTES) return { problem: 'too_large' };
	let file: unknown;
	try {
		file = JSON.parse(text);
	} catch {
		return { problem: 'not_json' };
	}
	if (!isObject(file) || file.format !== FORMAT) return { problem: 'not_ours' };
	const { version } = file;
	if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return { problem: 'damaged' };
	if (version > current) return { problem: 'newer' };
	try {
		for (let v = version; v < current; v++) file = { ...steps[v]!(file as Record<string, unknown>), version: v + 1 };
	} catch {
		return { problem: 'damaged' };
	}
	const { written, records } = file as Record<string, unknown>;
	if (!hasOnly(file as Record<string, unknown>, ['format', 'version', 'written', 'records'])) return { problem: 'damaged' };
	if (!isTime(written) || !Array.isArray(records) || records.length > MAX_RECORDS) return { problem: 'damaged' };
	const read = records.map(readRecord);
	const whole = read.filter((r) => r !== null);
	if (whole.length < read.length || new Set(whole.map(keyOf)).size < whole.length) return { problem: 'damaged' };
	return { records: whole, written };
}

/** The same question about the same thing, with two answers. */
export type Conflict = { ref: RecordRef; field: Said; here: boolean; file: boolean; hereChanged: string; fileChanged: string };
export type Comparison = {
	/** Of the file, about which nothing is noted here. */
	added: { ref: RecordRef; field: Field; value: boolean }[];
	/** Answers that are the same. */
	same: number;
	conflicts: Conflict[];
	/** Answers that only this device has. They stay. */
	onlyHere: number;
};

/** What the file would change. Every answer is looked at for itself. */
export function compare(here: OwnRecord[], file: OwnRecord[]): Comparison {
	const mine = new Map(here.map((r) => [keyOf(r), r]));
	const result: Comparison = { added: [], same: 0, conflicts: [], onlyHere: 0 };
	for (const theirs of inOrder(file)) {
		const own = mine.get(keyOf(theirs));
		const ref: RecordRef = { type: theirs.type, id: theirs.id };
		for (const field of FIELDS) {
			const value = theirs[field];
			if (value === undefined) continue;
			const before = own?.[field];
			if (before === undefined) result.added.push({ ref, field, value });
			else if (before === value) result.same++;
			else result.conflicts.push({ ref, field: field as Said, here: before, file: value, hereChanged: own!.changed, fileChanged: theirs.changed });
		}
	}
	const answers = here.reduce((sum, r) => sum + Object.keys(notesOf(r)).length, 0);
	result.onlyHere = answers - result.same - result.conflicts.length;
	return result;
}
export const conflictKey = ({ ref, field }: Pick<Conflict, 'ref' | 'field'>) => `${keyOf(ref)}:${field}`;

/**
 * The records as they are after the file. null: a conflict has no choice yet, so nothing may be written.
 * Only records that change are returned.
 */
export function merged(here: OwnRecord[], file: OwnRecord[], choices: ReadonlyMap<string, 'here' | 'file'>): OwnRecord[] | null {
	const { conflicts } = compare(here, file);
	if (conflicts.some((c) => !choices.has(conflictKey(c)))) return null;
	const mine = new Map(here.map((r) => [keyOf(r), r]));
	return file.flatMap((theirs) => {
		const own = mine.get(keyOf(theirs));
		if (!own) return [theirs];
		const notes = notesOf(own);
		let differs = false;
		for (const field of FIELDS) {
			if (theirs[field] === undefined || theirs[field] === own[field]) continue;
			if (own[field] !== undefined && choices.get(conflictKey({ ref: own, field: field as Said })) === 'here') continue;
			Object.assign(notes, { [field]: theirs[field] });
			differs = true;
		}
		const later = own.changed > theirs.changed ? own.changed : theirs.changed;
		return differs ? [{ type: own.type, id: own.id, ...notes, changed: later }] : [];
	});
}
