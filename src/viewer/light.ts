import {
	type Blending, Box3, Color, CustomBlending, DepthTexture, EqualDepth, HalfFloatType, LessEqualDepth, LinearFilter, LinearMipmapLinearFilter, type Material, Matrix4, Mesh, MeshStandardMaterial, NearestFilter, NoBlending, NormalBlending,
	OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, type PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, type Texture, UnsignedIntType, Vector2, Vector3, Vector4, type WebGLProgramParametersWithUniforms, type WebGLRenderer, WebGLRenderTarget
} from 'three';
import type { Shining } from '../lib/models/outfit.ts';
import { type Grade, GRADES, seasonOfPage, type SeasonName } from '../lib/season.ts';

/**
 * The one light of the 3D view and of the pictures of the items. It needs only three.js, so a script without a page can
 * use it too. How a thing looks by day is READ from the shaders and the settings of the game's PC version, nothing of it
 * is fitted to a picture (`GRADES` in season.ts, `lightOn`, `lit`):
 * - The sun lights a face that is turned to it by more than 0.2 (cosine), and not at all beyond: one edge, no fading.
 *   Where it comes from, seen from the thing, was not found; here it stands to the left, above, and turns with the camera.
 * - All other light is the same from everywhere: that of the horizon, and one that only the game's preview of a thing has.
 *   In that preview nothing throws a shadow on the thing itself.
 * - What a person wears adds 0.6 of its own colour to all light.
 * - The colours are then graded in the way the game's engine does it, in its own space of colours, for the dark, the middle
 *   and the bright ones each. The season decides about the middle ones, also in the preview.
 * - A gloss is a spot with an edge too: where the half way between sun and eye is close enough to the way the face looks.
 *   How large and how strong it is follows from one number of the material, around it a metal is darker.
 * - The rim, where the face turns away from the eye, has the light of the sky, the horizon and the ground.
 * - Metal of furniture shows a picture of its own of the surroundings, in the colour of the ground.
 * - Lines go where the depth jumps by some centimetres and where two faces meet in an edge: black, as wide as in the
 *   game's preview for the same part of the picture. Whether they also go around the thing outside of it was not found.
 * Corners are not darker: the game's shaders have nothing of that kind.
 * 14 colours of the game's menus were measured before any of this was read. They were seen in winter, and with that
 * season's numbers all of them come out within 0.11 (0 to 1): see the tests.
 *
 * The night and the lamps are READ in the same places (`NIGHTS`, `reaches`, `lit`):
 * - The night is that of the game's world, because its preview of a thing has none. The moon is the sun's own light in
 *   another colour, so it has the same edge; here it has shadows, as in the world. The other light is that of the horizon.
 *   The dark colours are graded only in the preview, so not here.
 * - A lamp lights a face as the sun does, with the same edge and the same gloss, and gets weaker with the distance to
 *   nothing at its radius. It throws no shadow. It is as strong by day as by night.
 * - What glows has so many times as much of the light around it, by day too. So it is blue rather than yellow by night.
 * - Light spreads over the picture beside it (`BLOOM`), before the grading, by day too. The game cuts its preview of a thing
 *   out along the edge of the thing, so by day the light is only on the thing itself, and nothing of it beside it.
 *
 * One thing still has a tone that was MEASURED in pictures of the running game (`TONES`, `measured`): a resident of the
 * world (fitted to two pictures of two bears). It is not read from the game.
 *
 * The numbers of each material come with its model ("gloss"), and so do the pictures and the lines that its shader lays
 * over its colours ("layers", "ink"). A model without them is matt and plain.
 */
type Tone = { bright: number; strong: number; resident: number; knee: number; shade: readonly [number, number, number]; own: number; linear: boolean };
const TONES = {
	menus: { bright: 1.82, strong: 1.37, resident: 1.25, knee: 0.857, shade: [0.26, 0.3, 0.36], own: 0.6, linear: true },
	/** The tone before: measured in the drawings that the game has of some things, which are flatter than the things. */
	drawings: { bright: 1.5, strong: 1, resident: 1, knee: 0.7, shade: [0.71, 0.77, 0.83], own: 0, linear: false }
} satisfies Record<string, Tone>;
/** The one switch between them. */
const TONE: Tone = TONES.menus;
/** The shade of the measured tone. */
export const DIM = TONE.shade;
/** How far a colour is spread from its brightness: that of a thing, and that of a resident. The only place for both. */
export const STRONG = { thing: TONE.strong, resident: TONE.resident } as const;
/** What a thing that a person wears has of its colour without any light. */
export const OWN = TONE.own;
/** What the rim of a resident shows, from the shared settings of the game's materials: the sky above, the horizon, the ground below. */
const AROUND = { sky: [0.341797, 0.456104, 0.911458], horizon: [0.134289, 0.111898, 0.171875], ground: [0.25, 0.173998, 0.091146] } as const;
/** How much each channel counts for the brightness of a colour. */
const PARTS = [0.2126, 0.7152, 0.0722] as const;
/** Where the sun stands, seen from the camera when it looks straight ahead: to the left, up, towards the eye. */
export const SUN = new Vector3(-0.65, 0.75, 0.45).normalize();
/** The radius of the sun: how soft the edge of its shadows is. */
const WIDE = 0.035;

