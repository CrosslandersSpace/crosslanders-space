import { cardWays, isKnown } from './item-brief.ts';
import type { ClaimState } from './contracts/systems.ts';
import type { ItemFactsPage, Piece } from './item-facts.ts';
import type { ItemKind } from './contracts/web.ts';
import type { Messages } from './messages.ts';
import type { Tile } from './server/read-model/tiles.ts';

export const COMPARED_ROWS = ['price', 'way', 'cells', 'surface', 'colour'] as const;
export type ComparedRow = (typeof COMPARED_ROWS)[number];
/** `sign`: what kind of way it is. */
export type ComparedCell = { price: Tile['price'] } | { ways: { key: string; title: string; pieces: Piece[]; words: string | null; mark: ClaimState | null }[] } | { pieces: Piece[]; mark: ClaimState | null };

/** From whom a thing is bought. What it costs stands in a line of its own, and how many one gets with it. */
const sellersOf = (pieces: Piece[]): Piece[] =>
	pieces.flatMap((p): Piece[] => {
		if (p.kind !== 'offer') return [p];
		const offer = { ...p.offer, costs: null, quantity: { state: 'not_given' as const } };
		return isKnown(offer) ? [{ kind: 'offer', offer }] : [];
	});

export function comparedCells(facts: ItemFactsPage, kind: ItemKind | null | undefined, tile: Tile | null, m: Messages): Record<ComparedRow, ComparedCell> {
	const piecesOf = (key: string) => {
		const fact = [...facts.first, ...facts.second].find((f) => f.key === key);
		const pieces = fact?.short.filter((p) => p.kind !== 'open') ?? [];
		return { pieces, mark: pieces.length > 0 ? (fact!.mark?.state ?? null) : null };
	};
	return {
		price: { price: tile?.price ?? null },
		way: { ways: cardWays(facts, kind, m).filter((w) => w.words !== m.screen.noWay).map(({ key, title, pieces, words, mark }) => ({ key, title, pieces: key === 'way-buy' ? sellersOf(pieces) : pieces, words: words ?? null, mark })) },
		cells: piecesOf('system-footprint'),
		surface: piecesOf('system-placement'),
		colour: piecesOf('system-dye')
	};
}
export const isEmpty = (cell: ComparedCell): boolean => ('price' in cell ? !cell.price?.costs.length : 'ways' in cell ? cell.ways.length === 0 : cell.pieces.length === 0);
/** Whether a line says the same of all. What is not known is not the same as something. */
export const isSame = (cells: ComparedCell[]): boolean => !cells.some(isEmpty) && new Set(cells.map((c) => JSON.stringify(c))).size === 1;
