import { claimWords } from '../claims.ts';
import type { ItemSystems } from '../contracts/systems.ts';
import type { Messages } from '../messages.ts';
import type { ModelFacts } from '../server/assets/shown.ts';
import { linesOf, placeOf } from './footprint.ts';

/**
 * The other ways to see a thing in 3D, in the words of the page. `same`: how much is loaded for a figure beside it,
 * null where nothing says how large it is. `cells`: they can be drawn. `lamp`: it has a switch, or it only glows.
 */
export type ModelViews = { same: string | null; cells: boolean; lamp: ModelFacts['lamp']; size: string; sizeNote: string };
export const NO_VIEWS: ModelViews = { same: null, cells: false, lamp: null, size: '', sizeNote: '' };

export function viewsOf(facts: ModelFacts, systems: ItemSystems | undefined, m: Messages): ModelViews {
	const t = m.models;
	const footprint = systems?.footprint;
	// Of what is worn nothing is said: it takes no place.
	const sizes = facts.worn ? [] : (footprint?.value?.sizes ?? []);
	const { held, cells } = placeOf(systems ?? {});
	const more = sizes.length > 1 ? t.severalCells : sizes.length > 0 && linesOf(held, sizes[0]!).length === 0 ? t.noGrid : null;
	return {
		same: facts.beside ? t.sameBytes(facts.beside) : null,
		cells: cells !== null && !facts.worn,
		lamp: facts.lamp,
		size: sizes.length === 0 ? '' : [sizes.map((s) => t.cells(s.width, s.depth, s.height)).join(' / '), claimWords(footprint!, m, true)].filter(Boolean).join(' '),
		sizeNote: sizes.length === 0 ? '' : [t.cellNote, more].filter(Boolean).join(m.systems.space)
	};
}
