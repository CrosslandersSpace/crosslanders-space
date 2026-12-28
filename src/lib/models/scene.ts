import type { Difference, DyePlace, Point } from '../contracts/assets.ts';

/** What the site tells the viewer about one thing. */
export type Shown = {
	id: string;
	name: string;
	models: { path: string; bytes: number; box: [Point, Point]; differs: Difference[]; places: { place: DyePlace; material: number; dyes: string[] }[] }[];
	/** Every dye that a place can take, once. */
	dyes: Record<string, { name: string; path: string }>;
};

/**
 * What is seen, as one small value: several things, each with its dyes, from one side. A thing alone is the case
 * with one entry. `turn` and `lift` in degrees, `near`: 1 shows all of it.
 */
export type Look = { things: { id: string; model: number; dyes: Partial<Record<DyePlace, string>> }[]; turn: number; lift: number; near: number };
/** Three quarters from the front, a little from above. */
export const START = { turn: 30, lift: 18, near: 1 };
export const LIFT = { least: -20, most: 85 };
export const NEAR = { least: 0.5, most: 6 };
const between = (n: number, { least, most }: { least: number; most: number }) => Math.min(most, Math.max(least, n));

export const turned = (look: Look, { turn = 0, lift = 0, near = 1 }: { turn?: number; lift?: number; near?: number }): Look => ({
	...look,
	turn: (((look.turn + turn) % 360) + 360) % 360,
	lift: between(look.lift + lift, LIFT),
	near: between(look.near * near, NEAR)
});

/** For an address: `2.0:item-1:accent-1~30.18.1`. Only what this site gives out itself is read back. */
export const writeLook = ({ things, turn, lift, near }: Look): string =>
	`${things.map((t) => [`${t.id}.${t.model}`, ...Object.entries(t.dyes).map(([place, dye]) => `${place}.${dye}`)].join(':')).join('_')}~${[turn, lift, near].map((n) => Math.round(n * 100) / 100).join(',')}`;
export function readLook(text: string): Look | null {
	const [, things, view] = /^([\w.:-]+)~(-?[\d.]+,-?[\d.]+,[\d.]+)$/.exec(text) ?? [];
	if (!things || !view) return null;
	const [turn, lift, near] = view.split(',').map(Number) as [number, number, number];
	const read = things.split('_').map((thing) => {
		const [first, ...dyes] = thing.split(':');
		const [, id, model] = /^(\d+)\.(\d+)$/.exec(first!) ?? [];
		const places = dyes.map((d) => /^(item|accent|part-\d+)\.(\d+)$/.exec(d));
		return id && model && places.every((p) => p) ? { id, model: Number(model), dyes: Object.fromEntries(places.map((p) => [p![1], p![2]])) as Look['things'][number]['dyes'] } : null;
	});
	if ([turn, lift, near].some((n) => !Number.isFinite(n)) || read.some((t) => !t)) return null;
	return turned({ things: read as Look['things'], turn, lift, near }, {});
}
