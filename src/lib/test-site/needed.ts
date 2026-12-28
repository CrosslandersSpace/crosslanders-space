import { isLocale } from '../contracts/locales.ts';
import type { FileName } from './files.ts';

/**
 * What a page is made from, as far as its address tells: asked for before the page itself is. A search is what most
 * readers come for or do next, so what it needs comes with every page. It is small.
 */
export function filesFor(address: URL): FileName[] {
	const [, locale, ...path] = address.pathname.split('/');
	if (!isLocale(locale)) return ['release', 'search'];
	const search: FileName[] = ['release', 'search', `seen-${locale}`];
	const results = path.join('/') === 'search' || (path.join('/') === 'items' && !address.searchParams.has('songs'));
	return results || path.join('') === '' ? search : [...search, 'records', 'names', `texts-${locale}`];
}
