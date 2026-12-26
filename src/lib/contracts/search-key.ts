import type { Locale } from './locales.ts';

/** Printable ASCII with single spaces inside. */
const PLAIN = /^[!-~]+(?: [!-~]+)*$/;

/**
 * The form in which names and queries are compared; it is never shown. The import and the search
 * must both use this function. Only widths, compatibility forms, case and spaces are made equal, as
 * Unicode defines them (its case folding makes ß equal to ss). Accents, kana and variants of
 * ideographs stay different: nobody has decided to treat them as the same.
 *
 * `locale` is the language the name is written in. A query has no language: compare a name with the
 * key of the query for the language of that name. Only Turkish differs from the others.
 */
export function searchKey(text: string, locale?: Locale): string {
	// Most names: nothing but case can differ.
	if (locale !== 'tr' && PLAIN.test(text)) return text.toLowerCase();
	const compatible = text.normalize('NFKC');
	// Turkish has two letters i. Lower case by the general rule would mix them up.
	const cased = locale === 'tr' ? compatible.replaceAll('İ', 'i').replaceAll('I', 'ı') : compatible;
	return cased
		.toLowerCase()
		.replaceAll('ß', 'ss')
		.replaceAll('ς', 'σ')
		.normalize('NFKC')
		.replace(/[\p{Cc}\s]+/gu, ' ')
		.trim();
}
