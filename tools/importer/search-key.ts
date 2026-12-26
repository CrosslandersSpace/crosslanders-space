/**
 * What names and queries are compared by. Both sides must use this same function.
 * Only width, compatibility forms, case and spacing are levelled. Accents, kana and variants of
 * ideographs stay different: nobody has decided to treat them as the same.
 */
export const searchKey = (text: string) =>
	text.normalize('NFKC').toLowerCase().normalize('NFKC').replace(/\s+/gu, ' ').trim();
