import type { BookRow } from './make.ts';

/** What one pays for a thing with, or for its recipe and for making it. The list can be narrowed by each of these. */
export const paysFor = (r: BookRow, asRecipe = false): string[] => [...(asRecipe ? [r.learn, r.craft] : [r.buy, r.craft]).flatMap((p) => (p?.costs ?? []).map((c) => c.id)), ...((asRecipe ? r.learnAlso : r.also) ?? [])];
