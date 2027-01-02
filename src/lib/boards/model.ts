/*
 * A board of a reader: things of the game put together to plan with. Only on the device of the reader, never on the
 * server, and no part of the game. Nothing here knows a browser or a server.
 */

import type { BookPlace } from '../contracts/book.ts';

/** The two ways of working of the page. They have the same things by the same numbers. */
export const MODES = ['decoration', 'outfit'] as const;
export type Mode = (typeof MODES)[number];

/** What of a thing takes a dye: `item`, `accent`, or a part by its number of the game files. */
export const PLACE = /^(item|accent|part-[0-9]{1,4})$/;
/** The number of the dye for each place. A place that is missing is as it comes. */
export type Colours = Record<string, string>;
export type Piece = {
	/** Of this entry: the same thing can be on a board more than once, for example in two colours. */
	key: string;
	type: 'item';
	id: string;
	colours?: Colours;
	/** The key of a group of this board. Missing: in none. */
	group?: string;
	note?: string;
};
export type Group = { key: string; name: string };
export type Board = {
	key: string;
	name: string;
	mode: Mode;
	note?: string;
	/** Where it is meant for. Missing: the reader has not said it. */
	place?: BookPlace;
	/** In the order of the reader, like the pieces. */
	groups: Group[];
	pieces: Piece[];
	created: string;
	changed: string;
};

export const MAX_NAME = 100;
export const MAX_NOTE = 1000;

/** In one line. Empty: there is no name. */
export const cleanName = (text: string) => [...text.replace(/[\p{Cc}\s]+/gu, ' ').trim()].slice(0, MAX_NAME).join('').trim();
export const cleanNote = (text: string) =>
	[...text.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n]/gu, ' ').trim()].slice(0, MAX_NOTE).join('').trim();

/** What a step does to a board. The same board: it changes nothing. A step names only what it is about, so that two tabs do not overwrite each other. */
export type Change = (board: Board) => Board;

export const newBoard = (key: string, name: string, mode: Mode, at: string): Board => ({ key, name, mode, groups: [], pieces: [], created: at, changed: at });

const ungrouped = (piece: Piece): Piece => {
	const now = { ...piece };
	delete now.group;
	return now;
};
const withNote = <T extends { note?: string }>(thing: T, text: string): T => {
	const { note, ...rest } = thing;
	const now = cleanNote(text);
	if ((note ?? '') === now) return thing;
	return (now ? { ...rest, note: now } : rest) as T;
};
const changePiece = (key: string, change: (piece: Piece) => Piece): Change => (board) => {
	const pieces = board.pieces.map((p) => (p.key === key ? change(p) : p));
	return pieces.some((p, i) => p !== board.pieces[i]) ? { ...board, pieces } : board;
};
/** Puts one entry before or after another one. The rest keeps its order. */
function swapped<T extends { key: string }>(list: T[], key: string, other: string | undefined): T[] {
	const [a, b] = [list.findIndex((e) => e.key === key), list.findIndex((e) => e.key === other)];
	if (a < 0 || b < 0 || a === b) return list;
	const [entry, rest] = [list[a]!, list.filter((_, i) => i !== a)];
	const at = rest.findIndex((e) => e.key === other);
	return [...rest.slice(0, a < b ? at + 1 : at), entry, ...rest.slice(a < b ? at + 1 : at)];
}

export const rename = (name: string): Change => (board) => {
	const now = cleanName(name);
	return now && now !== board.name ? { ...board, name: now } : board;
};
export const setMode = (mode: Mode): Change => (board) => (board.mode === mode ? board : { ...board, mode });
export const setNote = (text: string): Change => (board) => withNote(board, text);

/** At the end. */
export const add = (key: string, id: string, group?: string): Change => (board) => ({
	...board,
	pieces: [...board.pieces, { key, type: 'item', id, ...(group && board.groups.some((g) => g.key === group) && { group }) }]
});
export const remove = (key: string): Change => (board) =>
	board.pieces.some((p) => p.key === key) ? { ...board, pieces: board.pieces.filter((p) => p.key !== key) } : board;
