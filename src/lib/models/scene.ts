import type { Difference, DyePlace, Effect, Facing, Flame, FlameKind, Form, Lamp, Point, Shine, Turning } from '../contracts/assets.ts';
import type { Surface } from '../contracts/systems.ts';
import type { Acting, Face } from './acting.ts';
import type { Cells } from './footprint.ts';

/** `skin`: number of the material that has the colour of the skin. `pattern`: of those that take the pattern of the dye. */
export type ModelFile = { path: string; bytes: number; places: { place: DyePlace; material: number; dyes: string[] }[]; skin: number | null; pattern: number[];
	/** How it looks in the dark, if it lights or glows. */
	lamp?: Lamp;
	/** What of it goes round. */
	turning?: Turning;
	/** What glows by itself while it has its own colours. */
	glow?: Shine;
	effects?: PlacedEffect[];
	/** What the first view shows of it, where the whole is much larger. */
	near?: [Point, Point];
};
/** An effect by its name, and where it is, in metres in the axes of the model. */
export type PlacedEffect = { effect: string; when: Effect['when']; at: Point[] };
/** `pictures`: where they are. */
export type ShownEffect = Pick<Effect, 'parts'> & { pictures: Record<string, string> };
/** `covers`: parts of the body, for what a person wears. */
export type Model = ModelFile & { box: [Point, Point]; differs: Difference[]; covers: string[]; withHat: ModelFile | null; form: Form };
/** `shape`, `noise`: where the pictures are. */
export type ShownFlame = Omit<Flame, 'shape' | 'noise'> & { shape: string; noise: string };
/** What clothing is shown on. */
export type Person = {
	/** The pose that all clothing is made in. It is not offered. */
	rest: string;
	poses: { id: string; path: string }[];
	skins: { id: string; rgb: Point }[];
	/** For the parts where nothing is worn, the better ones first. */
	fills: Model[];
};
export type Dyed = { path: string; pattern: string | null; accent: boolean; glow?: Shine };
/** All that a person can wear, for the page of the outfits. The same for every reader. */
export type Wardrobe = { person: Person; models: Record<string, Model>; dyes: Record<string, Dyed>;
	/** Small pictures of these things, as far as they are made. */
	pictures: Record<string, string>;
};
/** What the site tells the viewer about one thing. */
export type Shown = {
	id: string;
	name: string;
	models: Model[];
	/** From where it is seen in its pictures. */
	view?: Facing;
	/** Every dye that a place can take, once. */
	dyes: Record<string, Dyed & { name: string }>;
	/** With these from the start: a dye is shown on something that takes it. */
	dyed?: Partial<Record<DyePlace, string>>;
	/** null: it is not worn. */
	person: Person | null;
	/** Of a thing that is not worn: somebody to stand beside it, so that its size can be seen. */
	beside?: Person | null;
	/** On what it is held. */
	held?: Surface | null;
	/** It is on a ceiling, also where nothing says how it is placed: a ceiling itself, for example. */
	below?: boolean;
	/** What it takes of the placement grid, if that can be drawn. */
	cells?: Cells | null;
	/** The kinds that its models have. */
	flames?: Partial<Record<FlameKind, ShownFlame>>;
	/** The effects that its models name. */
	effects?: Record<string, ShownEffect>;
	/** Where the table with the colours of the seasons is (`SeasonTable` in season.ts). */
	seasons?: string;
	/** It is a gesture: no thing, but how the figure moves. `face`: null if that of the head cannot change. */
	acting?: Acting & { face: Face | null };
};

/**
 * What is seen, as one small value: several things, each with its dyes, from one side. A thing alone is the case
 * with one entry. `turn` and `lift` in degrees, `near`: 1 shows all of it.
 */
export type Look = { things: { id: string; model: number; dyes: Partial<Record<DyePlace, string>> }[]; turn: number; lift: number; near: number; person?: { pose: string; skin: string | null } };
/** Three quarters from the front, a little from above. */
export const START = { turn: 30, lift: 18, near: 1 };
/** What is on a ceiling is seen from below. A reader can still turn it to every side. */
export const START_BELOW = { ...START, lift: -18 };
/** A person: from the height of the eyes, with a bit of room above and below. */
export const START_PERSON = { turn: 20, lift: 4, near: 0.94 };
/** What a mirror behind a person shows: the back of who is seen from the front, and the front of who is seen from behind. */
export const otherSide = (look: Look): Look => {
	const front = Math.cos(((look.turn - START_PERSON.turn) * Math.PI) / 180) >= 0;
	return { ...look, ...START_PERSON, turn: START_PERSON.turn + (front ? 180 : 0) };
};
/** As far as the pictures go: some things are seen from a little below. */
export const LIFT = { least: -30, most: 85 };
export const NEAR = { least: 0.5, most: 6 };
const between = (n: number, { least, most }: { least: number; most: number }) => Math.min(most, Math.max(least, n));

export const turned = (look: Look, { turn = 0, lift = 0, near = 1 }: { turn?: number; lift?: number; near?: number }): Look => ({
	...look,
	turn: (((look.turn + turn) % 360) + 360) % 360,
	lift: between(look.lift + lift, LIFT),
	near: between(look.near * near, NEAR)
});

/** For an address: `2.0:item.1:accent.1~30,18,1`, and of a person `~stand.skin-1`. Only what this site gives out itself is read back. */
export const writeLook = ({ things, turn, lift, near, person }: Look): string =>
	`${things.map((t) => [`${t.id}.${t.model}`, ...Object.entries(t.dyes).map(([place, dye]) => `${place}.${dye}`)].join(':')).join('_')}~${[turn, lift, near].map((n) => Math.round(n * 100) / 100).join(',')}${person ? `~${person.pose}${person.skin ? `.${person.skin}` : ''}` : ''}`;
export function readLook(text: string): Look | null {
	const [, things, view, pose, skin] = /^([\w.:-]*)~(-?[\d.]+,-?[\d.]+,[\d.]+)(?:~([a-z0-9_-]{1,40})(?:\.([a-z0-9_-]{1,40}))?)?$/.exec(text) ?? [];
	if (things === undefined || !view) return null;
	const [turn, lift, near] = view.split(',').map(Number) as [number, number, number];
	const read = (things === '' ? [] : things.split('_')).map((thing) => {
		const [first, ...dyes] = thing.split(':');
		const [, id, model] = /^(\d+)\.(\d+)$/.exec(first!) ?? [];
		const places = dyes.map((d) => /^(item|accent|part-\d+)\.(\d+)$/.exec(d));
		return id && model && places.every((p) => p) ? { id, model: Number(model), dyes: Object.fromEntries(places.map((p) => [p![1], p![2]])) as Look['things'][number]['dyes'] } : null;
	});
	if ([turn, lift, near].some((n) => !Number.isFinite(n)) || read.some((t) => !t)) return null;
	return turned({ things: read as Look['things'], turn, lift, near, ...(pose && { person: { pose, skin: skin ?? null } }) }, {});
}
