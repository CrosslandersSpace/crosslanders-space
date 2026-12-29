import { languageOf } from '../browser-language.ts';
import { isLocale } from '../contracts/locales.ts';
import type { FileName } from './files.ts';

/**
 * What a page is made from, as far as its address tells: asked for before the page itself is. A search is what most
 * readers come for or do next, so what it needs comes with every page. It is small.
 */
export function filesFor(address: URL, languages: readonly string[]): FileName[] {
	const [, first, ...path] = address.pathname.split('/');
	// Without a language `/` leads to the one of the browser.
	const locale = isLocale(first) ? first : languageOf(languages);
	const search: FileName[] = ['release', 'search', `seen-${locale}`];
	const results = path.join('/') === 'search' || (path.join('/') === 'items' && !address.searchParams.has('songs'));
	return results || path.join('') === '' ? search : [...search, 'records', 'names', `texts-${locale}`];
}
