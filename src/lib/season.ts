/** The seasons of the game in their order: the year has six, and some of them are graded alike. */
export const SEASON_NAMES = ['spring', 'summer', 'autumn', 'early_winter', 'winter', 'late_winter'] as const;
export type SeasonName = (typeof SEASON_NAMES)[number];
const isSeason = (v: unknown): v is SeasonName => (SEASON_NAMES as readonly unknown[]).includes(v);

/** From midnight UTC of this day on, until the next one begins. So there is no day without a season. */
export type Calendar = readonly { from: string; season: SeasonName }[];
/**
 * The one setting: which season the game has when. The lists take its pictures, and the 3D view its colours. Only what was
 * seen in the game is in here. When the next one begins is not known, and until somebody writes it here the last one goes on.
 */
export const CALENDAR: Calendar = [{ from: '2026-12-29', season: 'winter' }];
/** null: nothing is wrong with it. */
export function problemOfCalendar(calendar: Calendar): string | null {
	if (calendar.length === 0) return 'the calendar is empty';
	for (const [i, { from, season }] of calendar.entries()) {
		const time = /^\d{4}-\d\d-\d\d$/.test(from) ? Date.parse(from) : NaN;
		if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== from) return `${from} is no day`;
		if (!isSeason(season)) return `${String(season)} is no season`;
		if (i > 0 && from <= calendar[i - 1]!.from) return `${from} does not come after ${calendar[i - 1]!.from}`;
	}
	return null;
}
/** Before the first day it is the first season. */
export function seasonAt(time: number | Date, calendar: Calendar = CALENDAR): SeasonName {
	const problem = problemOfCalendar(calendar);
	if (problem) throw new Error(problem);
	return (calendar.findLast(({ from }) => Date.parse(from) <= Number(time)) ?? calendar[0]!).season;
}
/** What the page says that it was made for (`data-season`), so that its lists and its 3D view never differ. Without a page: today's. */
export function seasonOfPage(): SeasonName {
	const told = globalThis.document?.documentElement.dataset['season'];
	return isSeason(told) ? told : seasonAt(Date.now());
}

type Three = readonly [number, number, number];
/** How the colours of middle brightness are graded: READ from the settings of the day of each season. */
export type Grade = { saturation: Three; gamma: Three; gain: Three };
const times = (by: number, c: Three): Three => [c[0] * by, c[1] * by, c[2] * by];
const ONE: Three = [1, 1, 1];
const early: Grade = { saturation: times(1.07, ONE), gamma: ONE, gain: [1.2, 1.0978, 1.0543] };
const late: Grade = { saturation: times(1.3, ONE), gamma: [0.8894, 0.9092, 0.95], gain: times(0.83, [1.3572, 1.4654, 1.56]) };
export const GRADES: Record<SeasonName, Grade> = {
	spring: { saturation: times(1.05, [1.15, 1.1498, 1.1498]), gamma: ONE, gain: times(1.53, [0.66, 0.6402, 0.76]) },
	summer: { saturation: [1.4, 0.8593, 1.12], gamma: ONE, gain: times(1.53, [0.66, 0.6402, 0.76]) },
	autumn: early,
	early_winter: early,
	winter: late,
	late_winter: late
};

/** A file of the makers: what has a colour of its own in each season, by a name that only the models use. Linear. */
export type SeasonTable = { seasons: Record<SeasonName, Grade>; colours: Record<string, Record<SeasonName, Three>> };
/**
 * What a material tells of it (glTF `extras.season`). `colour`: the one in the place of its own. The other names are lists in
 * `extras.own.values` that are replaced. With `weights`, a texture of plain numbers, its three `colours` are mixed by that.
 */
export type Seasonal = { colour?: string; weights?: number } & { [list: string]: string | number | string[] | undefined };
/** The names of the colours that it asks for. */
export const coloursIn = (told: Seasonal): string[] => Object.values(told).flatMap((v) => (typeof v === 'number' || v === undefined ? [] : v));

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isThree = (v: unknown): v is Three => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && n >= 0 && n <= 10);
/** All six seasons, and no other. */
const isYear = (v: unknown, right: (one: unknown, name: SeasonName) => boolean) => isRaw(v) && Object.keys(v).length === SEASON_NAMES.length && SEASON_NAMES.every((name) => right(v[name], name));
/** The grades are in this file too, and have to be the same there. */
const isGrade = (v: unknown, name: SeasonName) => isRaw(v) && (['saturation', 'gamma', 'gain'] as const).every((of) => { const own = v[of]; return isThree(own) && own.every((n, i) => Math.abs(n - GRADES[name][of][i]!) < 0.001); });
export const isSeasonTable = (v: unknown): v is SeasonTable =>
	isRaw(v) && isYear(v.seasons, isGrade) && isRaw(v.colours) && Object.entries(v.colours).every(([name, year]) => /^[a-z][a-z0-9]{0,9}$/.test(name) && isYear(year, isThree));

/**
 * Of pictures of the same form (`formOf`), those made for this season if there are some, and else those of every season. `lost`:
 * forms that have pictures only for other seasons.
 */
export function inSeason<T>(all: T[], formOf: (one: T) => string, seasonOf: (one: T) => SeasonName | undefined, now: SeasonName): { kept: T[]; lost: string[] } {
	const lost: string[] = [];
	const taken = new Set([...Map.groupBy(all, formOf)].flatMap(([form, some]) => {
		const own = some.filter((one) => seasonOf(one) === now);
		const any = own.length > 0 ? own : some.filter((one) => seasonOf(one) === undefined);
		if (any.length === 0) lost.push(form);
		return any;
	}));
	return { kept: all.filter((one) => taken.has(one)), lost };
}