type Three = readonly [number, number, number];
/** From the game's settings of the day: the light of the sky above, of the horizon and of the ground below, and that of the sun. */
type Around = { sky: Three; horizon: Three; ground: Three; sun: Three };
const times = (by: number, c: Three): Three => [c[0] * by, c[1] * by, c[2] * by];
/** At noon. It stays so in every season: by day the season only grades the colours (see season.ts). */
const NOON: Around = { sky: [0.460653, 0.689799, 1], horizon: [0.134289, 0.111898, 0.171875], ground: [0.252772, 0.364583, 0.053609], sun: times(1.7, [0.901042, 0.833525, 0.680474]) };
const DUSK: Around = { sky: [0.129117, 0.374633, 0.627604], horizon: [0.053738, 0.214011, 0.491319], ground: [0.152808, 0.403358, 0.512153], sun: times(1.7, [0.266152, 0.590553, 0.675347]) };
const FALLEN: Around = { ...DUSK, horizon: [0.172148, 0.154125, 0.182292] };
const COLD: Around = { ...DUSK, horizon: [0.014874, 0.195642, 0.407986], sun: times(1.7, [0.207822, 0.553692, 0.644097]) };
/** From dusk to dawn of each season, in the world: the moon is in the place of the sun and as strong as it. */
export const NIGHTS: Record<SeasonName, Around> = { spring: DUSK, summer: DUSK, autumn: FALLEN, early_winter: FALLEN, winter: COLD, late_winter: COLD };
const SEASON = seasonOfPage();
const NIGHT = NIGHTS[SEASON];
/** How bright the colour of the moon is without the strength of its light: what some leaves shine by. */
const MOONLIT = (0.2126 * NIGHT.sun[0] + 0.7152 * NIGHT.sun[1] + 0.0722 * NIGHT.sun[2]) / 1.7;
/** The one of the page. The leaves of the models have the colours of the same season. */
const GRADE: Grade = GRADES[SEASON];
/** The even light that only the preview of a thing has. */
export const EVEN = 0.4;
/** The dark colours of the preview, in every season. */
const DARK = { until: 0.09, gamma: 1.26, gain: 1.15 } as const;
const BRIGHT = { from: 0.5, until: 1 } as const;
/** From linear sRGB to the space in which the engine grades (AP1), with its correction of strong blues, and back. */
const GRADING = {
	into: [[0.613094, 0.3395199, 0.0473777], [0.0701956, 0.9163569, 0.0134532], [0.0206156, 0.1095698, 0.8698154]],
	back: [[1.7067034, -0.6269312, -0.0797541], [-0.1303857, 1.1502374, -0.0198594], [-0.0240262, -0.1300354, 1.1540611]],
	luma: [0.2722287, 0.6740818, 0.0536895]
} as const;
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const coded = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const bent = (c: number) => (c < TONE.knee ? c : 1 - (1 - TONE.knee) * Math.exp((TONE.knee - c) / (1 - TONE.knee)));
/** Where the measured strong colours end, and from where on nothing of `strong` may take a channel away. */
const MEASURED = { until: linear(207 / 255), none: linear(235 / 255), weak: 0.5 } as const;
/** How far a (linear) colour is spread: `strong` as far as it was measured. The same as `held` below. */
export function held(colour: Three, strong: number): number {
	const grey = colour.reduce((sum, c, i) => sum + c * PARTS[i]!, 0);
	const weak = 1 - Math.min(...colour) / Math.max(grey, 1e-6);
	if (weak <= MEASURED.weak) return strong;
	const least = (strong * MEASURED.weak + ((1 - strong * MEASURED.weak) * (weak - MEASURED.weak)) / (1 - MEASURED.weak)) / weak;
	const past = Math.min(Math.max((Math.max(...colour) - MEASURED.until) / (MEASURED.none - MEASURED.until), 0), 1);
	return strong + (least - strong) * past;
}
const step = (from: number, to: number, value: number) => {
	const part = Math.min(Math.max((value - from) / (to - from), 0), 1);
	return part * part * (3 - 2 * part);
};
const sum = (a: Three, b: Three) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const each = (make: (channel: 0 | 1 | 2) => number): Three => [make(0), make(1), make(2)];
/** What falls on a face in the sun or away from it. `own`: what it gives of its colour by itself. `more`: so many times as much of the light that is not the sun's. `night`: the moon is there instead, as in this `season`. */
export function lightOn({ sunny = true, own = 0, more = 1, night = false, season = SEASON }: { sunny?: boolean; own?: number; more?: number; night?: boolean; season?: SeasonName } = {}): Three {
	const { horizon, sun } = night ? NIGHTS[season] : NOON;
	return each((i) => (horizon[i] + (night ? 0 : EVEN)) * more + own + (sunny ? sun[i] : 0));
}
/** How much of a lamp comes so far. The same as in `lampsOn` below. */
export const reaches = (away: number, { radius, exponent }: Pick<Lamp, 'radius' | 'exponent'>): number => Math.max(1 - (away / radius) ** 2, 0) ** exponent;
/** A colour in sRGB, 0 to 1, as it is shown in so much light: in the sun, if nothing is said. The same as `graded` below. */
export function lit(colour: Three, light: Three = lightOn(), { saturation, gamma, gain }: Grade = GRADE, night = false): Three {
	const falling = each((i) => linear(colour[i]) * light[i]);
	const into = each((i) => sum(GRADING.into[i], falling));
	const luma = sum(GRADING.luma, into);
	const dark = 1 - step(0, DARK.until, luma);
	const bright = step(BRIGHT.from, BRIGHT.until, luma);
	const seen = each((i) => {
		const middle = Math.max(luma + (into[i] - luma) * saturation[i], 0) ** (1 / gamma[i]) * gain[i];
		return (night ? into[i] : Math.max(into[i], 0) ** (1 / DARK.gamma) * DARK.gain) * dark + middle * (1 - dark - bright) + into[i] * bright;
	});
	return each((i) => Math.min(Math.max(coded(Math.max(sum(GRADING.back[i], seen), 0)), 0), 1));
}
/** A colour in sRGB, 0 to 1, by the measured tone, in the sun or in so much `light`. The same as `toned` below. */
export function measured(colour: Three, light: Three = [1, 1, 1], strong: number = STRONG.thing): Three {
	if (!TONE.linear) return colour.map((c, i) => bent(c * TONE.bright) * light[i]!) as unknown as Three;
	const seen = colour.map((c, i) => linear(c) * light[i]! * TONE.bright);
	const grey = seen.reduce((sum, c, i) => sum + c * PARTS[i]!, 0);
	const spread = held(colour.map(linear) as unknown as Three, strong);
	return seen.map((c) => bent(coded(Math.max(grey + spread * (c - grey), 0)))) as unknown as Three;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Directions on the disc of the sun. Always the same ones, so that a picture can be made again. */
function directions(sun: number): Vector3[] {
	const side = new Vector3(0, 1, 0).cross(SUN).normalize();
	const over = SUN.clone().cross(side);
	return Array.from({ length: sun }, (_, i) => {
		const away = WIDE * Math.sqrt((i + 0.5) / sun);
		return SUN.clone().addScaledVector(side, away * Math.cos(i * GOLDEN)).addScaledVector(over, away * Math.sin(i * GOLDEN)).normalize();
	});
}
/**
 * What stands on the ground darkens it only where it is near, whatever shines: no shadow that is as long as the thing and
 * runs out of the picture. It is made from a small picture of the things from below. `points`: along that picture.
 * `high`: up to here over the ground a thing darkens it, and `soft`: so far beside it, both as a part of the whole scene.
 * `dark`: at most. `fades`: it is gone at the edge of the picture, and begins to go at this part of its shorter side.
 * These are numbers of this site, not of the game.
 */
const CONTACT = { points: 256, high: 0.5, soft: 0.25, dark: 0.6, fades: 0.1 } as const;

const n = (value: number) => value.toFixed(6);
const vec = (c: readonly number[]) => `vec3(${c.map(n).join(', ')})`;
/**
 * How light spreads over the picture, READ from the program and the shaders of the game: of each colour the part
 * `(brightness + 0.5) / 2`, at most all of it, goes into six bells. Each has a strength and a width in parts of the width of
 * the picture (`wide`, from end to end). Each is drawn in a picture half as wide as the one before, the first in half of the
 * whole one, and may not go further there than `most` points. So the wide ones depend on the width of the whole picture in
 * points (`drawn`): that of the preview is fixed. In the world it is the reader's own screen; here a usual one stands for it.
 */
export const BLOOM = {
	from: -0.5,
	most: 31,
	drawn: { day: 1024, night: 1920 },
	bells: [
		{ wide: 0.06, strong: [0.0712, 0.0712, 0.0712] },
		{ wide: 0.2, strong: [0.066, 0.066, 0.066] },
		{ wide: 0.4, strong: [0.0451, 0.0451, 0.0451] },
		{ wide: 2, strong: [0.0382, 0.0382, 0.0382] },
		{ wide: 6, strong: [0.042, 0.042, 0.042] },
		{ wide: 12.8, strong: [0, 0.0082, 0.0417] }
	] as { wide: number; strong: Three }[]
};
/** How far each bell goes from its middle to its end, in parts of the width of a picture that is so many points wide. */
export const bellsOf = (points: number): number[] => BLOOM.bells.map(({ wide }, i) => Math.min(wide / 2, BLOOM.most / (points / 2 ** (i + 1))));
/** What goes into the bells of a linear colour. The same as `spreads` below. */
export const spreads = (c: Three): Three => times(Math.min(Math.max((0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] - BLOOM.from) / 2, 0), 1), c);
/** What is behind a thing by night, in sRGB: READ, the upper sky of that season's night, linear (0, 0.0057, 0.0260). The pages have it as `--night-sky`. */
export const BEHIND = [0, 17 / 255, 45 / 255] as const;
/** The size of a picture that is at most so wide or high, in the same form. */
const small = ({ x, y }: Vector2, most: number): [number, number] => {
	const part = Math.min(1, most / Math.max(x, y));
	return [Math.max(Math.round(x * part), 1), Math.max(Math.round(y * part), 1)];
};
/** After so many seconds what goes on without end is as it will always be: where it is in a picture that stands still. */
export const SETTLED = 10;
/** So many lamps shine at the same time. */
export const LAMPS = 6;
/** And so many of the other kind. */
export const PLACED = 2;
/** The part of the table that counts everywhere, and the one that counts where the second picture of the material says so. */
const ALL = -1, MARKED = -2, NOWHERE = -3;
const PARTS_MOST = 3;
/**
 * What a model tells of a material (glTF `extras.gloss`), read from the game. `parts`: for a column of its strip of colours,
 * for all of it (-1) or for what is marked (-2): how much of a metal it is, the shape of its gloss (0: none), the power and
 * the strength of its rim, and how many times as strong the light of its surroundings is. The last one that fits counts. `gives`: how strong the light of its surroundings is, and what it
 * has of its colour without any light. `edge`: a light with a clear edge where it turns away from the eye, and from where on.
 * `mirrors`: the colour in which a metal shows its surroundings, if that is not its own.
 */
export type Gloss = { parts?: [slot: number, metal: number, shape: number, power: number, strength: number, times?: number][]; gives?: [number, number]; edge?: [number, number, number, number]; mirrors?: Three };
function glossOf({ parts = [], gives = [1, 0], edge = [0, 0, 0, 2], mirrors }: Gloss = {}) {
	const all = Array.from({ length: PARTS_MOST }, (_, i) => parts[i] ?? ([NOWHERE, 0, 0, 0, 0, 1] as const));
	return {
		gloss: { value: all.map(([, metal, shape, power, strength]) => new Vector4(metal, shape, power, strength)) },
		glossSlot: { value: all.map(([slot]) => slot) },
		glossTimes: { value: all.map(([, , , , , times]) => times ?? 1) },
		givenOff: { value: new Vector2(...gives) },
		edge: { value: new Vector4(...edge) },
		mirrored: { value: new Vector4(...(mirrors ?? [0, 0, 0]), mirrors ? 1 : 0) }
	};
}

/**
 * What the game's shader lays over the colours of a material (`userData.painted`, made in files.ts from what the model
 * tells). `layers`: pictures by which the colour is multiplied, each over a set of places of its own (`uv`), maybe only on
 * some columns of the strip, `times` as bright. `ink`: a picture of marks: a channel of it paints with a column of the
 * strip where it is above the first of the `steps`, and that colour times `edge` down to the second; its green, over
 * another set, is a line of the colour `line` above the third. `under`: the lines lie under what is painted.
 * `up`: the sun shines on it as on level ground.
 */
export type Painted = {
	layers: { map: Texture; uv: number; slots: number[] | null; times: number }[];
	ink: { map: Texture; uv: [number, number]; paint: [channel: number, slot: number][]; steps: [number, number, number]; edge: number; line: Three; under: boolean } | null;
	up: boolean;
};
const PAINTS = 2;
/**
 * What the shader of a few materials does besides: made by own.ts, flowing.ts and moving.ts, which are loaded only with a
 * model that needs them (`userData.programs`, filled in files.ts). `key`: what tells two programs apart. `vertex.moves`: changes
 * `transformed`. Of a point, in this order: `colour` before its layers and `over` after them, both on `diffuseColor`, `facing`
 * on `normal`, `seen` where the way a point looks is known, `light` on all the light that `falling` has.
 */
export type Program = {
	key: string;
	uniforms: Record<string, { value: unknown }>;
	vertex?: { head: string; body?: string; moves?: string };
	head?: string; colour?: string; over?: string; facing?: string; seen?: string; light?: string;
	/** Its pictures, which go with it. */
	maps: Texture[];
	/** It changes with `seconds`. */
	stirs: boolean;
};
/** Always in the same order, whichever was loaded first. */
export const programsOf = ({ userData: { programs } }: Material): Program[] => ['moves', 'flows', 'own'].flatMap((name) => (programs as Record<string, Program> | undefined)?.[name] ?? []);
/**
 * Light of its own (glTF `extras`), read from the game. `shines`: a linear colour in the place of all light around it, that
 * goes evenly up to `more` above itself and back, `often` times a second. `moon`: by night it gives so many times the
 * brightness of the moon's colour of its own colour, besides the moonlight itself.
 */
