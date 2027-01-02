import type { Target } from '../contracts/web.ts';

/** A thing that is named beside another one. */
export type Tile = { target: Target; /** How many of it. */ amount?: string; /** With whom. */ at?: Target[] };
