import { languageOf } from '../browser-language.ts';
import { isLocale } from '../contracts/locales.ts';
import { readCompared } from '../compare-address.ts';
import type { FileName } from './files.ts';
import { itemFile } from './items.ts';

/**
 * What a page is made from, as far as its address tells: asked for before the page itself is. A search is what most
 * readers come for or do next, so what it needs comes with every page. It is small.
 */
export function filesFor(address: URL, languages: readonly string[]): FileName[] {
	const [, first, ...path] = address.pathname.split('/');
	// Without a language `/` leads to the one of the browser.
	const locale = isLocale(first) ? first : languageOf(languages);
	const search: FileName[] = ['release', 'assets-place', 'search', `seen-${locale}`];
	// Which things have a picture decides the order of the list, so the page waits for that file too.
	const list: FileName[] = path[0] === 'items' ? ['tiles', 'assets-pictures'] : [];
	const compared = readCompared(address.searchParams);
	if (path.join('/') === 'items' && !address.searchParams.has('songs')) return [...search, ...list, ...(compared.length > 0 ? ['around' as const, ...new Set(compared.map(itemFile)), `texts-${locale}` as const] : [])];
	if (['search', ''].includes(path.join('/'))) return search;
	// Beside an item stands the list that it is from, and that is where a reader goes next.
	if (path[0] === 'items' && /^\d+$/.test(path[1] ?? '')) return [...search, ...list, 'assets-models', 'assets-songs', 'around', itemFile(path[1]!), `texts-${locale}`];
	// A song is found by its name in any language.
	const songs: FileName[] = path[0] === 'items' && address.searchParams.has('songs') ? ['names', 'assets-songs'] : [];
	return [...search, ...list, ...songs, 'records', `texts-${locale}`];
}