export type OwnLight = { shines?: { rgb: Three; more: number; often: number }; moon?: number };
const ownLightOf = ({ shines, moon = 0 }: OwnLight) => ({
	shinesIn: { value: new Vector4(...(shines?.rgb ?? [0, 0, 0]), shines ? 1 : 0) },
	shinesMore: { value: new Vector2(shines?.more ?? 0, shines?.often ?? 0) },
	moonlit: { value: moon }
});
/** What a light of its own that comes and goes is at a moment, in parts of its least. The same as in `BODY` below. */
export const shiningAt = (seconds: number, { more, often }: { more: number; often: number }): number => 1 + more * (0.5 + 0.5 * Math.sin(2 * Math.PI * often * seconds));
/** What a light is at a moment whose brightness comes and goes in `waves`, in parts of its middle. */
export const wavingAt = (seconds: number, waves: [much: number, often: number][] = []): number => waves.reduce((all, [much, often]) => all * (1 + much * Math.sin(often * seconds)), 1);
/** Whether something of this material changes with time. */
export const isStirring = (material: Material): boolean => programsOf(material).some(({ stirs }) => stirs) || ((material.userData as OwnLight).shines?.more ?? 0) > 0;
/** The parts of a program that lay it over the colour. The numbers are uniforms, so that few programs are needed. */
function paintingOf(painted: Painted | undefined) {
	const { layers = [], ink = null, up = false } = painted ?? {};
	const sets = [...new Set([...layers.map((l) => l.uv), ...(ink?.uv ?? [])])].sort();
	const declared = sets.map((k) => `varying vec2 set${k};`).join('\n');
	const line = 'colour = mix(colour, inkLine, past(inkSteps.z, texture2D(inkMap, set' + ink?.uv[1] + ').g));';
	return {
		key: [layers.map((l) => l.uv), ink && [...ink.uv, ink.under]].join('|'),
		uniforms: {
			sunAbove: { value: up },
			...Object.fromEntries(layers.flatMap(({ map, slots, times }, i) => [[`layerMap${i}`, { value: map }], [`layerTimes${i}`, { value: times }], [`layerSlots${i}`, { value: slots ? slots.reduce((bits, slot) => bits | (1 << slot), 0) : -1 }]])),
			...(ink && {
				inkMap: { value: ink.map },
				inkSteps: { value: new Vector3(...ink.steps) },
				inkEdge: { value: ink.edge },
				inkLine: { value: new Vector3(...ink.line) },
				inkPaint: { value: Array.from({ length: PAINTS }, (_, i) => new Vector2(...(ink.paint[i] ?? [0, -1]))) }
			})
		},
		vertex: {
			head: sets.map((k) => `${k > 0 ? `#ifndef USE_UV${k}\nattribute vec2 uv${k};\n#endif\n` : ''}varying vec2 set${k};`).join('\n'),
			body: sets.map((k) => `set${k} = uv${k > 0 ? k : ''};`).join('\n')
		},
		head: `${declared}
${layers.map((_, i) => `uniform sampler2D layerMap${i};\nuniform float layerTimes${i};\nuniform int layerSlots${i};`).join('\n')}
${ink ? `uniform sampler2D inkMap;\nuniform vec3 inkSteps;\nuniform float inkEdge;\nuniform vec3 inkLine;\nuniform vec2 inkPaint[${PAINTS}];` : ''}`,
		body: layers.length === 0 && !ink ? '' : `{
	vec3 colour = diffuseColor.rgb;
	int column = 0;
	#ifdef USE_MAP
		column = int(vMapUv.x * float(textureSize(map, 0).x));
	#endif
	${ink?.under ? line : ''}
	${
		ink
			? `#ifdef USE_MAP
	vec4 marks = texture2D(inkMap, set${ink.uv[0]});
	for (int i = 0; i < ${PAINTS}; i++) if (inkPaint[i].y >= 0.0) {
		float mark = inkPaint[i].x < 0.5 ? marks.r : inkPaint[i].x < 1.5 ? marks.g : marks.b;
		vec3 with = texelFetch(map, ivec2(int(inkPaint[i].y), 0), 0).rgb;
		colour = mix(colour, with * mix(inkEdge, 1.0, past(inkSteps.x, mark)), past(inkSteps.y, mark));
	}
	#endif`
			: ''
	}
	${ink && !ink.under ? line : ''}
	${layers.map(({ uv }, i) => `if (((layerSlots${i} >> column) & 1) == 1) colour *= texture2D(layerMap${i}, set${uv}).rgb * layerTimes${i};`).join('\n\t')}
	diffuseColor.rgb = colour;
}
`
	};
}

/** A light by day or by night. */
const byTime = (of: keyof Around) => `(night > 0.0 ? ${vec(NIGHT[of])} : ${vec(NOON[of])})`;
/** Of all the light that comes from a point: what spreads, and what is shown. For the programs of the things and for that of the particles. */
const SHOWN = `/** What of a light spreads over the picture. */
vec3 spreads(vec3 light) { return light * clamp((dot(light, vec3(0.2126, 0.7152, 0.0722)) - ${n(BLOOM.from)}) * 0.5, 0.0, 1.0); }
/** What is shown of all the light that comes from a point, in sRGB, as the game's engine grades it. */
vec3 graded(vec3 falling) {
	vec3 into = vec3(${GRADING.into.map((row) => `dot(falling, ${vec(row)})`).join(', ')});
	float luma = dot(into, ${vec(GRADING.luma)});
	float dark = 1.0 - smoothstep(0.0, ${n(DARK.until)}, luma);
	float bright = smoothstep(${n(BRIGHT.from)}, ${n(BRIGHT.until)}, luma);
	vec3 middle = pow(max(luma + (into - luma) * ${vec(GRADE.saturation)}, 0.0), ${vec(each((i) => 1 / GRADE.gamma[i]))}) * ${vec(GRADE.gain)};
	vec3 seen = (night > 0.0 ? into : pow(max(into, 0.0), vec3(${n(1 / DARK.gamma)})) * ${n(DARK.gain)}) * dark + middle * (1.0 - dark - bright) + into * bright;
	vec3 back = vec3(${GRADING.back.map((row) => `dot(seen, ${vec(row)})`).join(', ')});
	return clamp(sRGBTransferOETF(vec4(max(back, 0.0), 1.0)).rgb, 0.0, 1.0);
}
`;
/** What the programs need for the light. Their `vViewPosition`: to the eye. */
export const HEAD = `
#define SUN_TINT ${vec(times(1 / 1.7, NOON.sun))}
#define MOON_TINT ${vec(times(1 / 1.7, NIGHT.sun))}
uniform int phase;
uniform mat4 toBeam;
uniform float beamShare;
uniform float beamLift;
uniform float beamSlack;
uniform float contactFrom;
uniform float contactHigh;
uniform sampler2D beamDepth;
uniform sampler2D lightHere;
uniform vec2 lightSize;
/** How far away the nearest and the farthest of all things are, in metres. */
uniform vec2 reach;
/** So much of a distance does not count, in metres: see "stand". */
uniform float beyond;
uniform vec3 sunFrom;
uniform vec3 upwards;
uniform float night;
uniform sampler2D spreadHere;
uniform bool isSpread;
uniform float lampOn;
uniform vec3 lampAt[${LAMPS}];
uniform vec3 lampColour[${LAMPS}];
uniform float lampRadius[${LAMPS}];
uniform float lampExponent[${LAMPS}];
uniform float lampGloss[${LAMPS}];
uniform int placed;
uniform vec3 placedAt[${PLACED}];
uniform vec3 placedColour[${PLACED}];
uniform float placedRadius[${PLACED}];
uniform vec3 placedAlong[${PLACED}];
uniform vec2 placedCone[${PLACED}];
uniform vec3 glows[4];
uniform int shineSlots;
uniform float shineTimes;
uniform bool shineInPattern;
uniform float own;
uniform float strongHere;
uniform bool asRead;
uniform bool sunAbove;
uniform vec4 gloss[${PARTS_MOST}];
uniform float glossSlot[${PARTS_MOST}];
uniform float glossTimes[${PARTS_MOST}];
uniform vec2 givenOff;
uniform vec4 edge;
uniform vec4 mirrored;
uniform float seconds;
uniform vec4 shinesIn;
uniform vec2 shinesMore;
uniform float moonlit;
/** 0 below the edge, 1 above it; between them only as much as one point of the picture is wide. */
float past(float edge, float value) {
	float wide = clamp(fwidth(value), 0.0001, 0.1);
	return smoothstep(edge - wide * 0.7, edge + wide * 0.7, value);
}
/**
 * What a colour gives back of a white light that comes "from" there, without its shadow: what is lit, and the spot of its
 * gloss, "strong" times. "facing": the way the face looks. "shape": that of the gloss, 0 for none.
 */
vec3 struck(vec3 colour, float metal, float shape, vec3 facing, vec3 from, vec3 toEye, float strong) {
	float part = 1.0;
	vec3 spot = vec3(0.0);
	if (shape > 0.0) {
		shape = clamp(shape, 0.001, 1.0);
		vec3 between = normalize(from + toEye);
		spot = mix(vec3(0.08 * shape), colour, metal) * past(0.9, pow(max(dot(facing, between), 0.0), 2.0 / shape - 2.0)) * (1.0 - shape) * 4.0 / (shape * PI);
		vec3 leaning = normalize(facing + 0.1 * (facing - toEye * dot(facing, toEye)));
		if (metal > 0.0) part = 1.0 - metal * 0.5 * past(0.85, pow(abs(dot(leaning, between)), 2.0 / shape - 2.0));
	}
	return colour * (1.0 - metal) * part * past(0.2, dot(facing, from)) + spot * strong;
}
/** What a colour gives back of the light of all lamps. */
vec3 lampsOn(vec3 colour, float metal, float shape, vec3 facing, vec3 toEye) {
	vec3 all = vec3(0.0);
	for (int i = 0; i < ${LAMPS}; i++) {
		vec3 to = lampAt[i] + vViewPosition;
		// No branch around it: what is between two points of the picture is asked in it.
		float there = pow(max(1.0 - dot(to, to) / (lampRadius[i] * lampRadius[i]), 0.0), lampExponent[i]);
		all += lampColour[i] * lampOn * there * struck(colour, metal, shape, facing, normalize(to), toEye, lampGloss[i]);
	}
	return all;
}
/** And of the lights that the thing itself has. */
vec3 placedOn(vec3 colour, vec3 facing) {
	vec3 all = vec3(0.0);
	for (int i = 0; i < ${PLACED}; i++) {
		if (i >= placed) break;
		vec3 to = placedAt[i] + vViewPosition;
		float far = dot(to, to);
		float share = far / (placedRadius[i] * placedRadius[i]);
		float edge = max(1.0 - share * share, 0.0);
		vec3 from = normalize(to);
		float cone = clamp((dot(-from, placedAlong[i]) - placedCone[i].x) * placedCone[i].y, 0.0, 1.0);
		all += placedColour[i] * edge * edge / (far + 0.0001) * cone * cone * past(0.2, dot(facing, from));
	}
	return colour * all * lampOn;
}
#ifdef IS_GROUND
uniform sampler2D contact;
uniform mat4 toContact;
/** How much what stands here darkens the ground. At the edge of the picture there is none of it, so that it is never cut off. */
float contactHere() {
	vec2 at = (toContact * vec4(-vViewPosition, 1.0)).xy * 0.5 + 0.5;
	if (any(lessThan(at, vec2(0.0))) || any(greaterThan(at, vec2(1.0)))) return 0.0;
	vec2 beside = min(gl_FragCoord.xy, lightSize - gl_FragCoord.xy) / min(lightSize.x, lightSize.y);
	return texture2D(contact, at).r * smoothstep(0.0, ${n(CONTACT.fades)}, min(beside.x, beside.y));
}
#endif
/** How much of the sun is seen. */
float sunAt() {
	vec4 here = texture2D(lightHere, gl_FragCoord.xy / lightSize);
	// At the edge of a thing its light may not have been measured in this point, but beside it.
	if (here.a < 0.5) for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) here += texture2D(lightHere, (gl_FragCoord.xy + vec2(x, y)) / lightSize);
	return here.a < 0.5 ? 1.0 : here.r / here.a;
}
/** How much of the sun comes to a point of the shadow map from its present direction. */
float openAt(vec3 at) {
	bool inside = all(greaterThan(at, vec3(0.0))) && all(lessThan(at, vec3(1.0)));
	return inside ? step(at.z - beamSlack, texture2D(beamDepth, at.xy).r) : 1.0;
}
vec3 bent(vec3 c) {
	vec3 soft = 1.0 - ${n(1 - TONE.knee)} * exp((${n(TONE.knee)} - max(c, ${n(TONE.knee)})) / ${n(1 - TONE.knee)});
	return mix(soft, c, vec3(lessThan(c, vec3(${n(TONE.knee)}))));
}
/** How far a (linear) colour is spread. */
float held(vec3 colour, float strong) {
	float weak = 1.0 - min(min(colour.r, colour.g), colour.b) / max(dot(colour, ${vec(PARTS)}), 0.000001);
	if (weak <= ${n(MEASURED.weak)}) return strong;
	float least = mix(strong * ${n(MEASURED.weak)}, 1.0, (weak - ${n(MEASURED.weak)}) / ${n(1 - MEASURED.weak)}) / weak;
	return mix(strong, least, clamp((max(max(colour.r, colour.g), colour.b) - ${n(MEASURED.until)}) / ${n(MEASURED.none - MEASURED.until)}, 0.0, 1.0));
}
/** What is shown of all the light that comes from a point, in sRGB. */
vec3 shownOf(vec3 falling, float spread) {
	vec3 seen = falling * ${n(TONE.bright)};
	return bent(sRGBTransferOETF(vec4(max(mix(vec3(dot(seen, ${vec(PARTS)})), seen, spread), 0.0), 1.0)).rgb);
}
/** What is shown of a (linear) colour in this light, in sRGB. */
vec3 toned(vec3 colour, vec3 light, float strong) {
	${
		TONE.linear
			? `return shownOf(colour * light, held(colour, strong));`
			: `return bent(sRGBTransferOETF(vec4(colour, 1.0)).rgb * ${n(TONE.bright)}) * light;`
	}
}
vec3 toned(vec3 colour, vec3 light) { return toned(colour, light, strongHere); }
/** What the rim shows of the sky, the horizon and the ground, by how far a face looks up. */
vec3 aroundOn(float up) {
	return clamp(up * ${byTime('sky')}, 0.0, 1.0) + clamp(-up * ${byTime('ground')}, 0.0, 1.0) + ${byTime('horizon')};
}
${SHOWN}#ifdef USE_EMISSIVEMAP
/**
 * The game's picture of the surroundings, which its metal reflects: the six sides of a cube beside each other, in the
 * order and the axes of the game (z up). It turns with the sun around the level line that the sun's way crosses (the
 * shared settings "sunAxis" and "sunRot"; without a turn the sun stands overhead), so it is turned here by this sun.
 */
