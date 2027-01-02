import { SEASON_NAMES, type SeasonName } from '../season.ts';
import { LIFT } from '../models/scene.ts';
import { SONG_PARTS, type SongPart } from './songs.ts';
import type { EntityRef } from './web.ts';

/**
 * Files made from the game for this site: pictures, models and sounds. A file is named by its content, so it never
 * changes. The makers write one line for each into `assets.jsonl`; the pages read an index that is made from it.
 */
export const DIFFERENCES = ['surface_marks', 'pattern', 'foliage_texture', 'metal', 'glow', 'glass', 'water', 'movement', 'season_colour', 'marking_colour', 'pattern_place', 'light'] as const;
/** Of a plant in a pot. Of these only a grown one has a `rarity`; other things have it alone. */
export const STAGES = ['sprout', 'young', 'growing', 'grown', 'young_dry', 'dry'] as const;
export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'] as const;
/** Above them all: a rare find that looks like no other of its kind, and never like the thing in general. */
export const LUNKER = 'lunker';
export type Form = { stage: (typeof STAGES)[number] | null; rarity: (typeof RARITIES)[number] | typeof LUNKER | null };
/** In what a model is known to look other than in the game. */
export type Difference = (typeof DIFFERENCES)[number];
export type Point = [x: number, y: number, z: number];
/** A place that a dye colours. `item`: all of it. `accent`: the second one. `part-N`: a raw number of the game files. */
export type DyePlace = 'item' | 'accent' | `part-${number}`;

/** What of a strip glows by itself, by day and in the dark: these columns are so many times as bright. */
export type Shine = { slots: number[]; times: number };

type File = { about: EntityRef; file: string; bytes: number };
export type ModelLine = File & {
	use: 'model';
	media: 'model/gltf-binary';
	triangles: number;
	/** Metres, Y up, the front to +Z. */
	box: [least: Point, most: Point];
	/** That of the thing itself, without what goes on far beyond it. */
	own_box?: [Point, Point];
	/** `material`: its number in the model. Its strip of colours is replaced. */
	dye: { place: DyePlace; material: number }[];
	/** The name of the skeleton that it is made for, for what a person wears. */
	skeleton: string | null;
	differs: Difference[];
	/** By its own colours. A dye replaces them, and this with them. */
	glow?: Shine;
	/** What it is on in the game, if not on the ground: `ceiling`, `wall` ... */
	on?: string;
	/** Of what a person wears, with the rest below. */
	slot?: string;
	/** Parts of the body that it stands for. Two with a common part exclude each other. */
	covers?: string[];
	/** Not seen in the game but read from the files. */
	covers_state?: 'inferred' | 'confirmed_source';
	/** Of hair: what stands for it under a hat. */
	with_hat?: Pick<ModelLine, 'file' | 'bytes' | 'triangles' | 'dye' | 'skin'>;
	/** Worn at the start. */
	default?: boolean;
	/** Number of the material that is bare skin. */
	skin?: number | null;
	/** Of a head: number of the layer that a `MarkingLine` replaces. */
	marking?: number;
	/** Numbers of the materials that take the pattern of the dye instead of its strip. */
	pattern?: number[];
	/** Other forms of the same thing: 2, 3 … The one without a number is the thing itself. */
	variant?: number;
	stage?: NonNullable<Form['stage']>;
	rarity?: NonNullable<Form['rarity']>;
	state?: 'made';
};
/** Why a thing has no model. */
export type NoModelLine = { about: EntityRef; use: 'no_model'; reason: string };
/** A part of the figure that wears things: no thing of the release, without a name and a page. */
type OfFigure = { type: 'avatar'; id: string };
/** The joints of a person in one pose. `about.id` names it. */
export type PoseLine = Omit<File, 'about'> & { about: OfFigure; use: 'pose'; media: 'model/gltf-binary' };
/** A colour of skin, linear. It has no file. */
export type SkinLine = { about: OfFigure; use: 'skin'; rgb: Point };
export type DyeLine = File & { use: 'dye'; media: 'image/png'; width: number; height: number;
	pattern?: { file: string; bytes: number };
	/** It has a second colour, which is not in the strip. */
	accent?: boolean;
	/** What it is made for, in a word of the makers. */
	for?: string;
	/** Where the pattern glows is in its own picture: alpha 255 does not, 128 is `times` as bright. */
	glow?: Shine;
};
export type SoundLine = File & { use: 'audio'; media: 'audio/mpeg' | 'audio/mp4' | 'audio/ogg'; seconds: number };
/** With the form that it shows, as at a model. */
export type PictureLine = File & Pick<ModelLine, 'variant' | 'stage' | 'rarity'> & { use: 'picture'; media: 'image/webp' | 'image/png'; width: number; height: number; /** Made for this one alone. Without it: for all that have none of their own. */ season?: SeasonName };
/** What a page needs of it. */
/** Pictures of one thing that only differ in their size, or in the season. */
export const formOfPicture = ({ variant, stage, rarity }: Pick<PictureLine, 'variant' | 'stage' | 'rarity'>): string => [variant ?? 1, stage, rarity].filter(Boolean).join(' ');
export type ShownPicture = Omit<PictureLine, 'bytes'>;
/** The notes of a song. The player makes the sound of them in the browser. */
export type ScoreLine = File & { use: 'score'; media: 'application/json'; seconds: number };
/** The sounds of an instrument in one file. How it is read is in the file of its `instrument` line. */
export type SoundsLine = File & { use: 'sounds'; media: 'audio/mp4'; seconds: number };
/** How an instrument sounds: `Instrument` in songs.ts. */
export type InstrumentLine = File & {
	use: 'instrument';
	media: 'application/json';
	/** It is for the rhythm. */
	beat: boolean;
	/** The parts that it plays unless the reader chooses. */
	first: SongPart[];
	/** All but the first are only for songs with `tone`. */
	sounds: { file: string; bytes: number }[];
};
export type SongLine = ScoreLine | SoundsLine | InstrumentLine;
export type AssetLine = ModelLine | DyeLine | SoundLine | PictureLine | SongLine;
/** A layer for the face, in the place of `ModelLine.marking`. */
export type MarkingLine = Omit<File, 'about'> & { about: OfFigure; use: 'marking'; media: 'image/png'; width: number; height: number };
/** Of the front page: `scenery` is a pack of all its models as they are seen from afar, `detail` one of what is seen from near or later, `still` a picture of the view that it names. */
export type WaystationLine = Omit<File, 'about'> & { about: { type: 'waystation'; id: string } } & (
		| { use: 'scenery' | 'detail'; media: 'application/gzip' }
		| { use: 'still'; media: 'image/webp'; width: number; height: number }
	);
