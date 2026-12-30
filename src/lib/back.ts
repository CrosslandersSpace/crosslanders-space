import { resolveView, viewById, type View } from './contracts/views.ts';
import type { Locale } from './contracts/locales.ts';
import { said } from './languages/plaza.ts';
import type { Messages } from './messages.ts';

/*
 * The way back from a page to the list that led to it. The list is named in the address (`from`), because
 * pages have no script and remember nothing. It only ever leads to a list of this site.
 */

const NAMES = ['list', 'q', 'by', 'kind', 'category', 'method', 'side', 'dye', 'order', 'type', 'page', 'release', 'giver', 'linked', 'goal', 'unlock', 'opens', 'songs'];
const MAX = 1000;
export type Back = { path: string; query: string; view: View | null };

/** `path`: without a language. Nothing if the list is as it is without any condition. */
export const backTo = (path: string, query: string) => (query ? path + query : '');
/** Behind an address that has no query of its own. */
export const withBack = (href: string, back: string) => (back ? `${href}?${new URLSearchParams({ from: back })}` : href);

/** null: the address names no list of this site. */
export function readBack(params: Pick<URLSearchParams, 'get'>): Back | null {
	const from = params.get('from') ?? '';
	const cut = from.indexOf('?');
	if (cut < 0 || from.length > MAX) return null;
	const path = from.slice(0, cut);
	const found = resolveView(path);
	if (path !== 'search' && (!found || found.entityId !== null)) return null;
	const kept = new URLSearchParams();
	for (const [name, value] of new URLSearchParams(from.slice(cut + 1))) if (NAMES.includes(name)) kept.append(name, value);
	const query = kept.toString();
	return { path, query: query && `?${query}`, view: found?.view ?? null };
}

/** The list that a page of an entity belongs to, for a reader who came from elsewhere. */
export const listOf = (view: View): View => (view.id === 'G03' ? viewById('G02') : view.id === 'I02V' ? viewById('I01V') : view);
export const backHref = ({ path, query }: Pick<Back, 'path' | 'query'>, locale: Locale) => `/${locale}/${path}${query}`;

/** The link to the list: as the reader left it, or the whole list for one who came from elsewhere. */
export function wayBack(from: Back | null, view: View, page: { locale: Locale; m: Messages }): { href: string; words: string } {
	const list = listOf(view);
	const title = (v: View) => said(v.title, page.locale);
	return { href: backHref(from ?? { path: list.path, query: '' }, page.locale), words: from ? page.m.filter.back(from.view ? title(from.view) : page.m.search.site) : page.m.filter.toList(title(list)) };
}