float around(vec3 to) {
	vec3 side = normalize(sunFrom - upwards * dot(sunFrom, upwards));
	vec3 at = vec3(dot(to, cross(upwards, side)), dot(to, side), dot(to, upwards));
	float high = dot(sunFrom, upwards);
	float low = sqrt(max(1.0 - high * high, 0.0));
	at.yz = vec2(at.y * high - at.z * low, at.y * low + at.z * high);
	vec3 far = abs(at);
	float face = far.x >= far.y && far.x >= far.z ? (at.x > 0.0 ? 0.0 : 1.0) : far.y >= far.z ? (at.y > 0.0 ? 2.0 : 3.0) : at.z > 0.0 ? 4.0 : 5.0;
	vec2 on = face < 2.0 ? vec2(face == 0.0 ? -at.z : at.z, -at.y) / far.x : face < 4.0 ? vec2(at.x, face == 2.0 ? at.z : -at.z) / far.y : vec2(face == 4.0 ? at.x : -at.x, -at.y) / far.z;
	on = clamp(on * 0.5 + 0.5, 0.01, 0.99);
	return texture2D(emissiveMap, vec2((face + on.x) / 6.0, on.y)).r;
}
#endif
`;
/** What a plain colour shows of all light, where nothing stands in its way: for what is no part of a thing. `facing`: as the camera sees it. */
export const LIT = `
vec3 litHere(vec3 colour, vec3 facing) {
	vec3 toEye = normalize(vViewPosition);
	return colour * (${byTime('horizon')} + (night > 0.0 ? 0.0 : ${n(EVEN)})) + struck(colour, 0.0, 0.0, facing, sunFrom, toEye, 1.0) * ${byTime('sun')} + lampsOn(colour, 0.0, 0.0, facing, toEye) + (placed > 0 ? placedOn(colour, facing) : vec3(0.0));
}`;
const BODY = `
if (phase == 0) { gl_FragColor = vec4(normal, vViewPosition.z); return; }
if (phase == 4) { gl_FragColor = vec4(toned(diffuseColor.rgb, vec3(1.0 + own + givenOff.y)), 1.0); return; }
if (phase == 1) { gl_FragColor = vec4(0.0); return; }
if (phase == 2) {
	vec3 at = (toBeam * vec4(normal * beamLift - vViewPosition, 1.0)).xyz * 0.5 + 0.5;
	gl_FragColor = vec4(openAt(at), 0.0, 0.0, 1.0) * beamShare;
	return;
}
if (phase == 5) {
	float high = clamp((vViewPosition.z - contactFrom) / contactHigh, 0.0, 1.0);
	gl_FragColor = vec4((1.0 - high) * (1.0 - high), 0.0, 0.0, 1.0);
	return;
}
float light = sunAt();
float open = asRead && night == 0.0 ? 1.0 : smoothstep(0.35, 0.65, light);
// For some leaves the sun shines as on level ground, whichever way they look.
vec3 toSun = sunAbove ? upwards : normal;
#ifdef IS_GROUND
	// Nothing but the soft shadow: the lamps do not shine on the ground, because neither its colour nor its place is the game's.
	gl_FragColor = vec4(sRGBTransferEOTF(vec4(0.13, 0.13, 0.21, 1.0)).rgb, ${n(CONTACT.dark)} * contactHere());