/** A sign of the interface, as a mask: what of it is not clear is drawn in the colour of the words. */
export type SignLine = Omit<File, 'about'> & { about: { type: 'sign'; id: string }; use: 'sign'; media: 'image/webp'; width: number; height: number };
export const FLAMES = ['candle', 'fire'] as const;
export type FlameKind = (typeof FLAMES)[number];
/** How a model looks in the dark. `glow`: the column `slot` of the strip of a material is so many times as bright, on and off. */
export type Lamp = {
	/** The reader of the game can turn it on and off. Another one always glows, and lights nothing. */
	switch: boolean;
	/** Seconds that this takes. */
	fade: number | null;
	glow: { material: number; slot: number; on: number; off: number }[];
	/** In metres in the axes of the model: colour × strength × (1 − (distance / radius)²) ^ exponent. `gloss`: how strong the spot on what shines is, beside that; 1 if nothing is said. `waves`: how its brightness comes and goes, each a part of it and radians a second, one times the other. */
	lights: { at: Point; colour: Point; strength: number; radius: number; exponent: number; gloss?: number; waves?: [much: number, often: number][] }[];
	flames: { kind: FlameKind; at: Point }[];
	placed?: PlacedLight[];
};
/**
 * A light that the thing itself has, which gets weaker as light does: colour × strength / (distance² + 0.0001) ×
 * max(0, 1 − (distance / radius)⁴)². A `spot` shines along its `direction`, fully up to `inner` degrees from it and not at all
 * beyond `outer`. `on`: how it gets there in the first seconds after it is switched on, by keys of a second and a value.
 */
export type PlacedLight = { at: Point; colour: Point; strength: number; radius: number; spot?: { direction: Point; inner: number; outer: number }; on?: { strength: [second: number, value: number][]; colour: [second: number, value: Point][] } };
/** It has no file: `model` is the one that it belongs to. */
export type LampLine = Omit<Lamp, 'lights' | 'flames' | 'placed'> & Partial<Pick<Lamp, 'lights' | 'flames' | 'placed'>> & { about: EntityRef; use: 'light'; model: string };
/** Parts of a model that go round `axis` through `at`, `speed` times a second. Triangles of a primitive: from the first number up to, but without, the second. */
export type Turning = { axis: Point; at: Point; speed: number; parts: Spans; swing?: Swinging };
type Spans = { primitive: number; triangles: [from: number, to: number][] }[];
/**
 * Parts that swing to and fro about an axis of their own: `arc` is the farthest, in parts of a whole turn, `often` how fast the
 * angle of the wave grows (radians a second), `uneven` a second, faster wave on top. What swings and goes round as well:
 * `inside` says that the swing comes first and the turn after it.
 */
