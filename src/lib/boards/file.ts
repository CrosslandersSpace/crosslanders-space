import { PLACES } from '../contracts/book.ts';
import { cleanName, cleanNote, MODES, PLACE, saying, type Board, type Group, type Piece } from './model.ts';

/*
 * The file of boards that a reader keeps, with the same rules as the one of the records: it is checked as a whole
 * before anything is said of it, and says what it would change before it does.
 */

const FORMAT = 'crosslanders-space-boards';
export const VERSION = 1;
/** Also the limit for all boards of a device, so that a file of them can always be read again. */
export const MAX_BYTES = 5 * 1024 * 1024;

/** What makes a file of one version into one of the next, by the older version. Nothing is older than 1. Never change one that was published. */
type Steps = Record<number, (file: Record<string, unknown>) => Record<string, unknown>>;
const STEPS: Steps = {};

export type FileProblem = 'too_large' | 'empty' | 'not_json' | 'not_ours' | 'newer' | 'damaged';
export type ReadBoards = { boards: Board[]; written: string } | { problem: FileProblem };

export const bytesOf = (text: string) => new TextEncoder().encode(text).length;
export const writeBoards = (boards: readonly Board[], at: string): string =>
	JSON.stringify({ format: FORMAT, version: VERSION, written: at, boards: [...boards].sort((a, b) => (a.key < b.key ? -1 : 1)) });
export const isTooMuch = (boards: readonly Board[]) => bytesOf(writeBoards(boards, new Date(0).toISOString())) > MAX_BYTES;

const ID = /^[1-9][0-9]{0,15}$/;
const KEY = /^[0-9a-z-]{1,40}$/;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isTime = (value: unknown): value is string => {
	if (typeof value !== 'string') return false;
	const time = new Date(value);
	return !Number.isNaN(time.getTime()) && time.toISOString() === value;
};
const hasOnly = (value: Record<string, unknown>, names: readonly string[]) => Object.keys(value).every((k) => names.includes(k));
const isKey = (value: unknown): value is string => typeof value === 'string' && KEY.test(value);
const isId = (value: unknown): value is string => typeof value === 'string' && ID.test(value);
/** As this site writes it. */
const isName = (value: unknown): value is string => typeof value === 'string' && value !== '' && cleanName(value) === value;
const isNote = (value: unknown) => value === undefined || (typeof value === 'string' && value !== '' && cleanNote(value) === value);
const allApart = (list: { key: string }[]) => new Set(list.map((e) => e.key)).size === list.length;

const isGroup = (value: unknown): value is Group => isObject(value) && hasOnly(value, ['key', 'name']) && isKey(value.key) && isName(value.name);
const isPiece = (value: unknown): value is Piece =>
	isObject(value) &&
	hasOnly(value, ['key', 'type', 'id', 'colours', 'group', 'note']) &&
	isKey(value.key) &&
	value.type === 'item' &&
	isId(value.id) &&
	isNote(value.note) &&
	(value.group === undefined || isKey(value.group)) &&
	(value.colours === undefined ||
		(isObject(value.colours) && Object.keys(value.colours).length > 0 && Object.entries(value.colours).every(([place, dye]) => PLACE.test(place) && isId(dye))));
function isBoard(value: unknown): value is Board {
	if (!isObject(value) || !hasOnly(value, ['key', 'name', 'mode', 'note', 'place', 'groups', 'pieces', 'created', 'changed'])) return false;
	const { key, name, mode, note, place, groups, pieces, created, changed } = value;
	if (!isKey(key) || !isName(name) || !(MODES as readonly unknown[]).includes(mode) || !isNote(note) || !isTime(created) || !isTime(changed)) return false;
	if (place !== undefined && !(PLACES as readonly unknown[]).includes(place)) return false;
	if (!Array.isArray(groups) || !groups.every(isGroup) || !allApart(groups)) return false;
	return Array.isArray(pieces) && pieces.every(isPiece) && allApart(pieces) && pieces.every((p: Piece) => !p.group || groups.some((g: Group) => g.key === p.group));
}

/** Reads the whole file or nothing of it. */
export function readBoards(text: string, { version: current = VERSION, steps = STEPS } = {}): ReadBoards {
	if (text.trim() === '') return { problem: 'empty' };
	if (bytesOf(text) > MAX_BYTES) return { problem: 'too_large' };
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
	const { written, boards } = file as Record<string, unknown>;
	if (!hasOnly(file as Record<string, unknown>, ['format', 'version', 'written', 'boards'])) return { problem: 'damaged' };
	if (!isTime(written) || !Array.isArray(boards) || !boards.every(isBoard) || !allApart(boards)) return { problem: 'damaged' };
	return { boards, written };
}

export type Comparison = {
	/** Boards that only the file has. */
	added: Board[];
	same: number;
	/** The same board with other contents. */
	conflicts: { here: Board; file: Board }[];
	/** They stay. */
	onlyHere: number;
};
export function compareBoards(here: readonly Board[], file: readonly Board[]): Comparison {
	const mine = new Map(here.map((b) => [b.key, b]));
	const result: Comparison = { added: [], same: 0, conflicts: [], onlyHere: here.filter((b) => !file.some((f) => f.key === b.key)).length };
	for (const theirs of file) {
		const own = mine.get(theirs.key);
		if (!own) result.added.push(theirs);
		else if (saying(own) === saying(theirs)) result.same++;
		else result.conflicts.push({ here: own, file: theirs });
	}
	return result;
}
/** `both`: the one of the file becomes a board of its own. */
export const CHOICES = ['here', 'file', 'both'] as const;
export type Choice = (typeof CHOICES)[number];
/** The boards to write. null: a conflict has no choice yet, so nothing may be written. `newKey` gives a key that no board has. */
export function mergedBoards(here: readonly Board[], file: readonly Board[], choices: ReadonlyMap<string, Choice>, newKey: () => string): Board[] | null {
	const { added, conflicts } = compareBoards(here, file);
	if (conflicts.some((c) => !choices.has(c.here.key))) return null;
	return [
		...added,
		...conflicts.flatMap(({ here: own, file: theirs }) => {
			const choice = choices.get(own.key)!;
			return choice === 'here' ? [] : choice === 'file' ? theirs : { ...theirs, key: newKey() };
		})
	];
}
