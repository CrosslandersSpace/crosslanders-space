import { claimWords } from '../claims.ts';
import type { ItemSystems } from '../contracts/systems.ts';
import type { Messages } from '../messages.ts';
import type { ModelFacts } from '../server/assets/shown.ts';
import { linesOf, placeOf } from './footprint.ts';

/**
 * The other ways to see a thing in 3D, in the words of the page. `same`: a figure can stand beside it: something says how large it is. `cells`: they can be drawn. `lamp`: it has a switch, or it only glows.
 */
export type ModelViews = { same: boolean; cells: boolean; lamp: ModelFacts['lamp']; size: string; sizeNote: string; /** What of a movement is missing, in one sentence. */ lacks: string };
export const NO_VIEWS: ModelViews = { same: false, cells: false, lamp: null, size: '', sizeNote: '', lacks: '' };

export function viewsOf(facts: ModelFacts, systems: ItemSystems | undefined, m: Messages): ModelViews {
	const t = m.models;
	const footprint = systems?.footprint;
	// Of what is worn nothing is said: it takes no place.
	const sizes = facts.worn ? [] : (footprint?.value?.sizes ?? []);
	const { held, cells } = placeOf(systems ?? {});
	const more = sizes.length > 1 ? t.severalCells : sizes.length > 0 && linesOf(held, sizes[0]!).length === 0 ? t.noGrid : null;
	const said = sizes.map((s) => t.cells(s.width, s.depth, s.height)).join(' / ');
	const size = said && footprint!.state !== 'confirmed_source' ? t.likely(said) : said;
	return {
		same: Boolean(facts.beside),
		cells: cells !== null && !facts.worn,
		lamp: facts.lamp,
		size,
		lacks: facts.acting && facts.acting.lacks.length > 0 ? t.lacking(facts.acting.lacks.map((l) => t.lacks[l])) : '',
		sizeNote: sizes.length === 0 ? '' : [`${size}${m.records.stop}`.trim(), claimWords(footprint!, m, true), t.cellNote, more].filter(Boolean).join(m.systems.space)
	};
}