export type Swinging = { axis: Point; at: Point; arc: number; often: number; uneven?: number; inside: boolean; parts: Spans };
/** It has no file either. */
export type TurnLine = Turning & { about: EntityRef; use: 'turn'; model: string };
/** From where a thing is seen in its pictures, in degrees around it and above it: its 3D view begins there too. 0 and 0: straight from the front. */
export type Facing = { turn: number; lift: number };
/** One for a thing with all its forms. */
export type ViewLine = Facing & { about: EntityRef; use: 'view' };
type FlameFile = { file: string; media: 'image/webp'; bytes: number };
/** How a flame is drawn: `bands` by how much of it is left, from the inside, with sRGB colours. Its parts are times the colour at the top and at the bottom. */
export type Flame = {
	shape: FlameFile;
	noise: FlameFile;
	bands: { to: number; rgba: [number, number, number, number] }[];
	top: Point;
	bottom: Point;
	noise_scale: number;
	erode: number;
	speed: number;
	/** Metres. It stands on its point. */
	size: [width: number, height: number];
};
export type FlameLine = Flame & { about: { type: 'effect'; id: string }; use: 'flame'; kind: FlameKind; stands_on_point: true };
/** The pictures that each kind of particle is drawn with. */
export const PICTURES_OF = { flame: ['flame', 'noise', 'gradient'], candle: ['flame', 'noise', 'gradient'], glow: ['glow'], flare: ['flare'], ring: ['ring'], flash: ['flash'], sparkle: ['sparkle'], wisp: ['wisp', 'bubbles'], smoke: ['noise', 'noise_slopes', 'puff', 'glow'], thin_smoke: ['noise', 'noise_slopes', 'puff', 'glow'], streak: ['drop'], trail: ['circle'], dust: ['dust', 'dust_slopes'] } as const;
export type Look = keyof typeof PICTURES_OF;
/** Evenly spread values between two parts of a life. Beyond them the first and the last one hold. */
export type Curve = { from: number; to: number; values: number[] };
/** `at`: all at that second, once. `every`: again each so many seconds, from 0. `rate`: so many a second, after a wait, for some time, and with a `pause` again and again. */
export type Spawn = { at: number; count: number } | { every: number; count: number } | { rate: number; after?: number; lasts?: number; pause?: number };
/** One kind of particle of an effect. In metres, seconds, degrees and linear colours, y up. Two numbers: anything between them. */
export type Emitter = {
	look: Look;
	spawn: Spawn[];
	/** null: it stays. */
	life: [number, number] | null;
	start: Point;
	/** They begin in a ball of this radius around `start`. */
	ball?: number;
	/** How much faster they rise each second. */
	rise?: number;
	/** The speed at the beginning: upwards, in a cone around up, away from a point. `drag`: what of it is lost. */
	up?: [number, number];
	cone?: { speed: number; angle: number };
	outward?: { speed: [number, number]; from: Point };
	drag?: number;
	/** Forces, which a heavier one follows less. `sway`: along a field of ways that repeats after `size` metres (see `FIELD`). `swirl`: around the upright axis of the effect. `pull`: back to its middle, from no farther than `within`. */
	mass?: [number, number];
	sway?: { much: number; size: number };
	swirl?: number;
	pull?: { much: number; within: number };
	/** So much faster upwards with each picture of the game, 60 a second. */
	push?: number;
	/** They begin in an upright one around `start`. */
	cylinder?: { radius: number; height: number };
	/** Or on a level disc around it, more of them at its edge. */
	disc?: number;
	/** They begin upwards, no more than `angle` degrees aside, the less aside the faster. */
	jet?: { speed: [number, number]; angle: number };
	/** Wider and higher by how fast it is now: `curve` of the share of `speed`, between the two numbers of each. */
	stretch?: { speed: number; wide: [number, number]; high: [number, number]; curve: Curve };
	/** As wide, and as high if that is another number. Times the curves, over their life or over `grows` seconds. */
	wide: [number, number];
	high?: [number, number];
	/** Each of the two has a chance of its own. */
	apart?: boolean;
	grows?: number;
	size_curve?: Curve;
	wide_curve?: Curve;
	high_curve?: Curve;
	/** The angle at the beginning, and how far it turns each second. */
	turned?: [number, number];
	turn?: number;
	/** Half of them the other way round. */
	mirror?: boolean;
	/** And half of them upside down. */
	flip?: boolean;
	/** Its height lies along its way. */
	along_motion?: boolean;
	/** It stands on its point. */
	stands?: boolean;
	/** It turns to the reader only around the upright axis. */
	upright?: boolean;
	/**
	 * It is no single picture but one band behind each particle of that part (its number). Its points are where that
	 * particle was, the first `first` seconds after its birth and then one after each `every` seconds; one within `skip`
	 * metres of the last one is left out. `life`, `wide`: of its points. They are joined by a smooth curve, and the picture
	 * goes along its length: no other way is known.
	 */
	follows?: number;
	every?: number;
	first?: number;
	skip?: number;
	joined?: 'curve';
	along?: 'length';
	colour: Point;
	/** Each has one between the two. */
	colour_to?: Point;
	colour_curve?: Curve;
	alpha?: number;
	alpha_curve?: Curve;
};
export const MOMENTS_OF = ['on', 'off', 'always'] as const;
/** `when`: while the lamp is on, once after it is switched off, or always. It is at the flames of a lamp (`kind`) or at a point of some `things`, by their ids. */
export type Effect = { when: (typeof MOMENTS_OF)[number]; kind?: FlameKind; things?: Record<string, Point>; parts: Emitter[]; pictures: Record<string, FlameFile> };
/** The picture of an effect with a `sway`: layers of ways, upwards one after the other, side by side and then below each other. Red, green and blue are x, y and z (-1 to 1); in a layer x goes to the right and y down. */
export const FIELD = { name: 'sway', wide: 32, beside: 8 } as const;
export type ParticlesLine = Effect & { about: { type: 'effect'; id: string }; use: 'particles' };
/** The colours of what changes with the year: `SeasonTable` in season.ts. */
export type SeasonLine = Omit<File, 'about'> & { about: { type: 'season'; id: 'all' }; use: 'season'; media: 'application/json' };
/** What of a movement the files do not have: a thing in the hands, effects around the figures, sound, the music of a dance. */
export const LACKS = ['prop', 'effects', 'sound', 'music'] as const;
export type Lack = (typeof LACKS)[number];
/** Somebody who takes part: where they stand, in metres, and how far they are turned, in degrees. */
export type Role = { at: Point; turn: number };
/** How a figure moves, for an item that is a gesture. The file has the joints over time: animations `0.enter`, `0.loop`, `0.exit` of the first role, `1.enter` … of the second. */
export type MotionLine = File & {
	use: 'motion';
	media: 'model/gltf-binary';
	/** The file of the pose at rest, on whose joints it is. */
	skeleton: string;
	/** One for each figure, the one who begins first. */
	roles: Role[];
	/** All that the figures reach in the whole movement. */
	box: [least: Point, most: Point];
	/** From this side, in degrees, several figures do not hide each other. */
	view?: number;
	lacks: Lack[];
};
/** A sheet of 4 × 4 small pictures. */
export type Sheet = { file: string; bytes: number; width: number; height: number };
/** How the face of a head changes: for its `material` the sheet with all eyes, or mouths. The eyebrows are a model of their own: material 0 is the left one, 1 the right one. */
export type FaceLine = { about: OfFigure; use: 'face'; model: string; eyes: Sheet & { material: number }; mouth: Sheet & { material: number }; brows: { file: string; bytes: number; left: Sheet; right: Sheet } };
export type AnyLine = SeasonLine | SignLine | MotionLine | FaceLine | LampLine | TurnLine | ViewLine | FlameLine | ParticlesLine | AssetLine | AvatarLine | NoModelLine | BodyLine | WaystationLine;
/** Of the figure that wears things. `ModelLine` can be of it too: a part of the body for where nothing is worn. */
export type AvatarLine = PoseLine | SkinLine | MarkingLine;