#else
	vec3 colour = diffuseColor.rgb;
	vec3 toEye = normalize(vViewPosition);
	// The rim and what a metal mirrors go by the way its outer side looks, also where one sees the inner one.
	vec3 outer = normal;
	#ifdef DOUBLE_SIDED
		if (asRead) outer *= faceDirection;
	#endif
	float facing = max(dot(outer, toEye), 0.0);
	// Of the material in this point: how much of a metal, the shape of the gloss, the power and the strength of the rim.
	vec4 of = vec4(0.0);
	float times = 1.0;
	float slotHere = -4.0;
	#ifdef USE_MAP
		slotHere = floor(vMapUv.x * float(textureSize(map, 0).x));
	#endif
	bool marked = false;
	#ifdef USE_METALNESSMAP
		marked = texture2D(metalnessMap, vMetalnessMapUv).b > 0.5;
	#endif
	for (int i = 0; i < ${PARTS_MOST}; i++) if (glossSlot[i] == ${n(ALL)} || glossSlot[i] == slotHere || (marked && glossSlot[i] == ${n(MARKED)})) { of = gloss[i]; times = glossTimes[i]; }
	float metal = min(of.x * 0.5, 1.0);
	float high = dot(outer, upwards);
	float rest = 1.0 - of.x * 0.5;
	float turned = clamp((pow(max(1.0 - facing, 0.0001), of.z) - of.x * 0.5) / (abs(rest) < 0.0001 ? 0.0001 : rest), 0.0, 1.0);
	vec3 rim = asRead ? aroundOn(high) : ${vec(AROUND.horizon)} + max(high, 0.0) * ${vec(AROUND.sky)} + max(-high, 0.0) * ${vec(AROUND.ground)};
	rim *= of.w * smoothstep(0.0, 1.0, turned) * 0.25;
	vec3 sunLight = asRead ? ${byTime('sun')} : 1.0 - ${vec(DIM)};
	vec3 given = (asRead ? ${byTime('horizon')} + (night > 0.0 ? 0.0 : ${n(EVEN)}) : ${vec(DIM)}) * colour + rim;
	#ifdef USE_EMISSIVEMAP
		given += 2.0 * mix(colour + 0.2, mirrored.rgb, mirrored.a) * around(reflect(-toEye, outer)) * (asRead ? ${byTime('ground')} : ${vec(AROUND.ground)}) * of.x;
	#endif
	if (shinesIn.a > 0.0) given = shinesIn.rgb * (1.0 + shinesMore.x * (0.5 + 0.5 * sin(${n(2 * Math.PI)} * shinesMore.y * seconds)));
	else if (night > 0.0) given += colour * moonlit * ${n(MOONLIT)};
	float alpha = diffuseColor.a;
	// What glows by itself: the game makes all light but that of the sun so many times as strong.
	float shining = 1.0;
	#ifdef USE_MAP
		if (shineInPattern) {
			shining += (shineTimes - 1.0) * clamp((1.0 - alpha) * 255.0 / 127.0, 0.0, 1.0);
			alpha = 1.0;
		} else if (shineSlots != 0 && ((shineSlots >> int(slotHere)) & 1) == 1) shining = shineTimes;
	#endif
	#ifdef USE_ALPHATEST
		// What is cut is there or it is not.
		alpha = 1.0;
	#endif
	if (asRead) times = max(times, shining);
	// What the lamp itself has of it, on and off: less than all of it where it is off.
	for (int i = 0; i < 4; i++) if (glows[i].x == slotHere) times = mix(glows[i].z, glows[i].y, lampOn) * shining;
	vec3 falling = given * givenOff.x * times + (givenOff.y + own) * colour + struck(colour, metal, of.y, toSun, sunFrom, toEye, 1.0) * open * sunLight;
	falling += edge.rgb * past(edge.a, 1.0 - facing);
	#ifdef OWN_GLOW
		falling += ownGlow;
	#endif
	falling += lampsOn(colour, metal, of.y, normal, toEye);
	if (placed > 0) falling += placedOn(colour, normal);
	if (phase == 7) { gl_FragColor = vec4(falling, alpha); return; }
	if (phase == 6) { gl_FragColor = vec4(spreads(falling), alpha); return; }
	if (isSpread) falling += texture2D(spreadHere, gl_FragCoord.xy / lightSize).rgb;
	vec3 shown = asRead ? graded(falling) : shownOf(falling, held(colour, strongHere));
	// The one lamp that was measured by night keeps more of its weakest channel than other things do.
	if (!asRead && shining > 1.0) shown = max(shown, toned(diffuseColor.rgb * shining, ${vec(DIM)}, 1.0));
	gl_FragColor = vec4(sRGBTransferEOTF(vec4(shown, 1.0)).rgb, alpha);
#endif
`;
/**
 * The pattern of a glider: a sheet, in the place of the one for shade, says where the colours 1, 0 and 2 of the strip lie
 * over each other, in this order. Where one ends the game leaves a thin black line.
 */
const MARKS = `
#if defined(USE_AOMAP) && defined(USE_MAP) && !defined(OWN_GLOW)
{
	vec3 marks = texture2D(aoMap, vAoMapUv).rgb;
	vec3 soft = max(fwidth(marks), vec3(0.004));
	vec3 on = clamp((marks - 0.5) / soft + 0.5, 0.0, 1.0);
	vec3 line = max(clamp((marks - 0.2) / soft + 0.5, 0.0, 1.0) - on, 0.0);
	diffuseColor.rgb = mix(diffuseColor.rgb, texelFetch(map, ivec2(1, 0), 0).rgb, on.r);
	diffuseColor.rgb = mix(diffuseColor.rgb, texelFetch(map, ivec2(0, 0), 0).rgb, on.b);
	diffuseColor.rgb = mix(diffuseColor.rgb, texelFetch(map, ivec2(2, 0), 0).rgb, on.g);
	diffuseColor.rgb *= (1.0 - line.r * (1.0 - on.b) * (1.0 - on.g)) * (1.0 - line.b * (1.0 - on.g)) * (1.0 - line.g);
}
#endif
`;
/**
 * The lines of the game's preview, from its two shaders for them: in a picture that is 1024 points high, the radius in
 * points; from where to where (in centimetres and in the difference of the ways to look) a line begins; how much of the
 * distance is added to that; and how far away, in centimetres, there is none any more.
 */
const GAME = {
	height: 1024,
	depth: { radius: 1, from: 4, to: 5, share: 0.01 },
	fine: { from: 0.5, to: 0.6, gone: 2000 },
	edge: { radius: 1.5, from: 0.5, to: 1, gone: 4000 }
} as const;
/**
 * `asRead`: those. Else, for a resident, drawn after pictures of the game:
 * lines where the depth jumps or two faces meet in an edge. A round face turns too, but little from one point to the
 * next. `shape`: the way each point faces and how far away it is. `colours`: of each point, in the sun.
 */
const LINES = {
	vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
	fragmentShader: `
