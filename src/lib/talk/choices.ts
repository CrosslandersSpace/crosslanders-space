import type { Locale } from '../contracts/locales.ts';
import type { PlaceId } from '../waystation/places.ts';

/** `small`: a word below it. `go`: it leads on to something else than an answer. `now`: it is what is shown. `sign`: a small sign of this place. */
export type Choice = { href: string; words: string; lang?: Locale | undefined; small?: string | undefined; go?: boolean; now?: boolean; sign?: PlaceId; /** It belongs to the one before. */ deeper?: boolean };