const ENDINGS = { 'model/gltf-binary': 'glb', 'image/png': 'png', 'image/webp': 'webp', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'application/json': 'json', 'application/gzip': 'gz' } as const satisfies Record<AssetLine['media'] | WaystationLine['media'], string>;
export type Media = keyof typeof ENDINGS;
const MEDIA: Record<AssetLine['use'], readonly Media[]> = {
	model: ['model/gltf-binary'],
	dye: ['image/png'],
	audio: ['audio/mpeg', 'audio/mp4', 'audio/ogg'],
	picture: ['image/webp', 'image/png'],
	score: ['application/json'],
	sounds: ['audio/mp4'],
	instrument: ['application/json']
};

/** `3f/3f…e1.glb`, in the folder of the makers, in every store and in the address. */
export const placeOfFile = ({ file, media }: { file: string; media: Media }) => `${file.slice(0, 2)}/${file}.${ENDINGS[media]}`;
export const assetPath = (asset: { file: string; media: Media }) => `/assets/${placeOfFile(asset)}`;
/** null: no file can be called that. */
export function readPlace(folder: string, name: string): { file: string; media: Media } | null {
	const [, file, ending] = /^([0-9a-f]{64})\.(\w+)$/.exec(name) ?? [];
	const media = (Object.keys(ENDINGS) as Media[]).find((m) => ENDINGS[m] === ending);
	return file && media && file.startsWith(folder) && folder.length === 2 ? { file, media } : null;
}

const isCount = (value: unknown, most = 2 ** 31): value is number => Number.isSafeInteger(value) && (value as number) > 0 && (value as number) <= most;
const isPoint = (value: unknown) => Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === 'number' && Number.isFinite(n));
type Raw = Record<string, unknown>;

