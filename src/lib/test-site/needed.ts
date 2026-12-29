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
	// Which things have a picture decides the order of the list, so the page waits for that file too.
	const list: FileName[] = path[0] === 'items' && !address.searchParams.has('songs') ? ['tiles', 'assets'] : [];
	if (path.join('/') === 'items' && list.length > 0) return [...search, ...list];
	if (['search', ''].includes(path.join('/'))) return search;
	// Beside an item stands the list that it is from, and that is where a reader goes next.
	return [...search, ...list, 'records', 'names', `texts-${locale}`];
}
