import type { GuideSubject } from '../contracts/articles.ts';
import type { ViewId } from '../contracts/views.ts';
import { OPENINGS } from '../quest-address.ts';

/** Pages that this site no longer has: the map of the quests and the path through the first ones. */
const GONE = ['next', 'path', 'beside', 'waiting', 'more', 'places'];
/** Questions and places of the guide before it had its subjects. */
const NOW: Record<string, GuideSubject> = {
	...{ daily: 'renewal', storm: 'wilds', energy: 'money', recipes: 'crafting', furniture: 'home', residents: 'friendship', chat: 'together' },
	...{ first_house: 'home', practice: 'wilds', arrival: 'gathering', village: 'friendship', wilderness: 'wilds', station: 'together', ways_to_play: 'renewal' }
};

/** Lists beside that of the merchants, which still have pages. */
const LISTS = ['goods', 'currencies', 'sales'];

/** Where an address leads that somebody has kept, after the language. null: it is no old one. */
export function newAddress(view: ViewId, asked: URLSearchParams): string | null {
	// The list of the merchants had pages. The end of such an address, `#shop-<n>`, names a merchant in the list of all.
	if (view === 'G06' && asked.has('page') && !LISTS.includes(asked.get('list') ?? '')) {
		const left = new URLSearchParams(asked);
		left.delete('page');
		return `guide/economy${left.size > 0 ? `?${left}` : ''}`;
	}
	// Other lists came first here, and those had pages and choices.
	const first = view === 'G11' ? 'landmarks' : view === 'G13' ? 'tutorials' : null;
	if (first && !asked.has('list') && ['page', 'q', 'kind', 'by'].some((k) => asked.has(k))) return `guide/${view === 'G11' ? 'explore' : 'help'}?${new URLSearchParams([['list', first], ...asked])}`;
	if (view === 'G02') return asked.has('map') ? 'guide/quests' : null;
	if (view !== 'G01') return null;
	const show = asked.get('show');
	if (show === 'open') return `guide/quests${OPENINGS}`;
	const old = asked.get('ask') ?? asked.get('place') ?? '';
	if (Object.hasOwn(NOW, old)) return `guide/start?ask=${NOW[old]}`;
	return asked.has('after') || (show !== null && GONE.includes(show)) ? 'guide/start' : null;
}