const isNumber = (value: unknown, least = 0, most = 100_000): value is number => typeof value === 'number' && value >= least && value <= most;
const listOf = (value: unknown, right: (one: Raw) => boolean, most = 32) => Array.isArray(value) && value.length <= most && (value as Raw[]).every((one) => typeof one === 'object' && one !== null && right(one));
const isShine = (value: unknown) => value === undefined || listOf([value], (s) => Array.isArray(s.slots) && s.slots.length > 0 && s.slots.every((n) => isMaterial(n) && n < 32) && isNumber(s.times, 1, 100));
const isKind = (value: unknown) => (FLAMES as readonly unknown[]).includes(value);
const isColour = (value: unknown) => isPoint(value) && (value as Point).every((n) => isNumber(n, 0, 10));
function problemOfLamp(l: Raw, about: Raw): string | null {
	if (typeof about.type !== 'string' || typeof about.id !== 'string') return 'about';
	if (!/^[0-9a-f]{64}$/.test(String(l.model))) return 'model';
	if (typeof l.switch !== 'boolean') return 'switch';
	if (l.fade !== null && !isNumber(l.fade, 0, 10)) return 'fade';
	if (!listOf(l.glow, (g) => isMaterial(g.material) && isMaterial(g.slot) && isNumber(g.on) && isNumber(g.off))) return 'glow';
	if (l.lights !== undefined && !listOf(l.lights, (o) => isPoint(o.at) && isColour(o.colour) && isNumber(o.strength, 0, 100) && isNumber(o.radius, 0.01) && isNumber(o.exponent) && (o.gloss === undefined || isNumber(o.gloss, 0, 10)) && (o.waves === undefined || (Array.isArray(o.waves) && o.waves.length <= 8 && o.waves.every((w) => Array.isArray(w) && w.length === 2 && isNumber(w[0], 0, 1) && isNumber(w[1], 0, 100)))))) return 'lights';
	const isKeys = (value: unknown, right: (v: unknown) => boolean) => Array.isArray(value) && value.length > 0 && value.length <= 32 && value.every((k) => Array.isArray(k) && k.length === 2 && isNumber(k[0]) && right(k[1]));
	const isSpot = (s: Raw) => isPoint(s.direction) && Math.hypot(...(s.direction as Point)) > 0.001 && isNumber(s.inner, 0, 90) && isNumber(s.outer, 0, 90);
	const isPlaced = (p: Raw) => isPoint(p.at) && isColour(p.colour) && isNumber(p.strength, 0, 1000) && isNumber(p.radius, 0.01) && (p.spot === undefined || listOf([p.spot], isSpot)) && (p.on === undefined || listOf([p.on], (o) => isKeys(o.strength, (v) => isNumber(v, 0, 1000)) && isKeys(o.colour, isColour)));
	if (l.placed !== undefined && !listOf(l.placed, isPlaced, 2)) return 'placed';
	return l.flames === undefined || listOf(l.flames, (f) => isKind(f.kind) && isPoint(f.at)) ? null : 'flames';
}
/** So that no line can ask for more particles than a phone can draw. */
function problemOfParticles(l: Raw, about: Raw): string | null {
	if (about.type !== 'effect' || !/^[a-z-]{1,40}$/.test(String(about.id))) return 'about';
	if (!(MOMENTS_OF as readonly unknown[]).includes(l.when)) return 'when';
	const things = l.things as Raw | undefined;
	if ((l.kind === undefined) === (things === undefined) || (l.kind !== undefined && !isKind(l.kind)) || (things && !Object.values(things).every(isPoint))) return 'at';
	const pictures = (l.pictures ?? {}) as Record<string, Raw>;
	if (!listOf(Object.values(pictures), (p) => isFile(p) && p.media === 'image/webp')) return 'pictures';
	const isRange = (v: unknown, least = 0) => Array.isArray(v) && v.length === 2 && v.every((n) => isNumber(n, least, 1000)) && (v[0] as number) <= (v[1] as number);
	const maybe = (v: unknown, right: (v: unknown) => boolean) => v === undefined || right(v);
	const isSome = (v: unknown) => isNumber(v, -1000, 1000);
	const isCurve = (v: unknown) => listOf([v], (c) => isNumber(c.from, 0, 2) && isNumber(c.to, 0, 2) && (c.from as number) < (c.to as number) && Array.isArray(c.values) && c.values.length > 0 && c.values.length <= 128 && c.values.every(isSome));
	const isSpawn = (s: Raw) => (s.rate === undefined ? isCount(s.count, 100) && (s.at === undefined) !== (s.every === undefined) && maybe(s.at, (v) => isNumber(v, 0, 60)) && maybe(s.every, (v) => isNumber(v, 0.1, 60)) : isNumber(s.rate, 0.01, 50) && [s.after, s.pause].every((n) => maybe(n, (v) => isNumber(v, 0, 60))) && maybe(s.lasts, (v) => isNumber(v, 0.01, 60)));
	const isPart = (p: Raw) =>
		Object.hasOwn(PICTURES_OF, String(p.look)) && PICTURES_OF[p.look as Look].every((name) => pictures[name]) &&
		listOf(p.spawn, isSpawn, 4) && (p.life === null ? (p.spawn as Raw[]).every((s) => s.at !== undefined) : isRange(p.life) && (p.life as number[])[1]! <= 10 && (p.life as number[])[0]! > 0) &&
		isPoint(p.start) && isPoint(p.colour) && maybe(p.colour_to, isPoint) && maybe(p.disc, (v) => isNumber(v)) && isRange(p.wide) && [p.high, p.up].every((v) => maybe(v, isRange)) && maybe(p.turned, (v) => isRange(v, -360)) &&
		[p.ball, p.rise, p.drag, p.turn, p.alpha].every((v) => maybe(v, isSome)) && maybe(p.grows, (v) => isNumber(v, 0.01, 60)) &&
		[p.size_curve, p.wide_curve, p.high_curve, p.colour_curve, p.alpha_curve].every((v) => maybe(v, isCurve)) &&
		maybe(p.cone, (v) => listOf([v], (c) => isNumber(c.speed) && isNumber(c.angle, 0, 180))) && maybe(p.outward, (v) => listOf([v], (o) => isRange(o.speed) && isPoint(o.from))) &&
		maybe(p.mass, (v) => isRange(v, 0.01)) && [p.swirl, p.push].every((v) => maybe(v, isSome)) && maybe(p.sway, (v) => Boolean(pictures[FIELD.name]) && listOf([v], (s) => isNumber(s.much) && isNumber(s.size, 0.01))) &&
		maybe(p.pull, (v) => listOf([v], (s) => isNumber(s.much) && isNumber(s.within))) && maybe(p.cylinder, (v) => listOf([v], (s) => isNumber(s.radius) && isNumber(s.height))) &&
		maybe(p.jet, (v) => listOf([v], (s) => isRange(s.speed) && isNumber(s.angle, 0, 89))) && maybe(p.stretch, (v) => listOf([v], (s) => isNumber(s.speed, 0.01) && isRange(s.wide) && isRange(s.high) && isCurve(s.curve))) &&
		(p.look === 'trail') === (p.follows !== undefined) && (p.look === 'trail' ? isNumber(p.every, 0.01, 1) && isNumber(p.first, 0, 1) && isNumber(p.skip, 0, 1) && p.joined === 'curve' && p.along === 'length' : [p.every, p.first, p.skip, p.joined, p.along].every((v) => v === undefined)) && maybe(p.follows, (v) => { const before = (l.parts as Raw[])[v as number]; return before?.life != null && before.follows === undefined; }) &&
		[p.mirror, p.flip, p.apart, p.along_motion, p.stands, p.upright].every((v) => maybe(v, (b) => typeof b === 'boolean'));
	return listOf(l.parts, isPart, 12) && (l.parts as Raw[]).length > 0 ? null : 'parts';
}
function problemOfTurning(l: Raw, about: Raw): string | null {
	if (typeof about.type !== 'string' || typeof about.id !== 'string') return 'about';
	if (!/^[0-9a-f]{64}$/.test(String(l.model))) return 'model';
	if (!isPoint(l.axis) || Math.hypot(...(l.axis as Point)) < 0.001) return 'axis';
	if (!isPoint(l.at)) return 'at';
	if (!isNumber(l.speed, -10, 10) || l.speed === 0) return 'speed';
	const isSpan = (s: unknown) => Array.isArray(s) && s.length === 2 && s.every(isMaterial) && s[0] < s[1];
	const isSpans = (parts: unknown) => listOf(parts, (p) => isMaterial(p.primitive) && Array.isArray(p.triangles) && p.triangles.length > 0 && p.triangles.every(isSpan)) && (parts as Raw[]).length > 0;
	if (!isSpans(l.parts)) return 'parts';
	const isSwing = (s: Raw) => isPoint(s.axis) && Math.hypot(...(s.axis as Point)) > 0.001 && isPoint(s.at) && isNumber(s.arc, 0, 1) && isNumber(s.often, 0, 100) && (s.uneven === undefined || isNumber(s.uneven, 0, 1)) && typeof s.inside === 'boolean' && isSpans(s.parts);
	return l.swing === undefined || listOf([l.swing], isSwing) ? null : 'swing';
}
function problemOfMotion(l: Raw, about: Raw): string | null {
	if (about.type !== 'item' || typeof about.id !== 'string') return 'about';
	if (!isFile(l)) return 'file';
	if (l.media !== 'model/gltf-binary') return 'media';
	if (!/^[0-9a-f]{64}$/.test(String(l.skeleton))) return 'skeleton';
	if (!listOf(l.roles, (r) => isPoint(r.at) && isNumber(r.turn, -360, 360), 4) || (l.roles as Raw[]).length === 0) return 'roles';
	if (!isBox(l.box)) return 'box';
	if (l.view !== undefined && !isNumber(l.view, -180, 180)) return 'view';
	return Array.isArray(l.lacks) && l.lacks.every((w) => (LACKS as readonly unknown[]).includes(w)) ? null : 'lacks';
}
function problemOfFace(l: Raw, about: Raw): string | null {
	if (about.type !== 'avatar' || typeof about.id !== 'string') return 'about';
	if (!/^[0-9a-f]{64}$/.test(String(l.model))) return 'model';
	const isSheet = (value: unknown) => listOf([value], (s) => isFile(s) && isCount(s.width, 4096) && isCount(s.height, 4096));
	for (const name of ['eyes', 'mouth']) if (!isSheet(l[name]) || !isMaterial((l[name] as Raw).material)) return name;
	return listOf([l.brows], (b) => isFile(b) && isSheet(b.left) && isSheet(b.right)) ? null : 'brows';
}
function problemOfFlame(l: Raw, about: Raw): string | null {
	if (about.type !== 'effect' || !isKind(l.kind)) return 'about';
	for (const name of ['shape', 'noise']) {
		const file = (l[name] ?? {}) as Raw;
		if (!isFile(file) || file.media !== 'image/webp') return name;
	}
	if (!listOf(l.bands, (b) => isNumber(b.to, 0, 1) && Array.isArray(b.rgba) && b.rgba.length === 4 && b.rgba.every((n) => isNumber(n, 0, 255)), 8) || (l.bands as Raw[]).length === 0) return 'bands';
	if (!isColour(l.top) || !isColour(l.bottom)) return 'colour';
	if (!isNumber(l.noise_scale, 0, 100) || !isNumber(l.erode, 0, 10) || !isNumber(l.speed, 0, 100)) return 'noise';
	if (l.stands_on_point !== true) return 'stands_on_point';
	return Array.isArray(l.size) && l.size.length === 2 && l.size.every((n) => isNumber(n, 0.001, 100)) ? null : 'size';
}

