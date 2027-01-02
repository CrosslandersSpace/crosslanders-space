import { type AssetIndex, formOfPicture } from '../../contracts/assets.ts';
import { type Calendar, CALENDAR, inSeason, seasonAt, type SeasonName } from '../../season.ts';
import type { AssetSource } from './source.ts';

type Pictures = AssetIndex['pictures'];
/** The index stays for many pages, and choosing looks at thousands of lines. */
const chosen = new WeakMap<Pictures, Map<SeasonName, Pictures>>();
function picturesIn(all: Pictures, season: SeasonName): Pictures {
	const known = chosen.get(all) ?? new Map<SeasonName, Pictures>();
	chosen.set(all, known);
	const own = known.get(season) ?? Object.fromEntries(Object.entries(all).flatMap(([key, lines]) => {
		const { kept } = inSeason(lines, formOfPicture, (l) => l.season, season);
		return kept.length > 0 ? [[key, kept]] : [];
	}));
	known.set(season, own);
	return own;
}

/**
 * Decides once for a page which season it shows. Its lists take their pictures from these `assets`, and the page says the
 * season to its 3D view (`data-season`). A site that was made for one season keeps it, whatever day it is.
 */
export async function forPage(assets: AssetSource, time: number | Date, calendar: Calendar = CALENDAR): Promise<{ season: SeasonName; assets: AssetSource }> {
	// Without the index the page has no pictures either, and says so itself.
	const only = await assets.index('only').then((index) => index.only, () => null);
	const season = only ?? seasonAt(time, calendar);
	if (only) return { season, assets };
	const index: AssetSource['index'] = async (...parts) => {
		const all = await assets.index(...parts);
		return 'pictures' in all ? { ...all, pictures: picturesIn((all as Pick<AssetIndex, 'pictures'>).pictures, season) } : all;
	};
	return { season, assets: { sample: assets.sample, index, file: (...asked) => assets.file(...asked) } };
}
