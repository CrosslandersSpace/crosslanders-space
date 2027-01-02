import type { Look } from '../models/scene.ts';
import { wear } from '../models/outfit.ts';
import type { Board, Change, Colours, Piece } from './model.ts';

export type Worn = { id: string; dyes: Colours };
type Covers = (id: string) => string[] | null;

/** What of a board or an address is worn together: the first that wants a part of the body has it. What has no model stays, as nobody knows its part. */
export function wornOf(things: Worn[], covers: Covers): Worn[] {
	const once = things.filter((t, i) => things.findIndex((o) => o.id === t.id) === i);
	const instead = wear(once.map((t) => covers(t.id)));
	return once.filter((_, i) => instead[i] === null || instead[i] === i);
}
export const ofBoard = (board: Board): Worn[] => board.pieces.map(({ id, colours }) => ({ id, dyes: colours ?? {} }));
export const ofLook = (look: Pick<Look, 'things'>): Worn[] => look.things.map(({ id, dyes }) => ({ id, dyes: dyes as Colours }));
export const toThings = (worn: Worn[]): Look['things'] => worn.map(({ id, dyes }) => ({ id, model: 0, dyes }));

/** Puts one thing on. What is worn on the same part of the body comes off. */
export function putOn(worn: Worn[], id: string, covers: Covers): Worn[] {
	const parts = covers(id) ?? [];
	return [...worn.filter((w) => w.id !== id && !covers(w.id)?.some((part) => parts.includes(part))), { id, dyes: {} }];
}
export const takeOff = (worn: Worn[], id: string): Worn[] => worn.filter((w) => w.id !== id);
/** As one gets dressed. */
const BODY = ['torso', 'legs', 'feet', 'hat', 'head', 'hair', 'beard', 'glasses', 'back'];
/** Where a group of clothes comes in the row, by the parts of the body that most of it stands for. What stands for several comes after the first of them. */
export function rankOf(covers: string[][]): number {
	const counts = new Map<number, number>();
	for (const parts of covers) {
		const places = parts.map((p) => BODY.indexOf(p)).filter((i) => i >= 0);
		const rank = places.length === 0 ? BODY.length : Math.min(...places) + (places.length > 1 ? 0.5 : 0);
		counts.set(rank, (counts.get(rank) ?? 0) + 1);
	}
	return [...counts].sort(([a, x], [b, y]) => y - x || a - b)[0]?.[0] ?? BODY.length + 1;
}
/** `dye` null: as it comes. */
export const dyed = (worn: Worn[], id: string, place: string, dye: string | null): Worn[] =>
	worn.map((w) => {
		if (w.id !== id) return w;
		const dyes = Object.fromEntries(Object.entries(w.dyes).filter(([at]) => at !== place));
		return { ...w, dyes: dye ? { ...dyes, [place]: dye } : dyes };
	});

/**
 * Writes an outfit into a board. What the board has besides stays, with its notes: only what was worn when the board was
 * opened (`before`) and is not worn now goes. What is worn comes first, so that the board opens as it was saved.
 */
export const dress = (worn: Worn[], before: string[], newKey: () => string): Change => (board) => {
	const first = (id: string) => board.pieces.find((p) => p.id === id);
	const now = worn.map(({ id, dyes }): Piece => {
		const piece: Piece = { ...(first(id) ?? { key: newKey(), type: 'item', id }) };
		delete piece.colours;
		return Object.keys(dyes).length > 0 ? { ...piece, colours: dyes } : piece;
	});
	const gone = before.filter((id) => !worn.some((w) => w.id === id)).map(first);
	const rest = board.pieces.filter((p) => !now.some((n) => n.key === p.key) && !gone.includes(p));
	return { ...board, pieces: [...now, ...rest] };
};
