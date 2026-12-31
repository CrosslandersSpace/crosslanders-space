import { languageOf } from '../browser-language.ts';
import { isLocale } from '../contracts/locales.ts';
import { readCompared } from '../compare-address.ts';
import type { FileName } from './files.ts';
import type { GuideFile } from './guide.ts';
import { itemFile, ownFile, questFile, textGroup, wordsFile } from './names.ts';

type Ahead = readonly ('around' | GuideFile)[];
/** The lists of the guide, and the page of one of their things. The quests are cut by their number. */
const GUIDE: Record<string, { list: Ahead; one?: Ahead }> = {
	quests: { list: ['quest-outline'], one: ['around', 'counts'] },
	tasks: { list: ['outline-errands', 'errands'], one: ['around', 'counts'] },
	people: { list: ['outline-people', 'around'], one: ['kind-character', 'levels', 'around', 'quests-friends', 'openings', 'counts'] },
	economy: { list: ['outline-goods', 'outline-sales', 'outline-shops', 'shops'] },
	crafting: { list: ['counts', 'outline-recipes', 'kind-recipe'], one: ['counts', 'outline-recipes', 'kind-recipe', 'around', 'levels'] },
	living: { list: ['counts', 'around', 'levels'] },
	guild: { list: ['counts', 'around', 'levels'] },
	activities: { list: ['counts', 'outline-events', 'around', 'levels'], one: ['counts', 'outline-events', 'outline-tournaments', 'around', 'levels', 'kind-tournament', 'kind-shared_goal', 'kind-bounty'] },
	explore: { list: ['counts', 'outline-landmarks', 'kind-landmark', 'around', 'system-mount'] },
	social: { list: ['counts', 'outline-emotes', 'system-emote', 'around'] },
	help: { list: ['counts', 'outline-tutorials', 'kind-tutorial', 'around'] },
	world: { list: ['around', 'levels', 'kind-character'] },
	news: { list: ['counts', 'kind-announcement', 'around'] }
};
/** These show names only. */
const ONLY_NAMES = ['quests', 'people'];

/**
 * What a page is made from, as far as its address tells: asked for before the page itself is. A search is what most
 * readers come for or do next, so what it needs comes with every page. It is small.
 */
export function filesFor(address: URL, languages: readonly string[]): FileName[] {
	const first = address.pathname.split('/')[1];
	const words = wordsFile(isLocale(first) ? first : languageOf(languages));
	return [...(words ? [words] : []), ...dataFor(address, languages)];
}
function dataFor(address: URL, languages: readonly string[]): FileName[] {
	const [, first, ...path] = address.pathname.split('/');
	// Without a language `/` leads to the one of the browser.
	const locale = isLocale(first) ? first : languageOf(languages);
	const search: FileName[] = ['release', 'assets-place', 'search', `seen-${locale}`];
	/** All about a thing: laid beside it, or as its page. */
	const thing = path[0] === 'book' && /^\d+$/.test(path[2] ?? '') && path[1] !== 'look' ? path[2]! : null;
	if (path[0] === 'book') return ['release', 'assets-pictures', 'book', `book-${locale}`, ...(path[1] === 'look' ? [...search, 'assets-models' as const] : path[1] === 'dyes' ? ['assets-dyes' as const] : path[1] === 'music' ? ['assets-songs' as const] : []), ...(thing === null ? [] : [...search, 'tiles' as const, 'around' as const, itemFile(thing), `said-${locale}` as const, ownFile(locale, textGroup({ type: 'item', id: thing })!)])];
	// Which things have a picture decides the order of the list, so the page waits for that file too.
	const list: FileName[] = path[0] === 'items' ? ['tiles', 'assets-pictures'] : [];
	const ownOf = (type: 'item' | 'quest', id: string) => ownFile(locale, textGroup({ type, id })!);
	const compared = readCompared(address.searchParams);
	if (path.join('/') === 'items' && !address.searchParams.has('songs')) return [...search, ...list, ...(compared.length > 0 ? ['around' as const, ...new Set(compared.map(itemFile)), `said-${locale}` as const, ...new Set(compared.map((id) => ownOf('item', id)))] : [])];
	// The home shows no name of a thing. What a search needs comes when it is there.
	if (path.join('/') === '') return ['release', 'assets-place'];
	if (path.join('/') === 'search') return search;
	// Beside an item stands the list that it is from, and that is where a reader goes next.
	if (path[0] === 'items' && /^\d+$/.test(path[1] ?? '')) return [...search, ...list, 'assets-models', 'assets-songs', 'around', itemFile(path[1]!), `said-${locale}`, ownOf('item', path[1]!)];
	const [section, place = '', id] = path;
	const guided = section === 'guide' ? GUIDE[place] : undefined;
	if (guided) {
		if (!/^\d+$/.test(id ?? '')) return [...search, ...guided.list, ...(ONLY_NAMES.includes(place) ? [] : [`said-${locale}` as const])];
		const quest: FileName[] = place === 'quests' || place === 'tasks' ? [questFile(id!), ownOf('quest', id!)] : [];
		return [...search, ...(guided.one ?? guided.list), ...quest, `said-${locale}`];
	}
	if (section === 'items' && address.searchParams.has('songs')) return [...search, ...list, 'assets-songs', 'songs', `said-${locale}`];
	if (section === 'items') return [...search, ...list, 'around', 'kind-collection', `said-${locale}`];
	// What is not foreseen asks for itself, when it is made.
	return [...search, `said-${locale}`];
}
