import type { ViewId } from '../contracts/views.ts';
import { OPENINGS } from '../quest-address.ts';

/** Pages that this site no longer has: the map of the quests and the path through the first ones. */
const GONE = ['next', 'path', 'beside', 'waiting', 'more'];

/** Where an address leads that somebody has kept, after the language. null: it is no old one. */
export function newAddress(view: ViewId, asked: URLSearchParams): string | null {
	if (view === 'G02') return asked.has('map') ? 'guide/quests' : null;
	if (view !== 'G01') return null;
	const show = asked.get('show');
	if (show === 'open') return `guide/quests${OPENINGS}`;
	return asked.has('after') || (show !== null && GONE.includes(show)) ? 'guide/start' : null;
}