function problemOfSign(l: Raw, about: Raw): string | null {
	if (about.type !== 'sign' || !/^[a-z]{1,20}$/.test(String(about.id))) return 'about';
	if (!isFile(l)) return 'file';
	if (l.media !== 'image/webp') return 'media';
	return isCount(l.width, 512) && isCount(l.height, 512) ? null : 'size';
}

export type BodyLine = Omit<ModelLine, 'about'> & { about: OfFigure };
export const isOfWaystation = (line: AnyLine): line is WaystationLine => line.about.type === 'waystation';
function problemOfWaystation(l: Raw, about: Raw): string | null {
	if (about.type !== 'waystation' || !/^[a-z]{1,20}$/.test(String(about.id))) return 'about';
	if (!isFile(l)) return 'file';
	if (l.media !== (l.use === 'still' ? 'image/webp' : 'application/gzip')) return 'media';
	return l.use !== 'still' || (isCount(l.width, 4096) && isCount(l.height, 4096)) ? null : 'size';
}
export const isOfFigure = (line: AnyLine): line is AvatarLine | BodyLine => line.about.type === 'avatar';
function problemOfAvatar(l: Raw, about: Raw): string | null {
	if (about.type !== 'avatar' || !/^[a-z0-9_-]{1,40}$/.test(String(about.id))) return 'about';
	if (l.use === 'skin') return isPoint(l.rgb) && (l.rgb as Point).every((n) => n >= 0 && n <= 1) ? null : 'rgb';
	return l.media !== (l.use === 'pose' ? 'model/gltf-binary' : 'image/png') ? 'media' : isFile(l) ? null : 'file';
}

const isMaterial = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;
const isBox = (value: unknown) => Array.isArray(value) && value.length === 2 && value.every(isPoint) && !(value as [Point, Point])[0].some((n, i) => n > (value as [Point, Point])[1][i]!);
const isFile = (value: Raw) => /^[0-9a-f]{64}$/.test(String(value.file)) && isCount(value.bytes, 25 * 1024 * 1024);
const isDye = (value: unknown) => Array.isArray(value) && (value as Raw[]).every((d) => /^(item|accent|part-\d+)$/.test(String(d.place)) && isMaterial(d.material));
/** What is wrong with what only the lines of songs have. */
function problemOfSong(l: Raw): string | null {
	if (l.use !== 'instrument') return typeof l.seconds === 'number' && l.seconds > 0 ? null : 'seconds';
	if (typeof l.beat !== 'boolean') return 'beat';
	if (!Array.isArray(l.first) || !l.first.every((p) => (SONG_PARTS as readonly unknown[]).includes(p))) return 'first';
	return Array.isArray(l.sounds) && (l.sounds as Raw[]).every(isFile) ? null : 'sounds';
}

