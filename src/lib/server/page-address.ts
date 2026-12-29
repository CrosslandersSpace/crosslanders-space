import { isLocale } from '../contracts/locales.ts';
import { resolveView, type ViewId } from '../contracts/views.ts';
import { readPlace } from '../search-address.ts';

type Asked = { route: string | null; params: Partial<Record<string, string>>; url: URL };

/** Which page it is, in words of this site only: the address itself can have words of the reader. */
export function viewName({ route, params }: Asked): string {
	if (route === '/') return 'start';
	if (route === '/health') return 'health';
	if (route === null || !isLocale(params.locale)) return 'unknown';
	if (route === '/[locale]') return 'home';
	if (route === '/[locale]/search') return 'search';
	if (route === '/[locale]/rights') return 'rights';
	if (route === '/[locale]/about') return 'about';
	if (route === '/[locale]/dialogue/[quest]') return 'dialogue';
	if (route === '/[locale]/names') return 'names';
	if (route === '/[locale]/found') return 'found';
	if (route === '/[locale]/pieces') return 'pieces';
	if (route === '/[locale]/models/[id]') return 'model';
	if (route === '/[locale]/songs/[id]') return 'song';
	if (route === '/[locale]/shelf/[place]') return 'shelf';
	if (route === '/[locale]/card/[id]') return 'card';
	if (route === '/[locale]/dyes/[id]') return 'dyes';
	return resolveView(params.path ?? '')?.view.id ?? 'unknown';
}

export type PageAddress = {
	/** The one spelling of the address, made only from what the page reads. */
	address: string;
	/** The release that the list of the address began with. */
	release: string | null;
	/** The page is of a view with articles. */
	articles: boolean;
};
/** What a reader searches for, in either search. */
const CONDITIONS = ['q', 'category', 'method', 'side', 'dye', 'order', 'type'];

/**
 * The choices of a view that a kept page can be of. Only those where a wrong value is a page that is not
 * there: otherwise there would be no limit to the pages. Left out on purpose are `from`, which can have a
 * search in it, and the conditions of the lists, which ignore a value they do not know.
 */
const CHOICES: Partial<Record<ViewId, string[]>> = {
	G01: ['place', 'after', 'ask', 'show'],
	G02: [],
	// The step says how much of the story is told.
	G14: ['article', 'step', 'story', 'part', 'ask', 'show'],
	I01V: [],
	C01: ['ask', 'topic', 'show']
};

/** The views that show articles. A page of another one that reads any is not kept, unless they are part of the build. */
const WITH_ARTICLES: ViewId[] = ['G01', 'G14', 'C01'];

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
	let articles = false;
	if (!isLocale(locale)) return null;
	else if (route === '/[locale]') path = `/${locale}`;
	else if (route === '/[locale]/rights') path = `/${locale}/rights`;
	else if (route === '/[locale]/about') path = `/${locale}/about`;
	else if (route === '/[locale]/dialogue/[quest]') {
		if (!/^[1-9]\d{0,17}$/.test(params.quest ?? '') || place.page > 1) return null;
		path = `/${locale}/dialogue/${params.quest}`;
		const open = asked.get('open');
		if (open !== null) used.set('open', open);
	}
	// Without a text there is only the form.
	else if (route === '/[locale]/search') path = `/${locale}/search`;
	else {
		const found = route === '/[locale]/[...path]' && resolveView(params.path ?? '');
		if (!found) return null;
		path = `/${locale}/${found.view.path}${found.entityId === null ? '' : `/${found.entityId}`}`;
		articles = WITH_ARTICLES.includes(found.view.id);
		for (const name of CHOICES[found.view.id] ?? ['list']) {
			const chosen = asked.get(name);
			if (chosen !== null) used.set(name, chosen);
		}
		if (place.page > 1) used.set('page', String(place.page));
		if (found.view.id === 'I01V' && place.release) used.set('release', (release = place.release));
	}
	const query = used.toString();
	const same = asked.size === used.size && [...used].every(([name, value]) => asked.get(name) === value);
	return url.pathname === path && same ? { address: path + (query && `?${query}`), release, articles } : null;
}
