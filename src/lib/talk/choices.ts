import type { Locale } from '../contracts/locales.ts';

/** `small`: a word below it. `go`: it leads on to something else than an answer. `now`: it is what is shown. */
export type Choice = { href: string; words: string; lang?: Locale | undefined; small?: string | undefined; go?: boolean; now?: boolean };