/** What is wrong with a line. Nothing of it is shown to readers. */
export function problemOfLine(line: unknown): string | null {
	const l = (line ?? {}) as Raw;
	const about = (l.about ?? {}) as Raw;
	if (l.use === 'no_model') return typeof about.type === 'string' && typeof about.id === 'string' ? null : 'about';
	if (l.use === 'pose' || l.use === 'skin' || l.use === 'marking') return problemOfAvatar(l, about);
	if (l.use === 'scenery' || l.use === 'detail' || l.use === 'still') return problemOfWaystation(l, about);
	if (l.use === 'sign') return problemOfSign(l, about);
	if (l.use === 'season') return about.type !== 'season' || about.id !== 'all' ? 'about' : l.media !== 'application/json' ? 'media' : isFile(l) ? null : 'file';
	if (l.use === 'motion') return problemOfMotion(l, about);
	if (l.use === 'face') return problemOfFace(l, about);
	if (l.use === 'light') return problemOfLamp(l, about);
	if (l.use === 'turn') return problemOfTurning(l, about);
	if (l.use === 'view') return typeof about.type !== 'string' || typeof about.id !== 'string' ? 'about' : !isNumber(l.turn, 0, 360) || l.turn === 360 ? 'turn' : !isNumber(l.lift, LIFT.least, LIFT.most) ? 'lift' : null;
	if (l.use === 'flame') return problemOfFlame(l, about);
	if (l.use === 'particles') return problemOfParticles(l, about);
	if (typeof l.use !== 'string' || !Object.hasOwn(MEDIA, l.use)) return 'use';
	if (!MEDIA[l.use as AssetLine['use']].includes(l.media as Media)) return 'media';
	if (typeof l.file !== 'string' || !/^[0-9a-f]{64}$/.test(l.file)) return 'file';
	if (!isCount(l.bytes, 25 * 1024 * 1024)) return 'bytes';
	if (typeof about.type !== 'string' || typeof about.id !== 'string') return 'about';
	if (l.use === 'score' || l.use === 'sounds' || l.use === 'instrument') return problemOfSong(l);
	if (l.use === 'audio') return typeof l.seconds === 'number' && l.seconds > 0 ? null : 'seconds';
	const more = l.pattern as Raw | undefined;
	if (l.use === 'dye' && more && !isFile(more)) return 'pattern';
	if ((l.use === 'dye' || l.use === 'model') && !isShine(l.glow)) return 'glow';
	if (l.variant !== undefined && !isCount(l.variant, 1000)) return 'variant';
	if (l.stage !== undefined && !(STAGES as readonly unknown[]).includes(l.stage)) return 'stage';
	if (l.rarity !== undefined && l.rarity !== LUNKER && !(RARITIES as readonly unknown[]).includes(l.rarity)) return 'rarity';
	// Several seasons side by side in one picture are not known here.
	if (l.seasons !== undefined) return 'seasons';
	if (l.season !== undefined && !(l.use === 'picture' && (SEASON_NAMES as readonly unknown[]).includes(l.season))) return 'season';
	if (l.use !== 'model') return isCount(l.width, 4096) && isCount(l.height, 4096) ? null : 'size';
	if (!isCount(l.triangles, 200_000)) return 'triangles';
	if (!isBox(l.box)) return 'box';
	if (l.own_box !== undefined && !isBox(l.own_box)) return 'own_box';
	if (!isDye(l.dye)) return 'dye';
	if (l.skeleton !== null && typeof l.skeleton !== 'string') return 'skeleton';
	if (l.on !== undefined && typeof l.on !== 'string') return 'on';
	if (l.slot !== undefined && typeof l.slot !== 'string') return 'slot';
	if (l.covers !== undefined && !(Array.isArray(l.covers) && l.covers.every((c) => typeof c === 'string'))) return 'covers';
	if (l.skin !== undefined && l.skin !== null && !isMaterial(l.skin)) return 'skin';
	if (l.pattern !== undefined && !(Array.isArray(l.pattern) && l.pattern.every(isMaterial))) return 'pattern';
	if (l.state !== undefined && l.state !== 'made') return 'state';
	if (l.marking !== undefined && !isMaterial(l.marking)) return 'marking';
	const hat = l.with_hat as Raw | undefined;
	if (hat && !(isFile(hat) && isDye(hat.dye))) return 'with_hat';
	return Array.isArray(l.differs) && l.differs.every((d) => (DIFFERENCES as readonly unknown[]).includes(d)) ? null : 'differs';
}

/** What the pages read. Things by `type|id`. The dyes stand apart, with what conditions ask of them. */
export type AssetIndex = {
	models: Record<string, ModelLine[]>;
	sounds: Record<string, SoundLine[]>;
	pictures: Record<string, ShownPicture[]>;
	scores: Record<string, ScoreLine>;
	/** In the order of the makers. */
	instruments: InstrumentLine[];
	/** `labels`: the numbers of the tags that the dye has, in the release of the index. `colour`: the one that it is known by, `#rrggbb`; null: not read. */
	dyes: { id: string; file: string; labels: number[]; pattern: string | null; accent: boolean; colour: string | null; glow?: Shine }[];
	/** What clothing is shown on. Of the poses `rest` is the one that all clothing is made in. */
	poses: { id: string; file: string; bytes: number }[];
	skins: { id: string; rgb: Point }[];
	markings: { id: string; file: string }[];
	/** Worn where nothing else is, the better ones first: what everybody has at the start, the bare body, heads. */
	fills: (ModelLine | BodyLine)[];
	/** The front page. Its stills by view, the smaller ones first. */
	waystation: { scenery: { file: string; bytes: number } | null; detail: { file: string; bytes: number } | null; stills: Record<string, Still[]> };
	/** By the file of the model. */
	lamps: Record<string, Lamp>;
	/** By the file of the model too. */
	turns: Record<string, Turning>;
	/** By the thing, as `models`: from where it is seen at first. */
	views: Record<string, Facing>;
	flames: Partial<Record<FlameKind, Flame>>;
	/** By their names. */
	effects: Record<string, Effect>;
	/** By the item. */
	motions: Record<string, Motion>;
	/** By the file of the head. */
	faces: Record<string, FaceOfHead>;
	/** The file of each sign of the interface. */
	signs: Record<string, string>;
	/** The file with the colours of the seasons. null: nothing changes but the grade. */
	season: string | null;
	/** The only season that there are pictures for. null: they can be of several, and each page takes those of its own. */
	only: SeasonName | null;
};
export type Motion = Pick<MotionLine, 'file' | 'bytes' | 'skeleton' | 'roles' | 'box' | 'lacks'> & { view: number | null };
export type FaceOfHead = Pick<FaceLine, 'eyes' | 'mouth' | 'brows'>;
export type Still = { file: string; width: number; height: number };
export const NO_ASSETS: AssetIndex = { signs: {}, motions: {}, faces: {}, lamps: {}, turns: {}, views: {}, flames: {}, effects: {}, models: {}, sounds: {}, pictures: {}, scores: {}, instruments: [], dyes: [], poses: [], skins: [], markings: [], fills: [], waystation: { scenery: null, detail: null, stills: {} }, season: null, only: null };

