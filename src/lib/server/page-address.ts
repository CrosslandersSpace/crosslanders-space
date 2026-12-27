import { isLocale } from '../contracts/locales.ts';
import { resolveView } from '../contracts/views.ts';
import { readPlace } from '../search-address.ts';

type Asked = { route: string | null; params: Partial<Record<string, string>>; url: URL };

/** Which page it is, in words of this site only: the address itself can have words of the reader. */
export function viewName({ route, params }: Asked): string {
	if (route === '/') return 'start';
	if (route === '/health') return 'health';
	if (route === null || !isLocale(params.locale)) return 'unknown';
	if (route === '/[locale]') return 'home';
	if (route === '/[locale]/search') return 'search';
	return resolveView(params.path ?? '')?.view.id ?? 'unknown';
}

export type PageAddress = {
	/** The one spelling of the address, made only from what the page reads. */
	address: string;
	/** The release that the list of the address began with. */
	release: string | null;
};
/** What a reader searches for, in either search. */
const CONDITIONS = ['q', 'category', 'method', 'type'];

/** Views that do not refuse a list they do not have: there would be no limit to the pages. */
const WITHOUT_LIST = ['G01', 'G02', 'I01V'];

/**
 * null: this page has nothing to do with kept ones. So it is for every address with something that is not
 * known here: it may be a choice that a page got later, and the kept page is one without it.
 */
export function pageAddress({ route, params, url }: Asked): PageAddress | null {
	const asked = url.searchParams;
	const place = readPlace(asked);
	if (!place || CONDITIONS.some((name) => asked.has(name))) return null;
	const { locale } = params;
	let path: string;
	const used = new URLSearchParams();
	let release: string | null = null;
	if (route === '/') path = '/';
	else if (!isLocale(locale)) return null;
	else if (route === '/[locale]') path = `/${locale}`;
	// Without a text there is only the form.
	else if (route === '/[locale]/search') path = `/${locale}/search`;
	else {
		const found = route === '/[locale]/[...path]' && resolveView(params.path ?? '');
		if (!found) return null;
		path = `/${locale}/${found.view.path}${found.entityId === null ? '' : `/${found.entityId}`}`;
		const list = asked.get('list');
		if (list !== null && !WITHOUT_LIST.includes(found.view.id)) used.set('list', list);
		if (place.page > 1) used.set('page', String(place.page));
		if (found.view.id === 'I01V' && place.release) used.set('release', (release = place.release));
	}
	const query = used.toString();
	const same = asked.size === used.size && [...used].every(([name, value]) => asked.get(name) === value);
	return url.pathname === path && same ? { address: path + (query && `?${query}`), release } : null;
}