uniform sampler2D shape;
uniform sampler2D colours;
uniform vec2 size;
uniform float wide;
uniform float reach;
uniform float beyond;
uniform bool asRead;
const float NOWHERE = 1000000.0;
/** How far away a point is, in centimetres, and the way it looks: behind everything there is nothing. */
vec4 behind(vec2 by) { vec4 one = texture2D(shape, (gl_FragCoord.xy + by) / size); return one.a > 0.0 ? vec4(one.xyz, (one.a - beyond) * 100.0) : vec4(vec3(-1.0), NOWHERE); }
/** Four times this point without the four beside it. */
vec4 against(vec4 here, float by) { return 4.0 * here - behind(vec2(by, 0.0)) - behind(vec2(-by, 0.0)) - behind(vec2(0.0, by)) - behind(vec2(0.0, -by)); }
vec4 at(vec2 by) { return texture2D(shape, (gl_FragCoord.xy + by) / size); }
void main() {
	vec4 here = at(vec2(0.0));
	if (asRead) {
		if (here.a == 0.0) discard;
		vec4 point = behind(vec2(0.0));
		// The radius of the lines is that of the game, in a picture that is as high as its own.
		float one = size.y / ${n(GAME.height)};
		// Less than a point beside this one there is nothing else to see: then the line is as much paler as it is too wide.
		vec2 beside = max(vec2(${n(GAME.depth.radius)}, ${n(GAME.edge.radius)}) * one, 1.0);
		vec2 pale = min(vec2(${n(GAME.depth.radius)}, ${n(GAME.edge.radius)}) * one, 1.0);
		vec4 near = against(point, beside.x);
		float least = min(point.a, min(min(behind(vec2(beside.x, 0.0)).a, behind(vec2(-beside.x, 0.0)).a), min(behind(vec2(0.0, beside.x)).a, behind(vec2(0.0, -beside.x)).a)));
		float jump = smoothstep(${n(GAME.depth.from)}, ${n(GAME.depth.to)}, near.a - least * ${n(GAME.depth.share)}) * pale.x;
		float fine = max(1.0 - smoothstep(${n(GAME.fine.from)}, ${n(GAME.fine.to)}, length(near.xyz)) * pale.x, min(point.a / ${n(GAME.fine.gone)}, 1.0));
		float edge = max(1.0 - smoothstep(${n(GAME.edge.from)}, ${n(GAME.edge.to)}, length(against(point, beside.y).xyz)) * pale.y, min(point.a / ${n(GAME.edge.gone)}, 1.0));
		float left = (1.0 - jump) * fine * edge;
		if (left > 0.999) discard;
		// It takes light away, and what is here is no longer light but a colour.
		gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - pow(left, 1.0 / 2.2));
		return;
	}
	float outer = 0.0;
	float inner = 0.0;
	// A line has the colour of what is in front.
	vec2 front = vec2(0.0);
	float nearest = here.a > 0.0 ? here.a : 1e9;
	for (int i = 0; i < 8; i++) {
		float angle = float(i) * 0.785398;
		vec2 to = vec2(cos(angle), sin(angle));
		vec4 there = at(to * wide);
		if (there.a > 0.0 && there.a < nearest - reach * 0.002) { nearest = there.a; front = to * wide; }
		if ((here.a == 0.0) != (there.a == 0.0)) { outer += 0.34; continue; }
		if (here.a == 0.0) continue;
		vec4 opposite = at(-to * wide);
		if (opposite.a == 0.0) continue;
		// On a flat face the depth goes on evenly, however it lies.
		float jump = (there.a + opposite.a - 2.0 * here.a) / reach;
		inner += 0.3 * smoothstep(0.012, 0.03, jump);
		vec4 beside = at(to);
		if (beside.a > 0.0) inner += 0.22 * smoothstep(0.35, 0.6, 1.0 - dot(here.xyz, beside.xyz));
	}
	float dark = max(min(outer, 1.0) * 0.95, min(inner, 1.0) * 0.7);
	if (dark == 0.0) discard;
	vec3 own = texture2D(colours, (gl_FragCoord.xy + front) / size).rgb;
	gl_FragColor = vec4(own * own * 0.42, dark);
}`
};

/** `sun`: number of directions. `map`: points along a shadow map. `line`: width of the lines for each 1000 points of height. */
export type Quality = { sun: number; map: number; line: number };
/** While it is turned. */
export const MOVING: Quality = { sun: 3, map: 1024, line: 1.6 };
export const RESTING: Quality = { sun: 12, map: 2048, line: 1.6 };
export const PICTURE: Quality = { sun: 16, map: 2048, line: 1.6 };

/** `at`: in the scene. `colour`: times how strong it is. `gloss`: how strong the spots of its light are, beside that; 1, if nothing is said. */
export type Lamp = { at: Vector3; colour: Color; radius: number; exponent: number; gloss?: number };
/** A light of the thing itself: see `PlacedLight`. `along`: where a spot shines, in the scene. */
export type Placed = { at: Vector3; colour: Color; radius: number; along?: { to: Vector3; inner: number; outer: number } };
/** `on`: how much of the lamps, 0 to 1. Those after the first `LAMPS` are left out. */
export type Lamps = { on: number; lamps: Lamp[]; placed?: Placed[] };
/** Something before the things that is light by itself and hides a part of what is behind it. It draws both, premultiplied, into what the renderer is set to. `fades`: it goes on beyond the picture at the top and gets less towards it. */
export type Burning = { fades: boolean; draw(renderer: WebGLRenderer, camera: PerspectiveCamera, shape: Texture, size: Vector2, light: Record<string, { value: unknown }>): void };
/** The colour of the page behind a thing by day, in sRGB. Only how strongly a light before it is graded depends on it. */
const PAGE = [0.87, 0.89, 0.93] as const;
/** A column of the strip of a material that is so many times as bright, on and off. */
export type Glow = { slot: number; on: number; off: number };

/** Draws `scene` in this light. No other light may be in it, and only materials of the kind `MeshStandardMaterial`. `who`: what the scene shows. `hasSpread`: bright light spreads; the game's small pictures in its lists have none of that. */
export function openLight(renderer: WebGLRenderer, scene: Scene, who: keyof typeof STRONG = 'thing', hasSpread = true) {
	const uniforms = {
		strongHere: { value: STRONG[who] },
		phase: { value: 0 },
		toBeam: { value: new Matrix4() },
		beamShare: { value: 1 },
		beamLift: { value: 0 },
		beamSlack: { value: 0 },
		contact: { value: null as WebGLRenderTarget['texture'] | null },
		toContact: { value: new Matrix4() },
		contactFrom: { value: 0 },
		contactHigh: { value: 1 },
		beamDepth: { value: null as DepthTexture | null },
		lightHere: { value: null as WebGLRenderTarget['texture'] | null },
		lightSize: { value: new Vector2() },
		sunFrom: { value: new Vector3() },
		reach: { value: new Vector2() },
		beyond: { value: 0 },
		upwards: { value: new Vector3() },
		night: { value: 0 },
		spreadHere: { value: null as WebGLRenderTarget['texture'] | null },
		isSpread: { value: false },
		asRead: { value: who === 'thing' },
		seconds: { value: 0 },
		stirs: { value: false },
		lampOn: { value: 0 },
		lampAt: { value: Array.from({ length: LAMPS }, () => new Vector3()) },
		lampColour: { value: Array.from({ length: LAMPS }, () => new Color()) },
		lampRadius: { value: Array.from({ length: LAMPS }, () => 1) },
		lampExponent: { value: Array.from({ length: LAMPS }, () => 1) },
		lampGloss: { value: Array.from({ length: LAMPS }, () => 1) },
		placed: { value: 0 },
		placedAt: { value: Array.from({ length: PLACED }, () => new Vector3()) },
		placedColour: { value: Array.from({ length: PLACED }, () => new Color()) },
		placedRadius: { value: Array.from({ length: PLACED }, () => 1) },
		placedAlong: { value: Array.from({ length: PLACED }, () => new Vector3()) },
		placedCone: { value: Array.from({ length: PLACED }, () => new Vector2()) }
	};
	let burning: Burning | null = null;
	const glows = new WeakMap<Material, { value: Vector3[] }>();
	const glowOf = (material: Material) => {
		if (!glows.has(material)) glows.set(material, { value: Array.from({ length: 4 }, () => new Vector3(-1, 0, 0)) });
		return glows.get(material)!;
	};
	const shines = new WeakMap<Material, { shineSlots: { value: number }; shineTimes: { value: number }; shineInPattern: { value: boolean }; own: { value: number } }>();
	const shineOf = (material: Material) => {
		if (!shines.has(material)) shines.set(material, { shineSlots: { value: 0 }, shineTimes: { value: 1 }, shineInPattern: { value: false }, own: { value: 0 } });
		return shines.get(material)!;
	};
	const glosses = new WeakMap<Material, ReturnType<typeof glossOf>>();
	let night = false;
	let lamps: Lamps | null = null;
	const patch = (shader: WebGLProgramParametersWithUniforms, material: Material) => {
		if (!glosses.has(material)) glosses.set(material, glossOf(material.userData.gloss));
		const over = paintingOf(material.userData.painted);
		const more = programsOf(material);
		const all = (of: (one: Program) => string | undefined) => more.map((one) => of(one) ?? '').join('\n');
		Object.assign(shader.uniforms, uniforms, { glows: glowOf(material) }, shineOf(material), glosses.get(material), ownLightOf(material.userData), over.uniforms, ...more.map((one) => one.uniforms));
		const before = (where: string, head: string) => [`#include <${where}>`, `#include <${where}>\n${head}`] as const;
		shader.vertexShader = shader.vertexShader
			.replace('void main() {', `${over.vertex.head}\n${all((one) => one.vertex?.head)}\nvoid main() {\n${over.vertex.body}\n${all((one) => one.vertex?.body)}`)
			.replace(...before('skinning_vertex', all((one) => one.vertex?.moves)));
		shader.fragmentShader = shader.fragmentShader
			.replace('void main() {', `${HEAD}\n${over.head}\n${all((one) => one.head)}\nvoid main() {`)
			.replace(...before('map_fragment', `${MARKS}\n${all((one) => one.colour)}\n${over.body}\n${all((one) => one.over)}`))
			.replace(...before('normal_fragment_maps', all((one) => one.facing)))
			.replace('#include <opaque_fragment>', `${all((one) => one.seen)}\n${BODY.replace('if (phase == 6)', `${all((one) => one.light)}\n\tif (phase == 6)`)}`)
			.replace('#include <colorspace_fragment>', 'gl_FragColor = linearToOutputTexel(gl_FragColor);');
	};
	const ready = new WeakSet<Material>();
	const floor = new MeshStandardMaterial({ transparent: true, depthWrite: false });
	floor.defines = { ...floor.defines, IS_GROUND: '' };
	floor.onBeforeCompile = (shader) => patch(shader, floor);
	const ground = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), floor);
	ground.renderOrder = -1;
	const eye = new OrthographicCamera();
	const lines = new ShaderMaterial({ ...LINES, transparent: true, depthTest: false, depthWrite: false, uniforms: { shape: { value: null }, colours: { value: null }, size: { value: new Vector2() }, wide: { value: 1 }, reach: { value: 1 }, beyond: uniforms.beyond, asRead: { value: false } } });
	const sheet = new Mesh(new PlaneGeometry(2, 2), lines);
	sheet.frustumCulled = false;
	const over = new Scene().add(sheet);
	const blur = new ShaderMaterial({
		vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
		fragmentShader: `
varying vec2 at;
uniform sampler2D from;
// From the middle of the bell to its end, and how many points of it count on each side: 20 are all.
uniform vec2 by;
uniform int count;
void main() {
	float all = 0.0;
	vec4 much = vec4(0.0);
	for (int i = -12; i <= 12; i++) {
		if (i < -count || i > count) continue;
		// The game's own bell.
		float r = 0.05 * float(i);
		float weight = exp(-16.7 * r * r);
		all += weight;
		much += weight * texture2D(from, at + by * r);
	}
	gl_FragColor = much / all;
}`,
		uniforms: { from: { value: null }, by: { value: new Vector2() }, count: { value: 12 } },
		blending: NoBlending,
		depthTest: false,
		depthWrite: false
	});
	const blurred = new Mesh(sheet.geometry, blur);
	blurred.frustumCulled = false;
	const blurring = new Scene().add(blurred);
	/** Lays all bells over each other (`beside` 0), or shows them where no thing is: what is behind it, with this light too. */
	const bells = new ShaderMaterial({
		vertexShader: blur.vertexShader,
		fragmentShader: `
varying vec2 at;
uniform sampler2D from[${BLOOM.bells.length}];
uniform vec3 behind;
uniform float beside;
void main() {
	if (beside == 0.0) {
		gl_FragColor = vec4(${BLOOM.bells.map(({ strong }, i) => `texture2D(from[${i}], at).rgb * ${vec(strong)}`).join(' + ')}, 1.0);
		return;
	}
	vec2 toEdge = min(at, 1.0 - at);
	vec3 light = texture2D(from[0], at).rgb * smoothstep(0.02, ${n(CONTACT.fades)}, min(toEdge.x, toEdge.y));
	// Less than one step of a colour, so that the wide bells have no steps.
	float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
	vec3 room = sRGBTransferEOTF(vec4(behind, 1.0)).rgb;
	vec3 more = sRGBTransferOETF(vec4(room + light, 1.0)).rgb - behind;
	// What is less than half a step changes nothing, so that the edge of the picture is not seen.
	if (max(max(more.r, more.g), more.b) < 0.5 / 255.0) discard;
	more = clamp(more + grain / 255.0, vec3(0.0), 1.0 - behind);
	float much = max(max(more.r / (1.0 - behind.r), more.g / (1.0 - behind.g)), more.b / (1.0 - behind.b));
	if (much <= 0.0) discard;
	gl_FragColor = vec4(sRGBTransferEOTF(vec4(more / much + behind, 1.0)).rgb, much);
	#include <colorspace_fragment>
}`,
		uniforms: { from: { value: [] as (Texture | null)[] }, behind: { value: new Vector3(...BEHIND) }, beside: { value: 0 } },
		transparent: true,
		depthTest: false,
		depthWrite: false
	});
	/**
	 * Lays what burns over the picture. The game does that before it grades the whole; the picture is graded already, so only
	 * the difference is added: where nothing burns there is none, and where all is hidden it is exactly the fire.
	 * `gathers`: instead, what of all that spreads.
	 */
	const fires = new ShaderMaterial({
		vertexShader: blur.vertexShader,
		fragmentShader: `
varying vec2 at;
uniform sampler2D things;
uniform sampler2D fire;
uniform sampler2D spreadHere;
uniform vec3 behind;
uniform float night;
uniform bool gathers;
uniform bool fades;
${SHOWN}
void main() {
	// What goes on beyond the picture at the top gets less towards it. How far below that begins is a number of this site.
	vec4 front = texture2D(fire, at) * (fades ? smoothstep(0.0, 0.2, 1.0 - at.y) : 1.0);
	vec4 thing = texture2D(things, at);
	if (gathers) {
		gl_FragColor = vec4(spreads(thing.rgb * (1.0 - front.a) + front.rgb), max(thing.a, front.a));
		return;
	}
	if (front.a <= 0.0 && front.r + front.g + front.b <= 0.0) discard;
	vec3 beside = texture2D(spreadHere, at).rgb;
	vec3 there = mix(sRGBTransferEOTF(vec4(behind, 1.0)).rgb, thing.rgb, min(thing.a, 1.0));
	vec3 more = graded(there * (1.0 - front.a) + front.rgb + beside) - graded(there + beside) * (1.0 - front.a);
	gl_FragColor = vec4(max(more, 0.0), front.a);
}`,
		uniforms: { things: { value: null as Texture | null }, fire: { value: null as Texture | null }, spreadHere: { value: null as Texture | null }, behind: { value: new Vector3() }, night: uniforms.night, gathers: { value: false }, fades: { value: true } },
		transparent: true,
		blendSrc: OneFactor,
		blendDst: OneMinusSrcAlphaFactor,
		depthTest: false,
		depthWrite: false
	});
	const fireSheet = new Mesh(sheet.geometry, fires);
	fireSheet.frustumCulled = false;
	const firing = new Scene().add(fireSheet);
	const spread = new Mesh(sheet.geometry, bells);
	spread.frustumCulled = false;
	const spreading = new Scene().add(spread);
	const targets = new Map<string, WebGLRenderTarget>();
	const targetOf = (name: string, width: number, height: number) => {
		const old = targets.get(name);
		if (old?.width === width && old.height === height) return old;
		old?.depthTexture?.dispose();
		old?.dispose();
		const isMap = name === 'map';
		const filter = /^(contact|bell|spread|fire)/.test(name) ? LinearFilter : NearestFilter;
		const many = name === 'spread-from';
		const made = new WebGLRenderTarget(width, height, { minFilter: many ? LinearMipmapLinearFilter : filter, magFilter: filter, generateMipmaps: many, ...(!isMap && { type: HalfFloatType }) });
		if (isMap) made.depthTexture = new DepthTexture(width, height, UnsignedIntType);
		targets.set(name, made);
		return made;
	};

	/** Every material of the scene has this light before it is drawn for the first time. */
	const know = (material: MeshStandardMaterial) => {
		if (ready.has(material)) return;
		ready.add(material);
		material.onBeforeCompile = (shader) => patch(shader, material);
		// Materials with other pictures over their colour have another program.
		material.customProgramCacheKey = () => [paintingOf(material.userData.painted), ...programsOf(material)].map(({ key }) => key).join(' ');
		material.needsUpdate = true;
	};
	/**
	 * Has the programs of the scene made for the graphics while the page goes on. Without it the first drawing waits for all
	 * of them, for seconds on a slow device. There are two of each: `steps` draws into a target first and then the picture.
	 */
	async function prepare(camera: PerspectiveCamera | OrthographicCamera): Promise<void> {
		const target = renderer.getRenderTarget();
		const seen: [MeshStandardMaterial, Blending][] = [];
		scene.traverseVisible((mesh) => {
			if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)) return;
			know(mesh.material);
			if (!mesh.material.transparent) seen.push([mesh.material, mesh.material.blending]);
		});
		scene.add(ground);
		// As they are when `steps` draws with them for the first time, because this decides which program it is.
		for (const [material] of seen) material.blending = NoBlending;
		renderer.setRenderTarget(targetOf('map', MOVING.map, MOVING.map));
		renderer.compile(scene, camera);
		for (const [material, own] of seen) material.blending = own;
		renderer.setRenderTarget(target);
		renderer.compile(scene, camera);
		renderer.compile(over, camera);
		renderer.compile(blurring, camera);
		renderer.compile(spreading, camera);
		if (burning) renderer.compile(firing, camera);
		scene.remove(ground);
		const programs = [...(renderer.info.programs ?? [])] as unknown as { isReady(): boolean }[];
		// Longer than this nobody waits: then the drawing does.
		for (const end = performance.now() + 10_000; performance.now() < end && !programs.every((p) => p.isReady()); ) await new Promise((next) => setTimeout(next, 16));
	}
	/**
	 * `bounds`: all that is in the scene. `floorAt`: the height of the ground that takes the shadows, null for none.
	 * It draws into what the renderer is set to, the canvas or a target of the caller. Where nothing is, it stays clear.
	 * The last step draws the picture. After each of the others, one for every few directions, the page can do something
	 * else; one that is not finished may be left, and nothing else may be drawn before its end.
	 */
	function* steps(camera: PerspectiveCamera | OrthographicCamera, bounds: Box3, floorAt: number | null, { sun, map, line }: Quality): Generator<void, void> {
		const target = renderer.getRenderTarget();
		const size = target ? new Vector2(target.width, target.height) : renderer.getDrawingBufferSize(new Vector2());
		const own = { autoClear: renderer.autoClear, colour: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha() };
		const solid: MeshStandardMaterial[] = [];
		const layers: Mesh[] = [];
		scene.traverseVisible((mesh) => {
			if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)) return;
			const { material } = mesh;
			// Only what a person wears is bent by a body, and a resident, who has no light of their own.
			shineOf(material).own.value = mesh.geometry.hasAttribute('skinIndex') && who === 'thing' ? OWN : 0;
			know(material);
			if (material.transparent) layers.push(mesh);
			else solid.push(material);
		});
		const middle = bounds.getCenter(new Vector3());
		const radius = Math.max(bounds.getSize(new Vector3()).length() / 2, 0.01) * 1.02;
		ground.position.set(middle.x, floorAt ?? 0, middle.z);
		ground.scale.setScalar(radius * 8);
		const shadows = targetOf('map', map, map);
		const light = targetOf('light', size.x, size.y);
		const shape = targetOf('shape', size.x, size.y);
		const colours = targetOf('colours', size.x, size.y);
		uniforms.lightSize.value.copy(size);
		uniforms.beamShare.value = 1 / sun;
		uniforms.beamLift.value = (radius / map) * 5;
		uniforms.beamSlack.value = 1.5 / map;
		camera.updateMatrixWorld();
		const away = -middle.clone().applyMatrix4(camera.matrixWorldInverse).z;
		// What moves goes a little beyond the box.
		uniforms.reach.value.set(away - radius * 1.5, away + radius * 1.5);
		// Only around the upright axis: up stays up.
		const ahead = new Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
		const turn = new Matrix4().makeRotationY(Math.atan2(ahead.x, ahead.z));
		const inView = (v: Vector3) => v.transformDirection(camera.matrixWorldInverse);
		uniforms.sunFrom.value.copy(inView(SUN.clone().transformDirection(turn)));
		uniforms.upwards.value.copy(inView(new Vector3(0, 1, 0)));
		uniforms.night.value = night ? 1 : 0;
		uniforms.asRead.value = who === 'thing';
		uniforms.lampOn.value = lamps?.on ?? 0;
		for (let i = 0; i < LAMPS; i++) {
			const lamp = lamps?.lamps[i];
			uniforms.lampColour.value[i]!.copy(lamp?.colour ?? new Color(0));
			if (!lamp) continue;
			uniforms.lampAt.value[i]!.copy(lamp.at).applyMatrix4(camera.matrixWorldInverse);
			uniforms.lampRadius.value[i] = lamp.radius;
			uniforms.lampExponent.value[i] = lamp.exponent;
			uniforms.lampGloss.value[i] = lamp.gloss ?? 1;
		}
		const givers = (lamps?.placed ?? []).slice(0, PLACED);
		uniforms.placed.value = givers.length;
		for (const [i, { at, colour, radius, along }] of givers.entries()) {
			uniforms.placedAt.value[i]!.copy(at).applyMatrix4(camera.matrixWorldInverse);
			uniforms.placedColour.value[i]!.copy(colour);
			uniforms.placedRadius.value[i] = radius;
			// A point shines to all sides: its cone begins behind it.
			const [outer, inner] = along ? [Math.cos(Math.max((along.outer * Math.PI) / 180, (along.inner * Math.PI) / 180 + 0.001)), Math.cos((along.inner * Math.PI) / 180)] : [-3, -2];
			uniforms.placedAlong.value[i]!.copy(along?.to ?? new Vector3(0, -1, 0)).transformDirection(camera.matrixWorldInverse);
			uniforms.placedCone.value[i]!.set(outer, 1 / Math.max(inner - outer, 1e-6));
		}
		const into = (where: WebGLRenderTarget, phase: number, from: PerspectiveCamera | OrthographicCamera, fresh: boolean) => {
			uniforms.phase.value = phase;
			// What is drawn into must not be read at the same time, not even by a part of the program that is not run.
			uniforms.beamDepth.value = phase === 2 ? shadows.depthTexture : null;
			// For the light of the sun the way that each point looks, where that is much work to find out.
			uniforms.lightHere.value = phase === 2 ? shape.texture : null;
			uniforms.spreadHere.value = null;
			renderer.setRenderTarget(where);
			if (fresh) renderer.clear();
			renderer.render(scene, from);
		};
		const plain = { blending: NormalBlending, depthFunc: LessEqualDepth, depthWrite: true };
		const begin = () => {
			renderer.autoClear = false;
			renderer.setClearColor(0x000000, 0);
			for (const mesh of layers) mesh.visible = false;
		};
		/** As the caller had it. */
		const rest = () => {
			for (const material of solid) Object.assign(material, plain);
			for (const mesh of layers) mesh.visible = true;
			renderer.setRenderTarget(target);
			renderer.setClearColor(own.colour, own.alpha);
			renderer.autoClear = own.autoClear;
		};

		begin();
		for (const material of solid) material.blending = NoBlending;
		into(shape, 0, camera, true);
		// The lines of the game need no colours.
		if (!uniforms.asRead.value) into(colours, 4, camera, true);
		into(light, 1, camera, true);
		if (floorAt !== null) {
			const wide = bounds.getSize(new Vector3());
			const half = Math.max(wide.x, wide.z) / 2 + radius * CONTACT.soft * 1.5;
			// From below, looking up.
			eye.position.set(middle.x, floorAt - radius, middle.z);
			eye.up.set(0, 0, 1);
			eye.lookAt(middle.x, floorAt, middle.z);
			Object.assign(eye, { left: -half, right: half, top: half, bottom: -half, near: radius * 0.5, far: radius * (1 + CONTACT.high) });
			eye.updateProjectionMatrix();
			eye.updateMatrixWorld();
			uniforms.contactFrom.value = radius;
			uniforms.contactHigh.value = radius * CONTACT.high;
			uniforms.toContact.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse).multiply(camera.matrixWorld);
			const [seen, across] = [targetOf('contact', CONTACT.points, CONTACT.points), targetOf('contact-across', CONTACT.points, CONTACT.points)];
			into(seen, 5, eye, true);
			const far = (radius * CONTACT.soft) / (half * 2) / 0.4;
			blur.uniforms.count!.value = 8;
			for (const [from, to, x, y] of [[seen, across, far, 0], [across, seen, 0, far]] as const) {
				blur.uniforms.from!.value = from.texture;
				blur.uniforms.by!.value.set(x, y);
				renderer.setRenderTarget(to);
				renderer.render(blurring, eye);
			}
			uniforms.contact.value = seen.texture;
		}
		// By day no thing has the shadow of another one, nor its own.
		for (const [i, from] of directions(uniforms.asRead.value && !night ? 0 : sun).entries()) {
			if (i % 4 === 3) {
				rest();
				yield;
				begin();
			}
			const to = from.transformDirection(turn);
			eye.position.copy(to).multiplyScalar(radius * 2).add(middle);
			eye.up.set(0, Math.abs(to.y) > 0.99 ? 0 : 1, Math.abs(to.y) > 0.99 ? 1 : 0);
			eye.lookAt(middle);
			Object.assign(eye, { left: -radius, right: radius, top: radius, bottom: -radius, near: radius * 0.9, far: radius * 3.1 });
			eye.updateProjectionMatrix();
			eye.updateMatrixWorld();
			for (const material of solid) Object.assign(material, plain, { blending: NoBlending });
			into(shadows, 1, eye, true);

			uniforms.toBeam.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse).multiply(camera.matrixWorld);
			for (const material of solid) Object.assign(material, { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, depthFunc: EqualDepth, depthWrite: false });
			into(light, 2, camera, false);
		}
		const isSpread = who === 'thing' && hasSpread;
		const burns = isSpread && burning !== null;
		const spreadAll = targetOf('spread', ...small(size, 320));
		if (isSpread) {
			const source = targetOf('spread-from', ...small(size, 400));
			for (const material of solid) Object.assign(material, plain, { blending: NoBlending });
			for (const mesh of layers) mesh.visible = true;
			uniforms.beamDepth.value = null;
			uniforms.lightHere.value = light.texture;
			const into = (where: WebGLRenderTarget, phase: number) => {
				uniforms.phase.value = phase;
				uniforms.lightSize.value.set(where.width, where.height);
				renderer.setRenderTarget(where);
				renderer.clear();
				renderer.render(scene, camera);
			};
			if (burns) {
				const [things, fire] = [targetOf('fire-things', size.x, size.y), targetOf('fire', size.x, size.y)];
				into(things, 7);
				renderer.setRenderTarget(fire);
				renderer.clear();
				burning!.draw(renderer, camera as PerspectiveCamera, shape.texture, size, uniforms);
				Object.assign(fires.uniforms, { things: { value: things.texture }, fire: { value: fire.texture }, spreadHere: { value: null }, fades: { value: burning!.fades } });
				fires.uniforms.gathers!.value = true;
				fires.blending = NoBlending;
				renderer.setRenderTarget(source);
				renderer.render(firing, eye);
			} else into(source, 6);
			uniforms.lightSize.value.copy(size);
			// Beyond this, at 0.6 of its end, nothing is left of a bell (one part in 400).
			blur.uniforms.count!.value = 12;
			bells.uniforms.from!.value = bellsOf(BLOOM.drawn[night ? 'night' : 'day']).map((wide, i) => {
				// As many points as the bell needs to be even: its middle part has about two.
				const points = small(size, Math.min(Math.ceil(13 / wide), 400));
				const [across, both] = [targetOf(`bell-across-${i}`, ...points), targetOf(`bell-${i}`, ...points)];
				for (const [from, to, x, y] of [[source, across, wide, 0], [across, both, 0, (wide * size.x) / size.y]] as const) {
					blur.uniforms.from!.value = from.texture;
					blur.uniforms.by!.value.set(x, y);
					renderer.setRenderTarget(to);
					renderer.render(blurring, eye);
				}
				return both.texture;
			});
			bells.uniforms.beside!.value = 0;
			bells.blending = NoBlending;
			renderer.setRenderTarget(spreadAll);
			renderer.render(spreading, eye);
		}
		uniforms.isSpread.value = isSpread;
		uniforms.spreadHere.value = spreadAll.texture;
		rest();
		uniforms.phase.value = 3;
		uniforms.beamDepth.value = null;
		uniforms.lightHere.value = light.texture;
		Object.assign(lines.uniforms, { shape: { value: shape.texture }, colours: { value: colours.texture }, size: { value: size }, wide: { value: Math.max((size.y / 1000) * line, 0.75) }, reach: { value: radius }, asRead: { value: uniforms.asRead.value } });
		scene.add(ground);
		ground.visible = floorAt !== null;
		renderer.clear();
		renderer.autoClear = false;
		if (isSpread && night) {
			bells.uniforms.from!.value = BLOOM.bells.map(() => spreadAll.texture);
			bells.uniforms.beside!.value = 1;
			bells.blending = NormalBlending;
			renderer.render(spreading, eye);
		}
		renderer.render(scene, camera);
		renderer.render(over, camera);
		// After the lines, which are those of the things behind it.
		if (burns) {
			fires.uniforms.spreadHere!.value = spreadAll.texture;
			fires.uniforms.gathers!.value = false;
			(fires.uniforms.behind!.value as Vector3).fromArray(night ? BEHIND : PAGE);
			fires.blending = CustomBlending;
			renderer.render(firing, eye);
		}
		scene.remove(ground);
		rest();
	}
	return {
		steps,
		prepare,
		/** From the next drawing on: the moon instead of the sun. */
		night(dark: boolean): void {
			night = dark;
		},
		/**
		 * From the next drawing on: lines and sheets, which the game draws by how far away something is, are those of somebody
		 * who stands so many metres nearer. For a lens that sees little, and is the farther away for that.
		 */
		stand(nearer: number): void {
			uniforms.beyond.value = nearer;
		},
		/** From the next drawing on: what moves by itself is where it is after so many seconds. null: at rest. */
		moment(seconds: number | null): void {
			uniforms.stirs.value = seconds !== null;
			uniforms.seconds.value = seconds ?? 0;
		},
		/** From the next drawing on, by day and by night alike. null: none, and what glows with them is off. */
		lamps(to: Lamps | null): void {
			lamps = to;
		},
		/** From the next drawing on. null: nothing burns. */
		burn(what: Burning | null): void {
			burning = what;
		},
		/** The columns of a material that glow with the lamps, or always if `on` and `off` are the same. */
		glow(material: Material, faces: Glow[]): void {
			for (const [i, at] of glowOf(material).value.entries()) at.set(faces[i]?.slot ?? -1, faces[i]?.on ?? 0, faces[i]?.off ?? 0);
		},
		/** What glows by itself, by day too. null: nothing. */
		shine(material: Material, to: Shining | null): void {
			const { shineSlots, shineTimes, shineInPattern } = shineOf(material);
			shineInPattern.value = !!to?.isPattern;
			shineSlots.value = !to || to.isPattern ? 0 : to.glow.slots.reduce((bits, slot) => bits | (1 << slot), 0);
			shineTimes.value = to?.glow.times ?? 1;
		},
		/** All of it at once. */
		draw(...how: Parameters<typeof steps>): void {
			const all = steps(...how);
			while (!all.next().done);
		},
		close(): void {
			for (const one of targets.values()) {
				one.depthTexture?.dispose();
				one.dispose();
			}
			ground.geometry.dispose();
			sheet.geometry.dispose();
			floor.dispose();
			blur.dispose();
			bells.dispose();
			fires.dispose();
			lines.dispose();
		}
	};
}