/** `labelsOf`: of a dye, or null if the release does not have the thing or readers may not see it. Such a line is left out. */
export function indexOf(lines: AnyLine[], labelsOf: (ref: EntityRef) => number[] | null): { index: AssetIndex; leftOut: number } {
	const index: AssetIndex = { signs: {}, motions: {}, faces: {}, lamps: {}, turns: {}, views: {}, flames: {}, effects: {}, models: {}, sounds: {}, pictures: {}, scores: {}, instruments: [], dyes: [], poses: [], skins: [], markings: [], fills: [], waystation: { scenery: null, detail: null, stills: {} }, season: null, only: null };
	const bodies: BodyLine[] = [];
	let leftOut = 0;
	for (const { ...line } of lines) {
		if (line.use === 'no_model') continue;
		if (line.use === 'sign') {
			index.signs[line.about.id] = line.file;
			continue;
		}
		if (line.use === 'season') {
			index.season = line.file;
			continue;
		}
		if (line.use === 'flame') {
			const { shape, noise, bands, top, bottom, noise_scale, erode, speed, size } = line;
			index.flames[line.kind] = { shape, noise, bands, top, bottom, noise_scale, erode, speed, size };
			continue;
		}
		if (line.use === 'particles') {
			const { when, kind, things, parts, pictures } = line;
			index.effects[line.about.id] = { when, ...(kind && { kind }), ...(things && { things }), parts, pictures };
			continue;
		}
		if (line.use === 'face') {
			const { eyes, mouth, brows } = line;
			index.faces[line.model] = { eyes, mouth, brows };
			continue;
		}
		// A word of the makers. The pages go by what it covers.
		if (line.use === 'model') delete line.slot;
		if (isOfWaystation(line)) {
			const { file, bytes } = line;
			if (line.use === 'still') (index.waystation.stills[line.about.id] ??= []).push({ file, width: line.width, height: line.height });
			else index.waystation[line.use] = { file, bytes };
			continue;
		}
		if (isOfFigure(line)) {
			const { id } = line.about;
			if (line.use === 'pose') index.poses.push({ id, file: line.file, bytes: line.bytes });
			else if (line.use === 'skin') index.skins.push({ id, rgb: line.rgb });
			else if (line.use === 'marking') index.markings.push({ id, file: line.file });
			else bodies.push(line);
			continue;
		}
		const labels = labelsOf(line.about);
		const key = `${line.about.type}|${line.about.id}`;
		if (!labels) leftOut++;
		else if (line.use === 'light')
			index.lamps[line.model] = {
				switch: line.switch,
				fade: line.fade,
				glow: line.glow,
				lights: (line.lights ?? []).map(({ at, colour, strength, radius, exponent, gloss, waves }) => ({ at, colour, strength, radius, exponent, ...(gloss !== undefined && { gloss }), ...(waves && { waves }) })),
				flames: (line.flames ?? []).map(({ kind, at }) => ({ kind, at })),
				...(line.placed && { placed: line.placed.map(({ at, colour, strength, radius, spot, on }) => ({ at, colour, strength, radius, ...(spot && { spot }), ...(on && { on: { strength: on.strength, colour: on.colour } }) })) })
			};
		else if (line.use === 'motion') index.motions[line.about.id] = { file: line.file, bytes: line.bytes, skeleton: line.skeleton, roles: line.roles.map(({ at, turn }) => ({ at, turn })), box: line.box, view: line.view ?? null, lacks: line.lacks };
		else if (line.use === 'turn') index.turns[line.model] = { axis: line.axis, at: line.at, speed: line.speed, parts: line.parts.map(({ primitive, triangles }) => ({ primitive, triangles })), ...(line.swing && { swing: line.swing }) };
		else if (line.use === 'view') index.views[key] = { turn: line.turn, lift: line.lift };
		else if (line.use === 'dye') index.dyes.push({ id: line.about.id, file: line.file, labels, pattern: line.pattern?.file ?? null, accent: line.accent ?? false, colour: null, ...(line.glow && { glow: line.glow }) });
		else if (line.use === 'model') {
			if (line.default) index.fills.push(line);
			(index.models[key] ??= []).push(line);
		}
		else if (line.use === 'audio') (index.sounds[key] ??= []).push(line);
		else if (line.use === 'score') index.scores[key] = line;
		else if (line.use === 'instrument') index.instruments.push(line);
		else if (line.use === 'picture') (index.pictures[key] ??= []).push(line);
	}
	// The usual form comes first: a page that wants one picture takes that.
	for (const forms of [...Object.values(index.models), ...Object.values(index.pictures)] as Pick<ModelLine, 'variant'>[][]) forms.sort((a, b) => (a.variant ?? 0) - (b.variant ?? 0));
	for (const some of Object.values(index.waystation.stills)) some.sort((a, b) => a.width - b.width);
	index.fills.push(...bodies);
	return { index, leftOut };
}
