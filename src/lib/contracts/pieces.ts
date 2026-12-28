import type { AcquisitionMethod } from './web.ts';

/** What of a thing takes a dye: see `PLACE` in `boards/model.ts`. `any`: a dye of one of these lists. */
export type Dyed = [place: string, any: number[]];
/**
 * What a board says about its things besides their names: of all public items, so that asking for it says nothing
 * about anybody. Only numbers and words of this site.
 */
export type PieceIndex = {
	methods: readonly AcquisitionMethod[];
	/** `ways`: places in the list of methods. An empty list: none is stated. `recipe`: that makes it; of several the one with the lowest number. `dyed` missing: the release does not say that it takes a dye. */
	items: Record<string, { ways: number[]; recipe?: string; dyed?: Dyed[] }>;
	/** Of each condition for a dye: the dyes that have its tags or that it names. */
	dyes: string[][];
};