/** Undoes `remove`: at its old place, if there still is one, and in no group if that is gone. */
export const putBack = (piece: Piece, at: number): Change => (board) => {
	if (board.pieces.some((p) => p.key === piece.key)) return board;
	const again = board.groups.some((g) => g.key === piece.group) ? piece : ungrouped(piece);
	return { ...board, pieces: [...board.pieces.slice(0, at), again, ...board.pieces.slice(at)] };
};
export const setPieceNote = (key: string, text: string): Change => changePiece(key, (p) => withNote(p, text));
/** `dye` null: as it comes. */
export const setColour = (key: string, place: string, dye: string | null): Change =>
	changePiece(key, (p) => {
		if ((p.colours?.[place] ?? null) === dye) return p;
		const { colours = {}, ...rest } = p;
		const now = Object.fromEntries([...Object.entries(colours).filter(([k]) => k !== place), ...(dye ? [[place, dye]] : [])]) as Colours;
		return Object.keys(now).length > 0 ? { ...rest, colours: now } : rest;
	});
/** `group` null: into none. */
export const setGroup = (key: string, group: string | null): Change => (board) =>
	group !== null && !board.groups.some((g) => g.key === group)
		? board
		: changePiece(key, (p) => {
				if ((p.group ?? null) === group) return p;
				return group ? { ...p, group } : ungrouped(p);
			})(board);
/** One place up or down. `beside`: the entry that is next to it where the reader sees it. */
export const move = (key: string, beside: string | undefined): Change => (board) => {
	const pieces = swapped(board.pieces, key, beside);
	return pieces === board.pieces ? board : { ...board, pieces };
};

export const addGroup = (key: string, name: string): Change => (board) => {
	const now = cleanName(name);
	return now ? { ...board, groups: [...board.groups, { key, name: now }] } : board;
};
export const renameGroup = (key: string, name: string): Change => (board) => {
	const now = cleanName(name);
	return now && board.groups.some((g) => g.key === key && g.name !== now) ? { ...board, groups: board.groups.map((g) => (g.key === key ? { key, name: now } : g)) } : board;
};
export const moveGroup = (key: string, beside: string | undefined): Change => (board) => {
	const groups = swapped(board.groups, key, beside);
	return groups === board.groups ? board : { ...board, groups };
};
/** Its things stay on the board, in no group. */
export const removeGroup = (key: string): Change => (board) =>
	board.groups.some((g) => g.key === key)
		? {
				...board,
				groups: board.groups.filter((g) => g.key !== key),
				pieces: board.pieces.map((p) => (p.group === key ? ungrouped(p) : p))
			}
		: board;

/** Another board with the same things, to try something else with. */
export const copyOf = (board: Board, key: string, name: string, at: string): Board => ({ ...board, key, name: cleanName(name) || board.name, created: at, changed: at });

/** A board without the times: whether two say the same. */
export const saying = ({ key, name, mode, note, place, groups, pieces }: Board): string =>
	JSON.stringify([
		key,
		name,
		mode,
		note ?? '',
		groups.map((g) => [g.key, g.name]),
		pieces.map((p) => [p.key, p.type, p.id, Object.entries(p.colours ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)), p.group ?? '', p.note ?? '']),
		...(place ? [place] : [])
	]);
/** By name for a reader, then by key, so that the order is complete. */
export const byName = (boards: readonly Board[], language: string): Board[] => {
	const order = new Intl.Collator(language, { numeric: true });
	return [...boards].sort((a, b) => order.compare(a.name, b.name) || (a.key < b.key ? -1 : 1));
};

export type Section<T> = { key: string | null; name: T | null; pieces: Piece[] };
/** The groups of the reader in their order, and what is in none after them. */
export const inGroups = (board: Board): Section<string>[] => {
	const none = board.pieces.filter((p) => !p.group);
	return [
		...board.groups.map((g) => ({ key: g.key, name: g.name, pieces: board.pieces.filter((p) => p.group === g.key) })),
		...(none.length > 0 || board.groups.length === 0 ? [{ key: null, name: null, pieces: none }] : [])
	];
};
/** By the part of an outfit that the game has them in; `partOf` null: the present data names none. */
export const inParts = (board: Board, parts: readonly number[], partOf: (id: string) => number | null): Section<number>[] => {
	const none = board.pieces.filter((p) => partOf(p.id) === null);
	return [
		...parts.map((part) => ({ key: String(part), name: part, pieces: board.pieces.filter((p) => partOf(p.id) === part) })).filter((s) => s.pieces.length > 0),
		...(none.length > 0 ? [{ key: null, name: null, pieces: none }] : [])
	];
};
