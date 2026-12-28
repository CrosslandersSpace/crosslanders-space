/**
 * How often one caller may ask for an answer that is a lot of work. **A proposal: the numbers are not decided yet.**
 * They are the default until CTRL settles them, which has to be before a deployment. Nothing else waits for it.
 * `cloudflare.config.ts` declares them as rate limiting bindings, and every place that needs them reads them here.
 *
 * Cloudflare counts in each of its locations for itself and approximately, so more can get through. The period can
 * only be 10 or 60 seconds. The short one ends a burst, which is what takes the store from the others, and lets
 * a reader go on soon.
 *
 * - `lists`: all names, all results of a search, and what a board says about all items, for the scripts. A page
 *   asks for one of them at most once, and only that of the boards for two: the names, and the last if the reader opens a part of it.
 * - `searches`: a page of the results of a search. It has a count of its own, or a reader who searches a lot
 *   would lose the names, and the other way round.
 *
 * Both together are about 3 seconds of work for a store with one connection, and a page waits 5 for its turn. The
 * measurement is in the README, "A limit for each caller".
 */
export const LIMITS = {
	lists: { binding: 'SPACE_LIMIT_LISTS', namespace: '1001', limit: 3, period: 10 },
	searches: { binding: 'SPACE_LIMIT_SEARCHES', namespace: '1002', limit: 8, period: 10 }
} as const;
export type Limited = keyof typeof LIMITS;
