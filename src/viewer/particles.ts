import {
	CustomBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, type PerspectiveCamera, PlaneGeometry, RepeatWrapping, ClampToEdgeWrapping, NoColorSpace, Scene, ShaderMaterial, SRGBColorSpace, type Texture, Vector2, Vector3, type WebGLRenderer
} from 'three';
import { type Curve, type Emitter, FIELD, type Look, PICTURES_OF, type Point, type Spawn } from '../lib/contracts/assets.ts';
import type { PlacedEffect, ShownEffect } from '../lib/models/scene.ts';
import { HEAD, LIT, SETTLED } from './light.ts';

/**
 * Fire, sparks and what else an effect is made of: small pictures that face the one who looks. When they begin, how long
 * they stay and how they change comes with the effect, READ from the game; the calculations of their colours are READ from
 * its compiled shaders. Nothing is counted on from picture to picture: where all of them are follows from the time alone.
 * So a still moment is one of the burning fire, and the same one each time.
 */
/** A moment when all that goes on is there, in seconds: for who wants it calm, and where nobody has just switched anything. */
/** No effect needs more at once. */
const MOST = 400, MOST_PIECES = 4000;

/** The same numbers, 0 to 1, for the same particle, as many as are asked for. */
function chances(...of: number[]): () => number {
	let state = of.reduce((all, n) => Math.imul(all ^ (n + 0x9e3779b9), 0x85ebca6b) ^ (all >>> 13), 0x1b873593);
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
	};
}
export function curveAt({ from, to, values }: Curve, at: number): number {
	const place = Math.min(Math.max((at - from) / (to - from), 0), 1) * (values.length - 1);
	const before = Math.min(Math.floor(place), values.length - 2);
	return values.length === 1 ? values[0]! : values[before]! + (values[before + 1]! - values[before]!) * (place - before);
}
/** The births of a part that lie in the last `back` seconds: when each was, and its number. */
export function* birthsOf(spawn: Spawn, seconds: number, back: number): Generator<[at: number, which: number]> {
	if ('at' in spawn) {
		if (spawn.at <= seconds && seconds - spawn.at < back) for (let i = 0; i < spawn.count; i++) yield [spawn.at, i];
	} else if ('every' in spawn) {
		for (let k = Math.max(0, Math.ceil((seconds - back) / spawn.every)); k * spawn.every <= seconds; k++) if (seconds - k * spawn.every < back) for (let i = 0; i < spawn.count; i++) yield [k * spawn.every, k * spawn.count + i];
	} else {
		const { rate, after = 0, lasts = Infinity, pause } = spawn;
		const round = pause === undefined || lasts === Infinity ? Infinity : lasts + pause;
		const many = lasts === Infinity ? Infinity : Math.round(lasts * rate);
		const first = round === Infinity ? 0 : Math.max(0, Math.floor((seconds - back - after) / round));
		for (let turn = first; turn === 0 || after + turn * round <= seconds; turn++) {
			const begin = after + (turn === 0 ? 0 : turn * round);
			for (let k = Math.max(1, Math.ceil((seconds - back - begin) * rate)); k <= many && begin + k / rate <= seconds; k++) if (seconds - begin - k / rate < back) yield [begin + k / rate, (turn === 0 ? 0 : turn * many) + k];
			if (round === Infinity) return;
		}
	}
}

/** Where a piece of a band begins or ends: which way the band goes there, and how wide it is. */
type Cut = { way: Point; wide: number };
/** `cuts`: of a piece of a band. `trace`: where it was, every so often since it began. `life`: in seconds. */
export type Particle = { at: Point; speed: Point; wide: number; high: number; turned: number; mirrored: boolean; colour: Point; alpha: number; chance: number; age: number; cuts?: [Cut, Cut]; trace?: Point[]; life?: number | null };
const between = ([least, most]: [number, number], part: number) => least + (most - least) * part;
/** The ways of the field that lets sparks sway: x, y and z of each place, x first. */
export type Field = { wide: number; ways: Float32Array };
/** Between the places of the field, which repeats in all directions. */
export function wayAt({ wide, ways }: Field, at: Point): Point {
	const cell = at.map((n) => (n - Math.floor(n)) * wide);
	const from = cell.map((n) => Math.floor(n));
	const way: Point = [0, 0, 0];
	for (let corner = 0; corner < 8; corner++) {
		let share = 1;
		const [x, y, z] = [0, 1, 2].map((i) => {
			const part = cell[i]! - from[i]!;
			const next = (corner >> i) & 1;
			share *= next ? part : 1 - part;
			return (from[i]! + next) % wide;
		}) as Point;
		for (const i of [0, 1, 2] as const) way[i] += share * ways[(x + wide * (y + wide * z)) * 3 + i]!;
	}
	return way;
}
/** One picture of the game, in seconds. */
const STEP = 1 / 60;
type Notes = Pick<Emitter, 'every' | 'first'>;
type Going = { begin: Point; speed: Point; age: number; mass: number; drift: number; field: Field | null };
/**
 * The way of one particle. Where forces act that depend on its place there is no formula, so it is followed from its birth
 * in small steps, each time the same. `notes`: the places after each `every` seconds, the first after `first`.
 */
export function wentTo(part: Emitter, { begin, speed: first, age, mass, drift, field }: Going, notes?: Notes): { at: Point; speed: Point; trace: Point[] } {
	const { rise = 0, drag = 0, sway, swirl, pull, push = 0 } = part;
	const trace: Point[] = [];
	if (!(sway && field) && !swirl && !pull && !push && !notes) {
		// What slows it down takes the same part of its speed in every moment.
		const kept = Math.exp(-drag * age);
		const far = drag ? (1 - kept) / drag : age;
		const at = begin.map((n, i) => n + first[i]! * far) as Point;
		const speed = first.map((n) => n * kept) as Point;
		at[1] += 0.5 * rise * age * age;
		speed[1] += rise * age;
		return { at, speed, trace };
	}
	const [at, speed] = [[...begin] as Point, [...first] as Point];
	const steps = Math.floor(age / STEP);
	for (let i = 0; i <= steps; i++) {
		if (notes && (i * STEP - (notes.first ?? 0)) / notes.every! + 1e-6 >= trace.length) trace.push([...at]);
		const time = i < steps ? STEP : age - steps * STEP;
		const force: Point = [0, 0, 0];
		if (sway && field) {
			const way = wayAt(field, [at[0] / sway.size + 0.5 - 1.28 * drift, at[1] / sway.size + 3.7888 * drift, at[2] / sway.size + 0.5 + 6.656 * drift]);
			for (const k of [0, 1, 2] as const) force[k] += sway.much * way[k];
		}
		const far = Math.hypot(...at);
		if (swirl && far > 1e-6) {
			force[0] -= (swirl * at[2]) / far;
			force[2] += (swirl * at[0]) / far;
		}
		if (pull && far < pull.within) for (const k of [0, 1, 2] as const) force[k] -= pull.much * at[k];
		for (const k of [0, 1, 2] as const) {
			speed[k] = (speed[k] + (force[k] / mass + (k === 1 ? rise + push / STEP : 0)) * time) / (1 + drag * time);
			at[k] += speed[k] * time;
		}
	}
	return { at, speed, trace };
}
/** All particles of a part that are there `seconds` after it began. `which`: the same part at another point is not the same. `notes`: with their traces. */
export function particlesOf(part: Emitter, seconds: number, which: number, field: Field | null = null, notes?: Notes): Particle[] {
	const all: Particle[] = [];
	const drift = chances(which)();
	for (const [number, spawn] of part.spawn.entries()) {
		for (const [born, k] of birthsOf(spawn, seconds, part.life?.[1] ?? Infinity)) {
			const chance = chances(which, number, k);
			const age = seconds - born;
			const life = part.life ? between(part.life, chance()) : null;
			if ((life !== null && age >= life) || all.length >= MOST) continue;
			const share = life === null ? 1 : age / life;
			// Evenly in a ball, and on a cap of one around the way up.
			const toward = (least: number): Point => {
				const up = between([least, 1], chance());
				const around = chance() * 2 * Math.PI;
				const flat = Math.sqrt(Math.max(1 - up * up, 0));
				return [flat * Math.cos(around), up, flat * Math.sin(around)];
			};
			const away = (part.ball ?? 0) * Math.cbrt(chance());
			const begin = toward(-1).map((n, i) => part.start[i]! + n * away) as Point;
			if (part.disc) {
				const [out, around] = [part.disc * Math.sqrt(1 - (2 * chance() - 1) ** 2), chance() * 2 * Math.PI];
				begin[0] += out * Math.cos(around);
				begin[2] += out * Math.sin(around);
			}
			if (part.cylinder) {
				const [out, around] = [part.cylinder.radius * Math.sqrt(chance()), chance() * 2 * Math.PI];
				begin[0] += out * Math.cos(around);
				begin[1] += (chance() - 0.5) * part.cylinder.height;
				begin[2] += out * Math.sin(around);
			}
			const first: Point = [0, part.up ? between(part.up, chance()) : 0, 0];
			const add = (way: Point, much: number) => way.forEach((n, i) => (first[i]! += n * much));
			if (part.cone) add(toward(Math.cos((part.cone.angle * Math.PI) / 180)), part.cone.speed);
			if (part.jet) {
				const most = (part.jet.angle * Math.PI) / 180;
				const aside = Math.atan(chance() ** 0.75 * Math.tan(most));
				const around = chance() * 2 * Math.PI;
				const much = most > 0 ? Math.cbrt(Math.min(Math.max(1 - (1 - Math.cos(aside)) / (1 - Math.cos(most)), 0), 1)) : 1;
				add([Math.sin(aside) * Math.cos(around), Math.cos(aside), Math.sin(aside) * Math.sin(around)], between(part.jet.speed, chance()) * much);
			}
			if (part.outward) {
				const way = begin.map((n, i) => n - part.outward!.from[i]!) as Point;
				add(way, between(part.outward.speed, chance()) / Math.max(Math.hypot(...way), 1e-6));
			}
			const mass = part.mass ? between(part.mass, chance()) : 1;
			const { at, speed, trace } = wentTo(part, { begin, speed: first, age, mass, drift, field }, notes);
			const size = chance();
			const over = part.grows ? Math.min(age / part.grows, 1) : share;
			const grown = part.size_curve ? curveAt(part.size_curve, over) : 1;
			const fast = part.stretch ? curveAt(part.stretch.curve, Math.min(Math.hypot(...speed) / part.stretch.speed, 1)) : 0;
			const bright = part.colour_curve ? curveAt(part.colour_curve, share) : 1;
			const tint = part.colour_to ? chance() : 0;
			all.push({
				at,
				speed,
				wide: between(part.wide, size) * grown * (part.wide_curve ? curveAt(part.wide_curve, share) : 1) * (part.stretch ? between(part.stretch.wide, fast) : 1),
				high: between(part.high ?? part.wide, part.apart ? chance() : size) * grown * (part.high_curve ? curveAt(part.high_curve, share) : 1) * (part.stretch ? between(part.stretch.high, fast) : 1) * (part.flip && chance() < 0.5 ? -1 : 1),
				turned: (((part.turned ? between(part.turned, chance()) : 0) + (part.turn ?? 0) * age) * Math.PI) / 180,
				mirrored: part.mirror === true && chance() < 0.5,
				colour: part.colour.map((c, i) => between([c, part.colour_to?.[i] ?? c], tint) * bright) as Point,
				alpha: part.alpha_curve ? curveAt(part.alpha_curve, share) : (part.alpha ?? 1),
				chance: chance(),
				age: share,
				...(notes && { trace, life })
			});
		}
	}
	return all;
}
const sum = (a: Point, b: Point, times = 1) => a.map((n, i) => n + b[i]! * times) as Point;
const longOf = (a: Point) => Math.hypot(...a);
const unit = (a: Point) => sum([0, 0, 0], a, 1 / Math.max(longOf(a), 1e-9));
/** The bend between two points is followed as closely as this, in metres, and by no more pieces than the game takes. */
const BEND = 0.001, PIECES = 16;
/**
 * The bands behind some particles, in pieces. `speed` of a piece: from its beginning to its end. `chance` and `age`: where
 * on the whole band, by its length, these are. What is between two points is a curve (Hermite) whose ways at both are the
 * middle of the ways to the points beside them.
 */
export function bandsOf(band: Emitter, before: Particle[]): Particle[] {
	const { every = 1, first = 0, skip = 0 } = band;
	return before.flatMap(({ trace = [], life, age, chance: own }): Particle[] => {
		const bright = band.colour_curve ? curveAt(band.colour_curve, age) : 1;
		const lived = age * (life ?? 0);
		const there = trace.flatMap((at, i) => {
			const chance = chances(own * 2 ** 32, i);
			const born = first + i * every;
			// The later in the life of the particle, the sooner a point is gone.
			const stays = band.life ? (1 - born / (life ?? Infinity)) * between(band.life, chance()) : Infinity;
			return lived - born < stays ? [{ at, wide: between(band.wide, chance()) }] : [];
		});
		const points: typeof there = [];
		// The newest one stays, however near it is.
		for (const [i, one] of there.entries()) if (points.length === 0 || longOf(sum(one.at, points.at(-1)!.at, -1)) > skip || (i === there.length - 1 && points.length > 1)) points.push(one);
		const ways = points.slice(1).map(({ at }, i) => sum(at, points[i]!.at, -1));
		const whole = ways.reduce((all, way) => all + longOf(way), 0);
		const inside = points.map((_, i) => unit(sum(unit(ways[i - 1] ?? [0, 0, 0]), unit(ways[i] ?? [0, 0, 0]))));
		const colour = band.colour.map((c) => c * bright) as Point;
		let done = 0;
		return ways.flatMap((way, i) => {
			const long = longOf(way);
			const [from, to, a, b] = [points[i]!, points[i + 1]!, inside[i]!, inside[i + 1]!];
			const turns = longOf(sum(a, unit(way), -1)) + longOf(sum(b, unit(way), -1));
			const many = Math.min(Math.max(Math.ceil(Math.sqrt((long * turns) / BEND)), 1), PIECES);
			const cuts = Array.from({ length: many + 1 }, (_, k): Cut & { at: Point; along: number } => {
				const t = k / many;
				return {
					at: sum(sum(sum(from.at, way, t * t * (3 - 2 * t)), a, t * (1 - t) ** 2 * long), b, t * t * (t - 1) * long),
					way: sum(sum([0, 0, 0], a, 1 - t), b, t),
					wide: between([from.wide, to.wide], t),
					along: (done + t * long) / Math.max(whole, 1e-9)
				};
			});
			done += long;
			return cuts.slice(1).map((end, k) => {
				const begin = cuts[k]!;
				return { at: sum(sum([0, 0, 0], begin.at, 0.5), end.at, 0.5), speed: sum(end.at, begin.at, -1), wide: 1, high: 1, turned: 0, mirrored: false, colour, alpha: band.alpha ?? 1, chance: begin.along, age: end.along, cuts: [begin, end] as [Cut, Cut] };
			});
		});
	});
}
/** When the last particle of an effect is gone. Infinity: it goes on. */
export const lengthOf = ({ parts }: Pick<ShownEffect, 'parts'>): number =>
	Math.max(0, ...parts.flatMap(({ spawn, life }) => spawn.map((s) => ('at' in s ? s.at : 'every' in s || s.lasts === undefined || s.pause !== undefined ? Infinity : (s.after ?? 0) + s.lasts) + (life?.[1] ?? Infinity))));
/** What the first view shows of an effect, and what may go on beyond it. */
const NEAR: readonly Look[] = ['flame', 'candle', 'sparkle'], FAR: readonly Look[] = ['smoke', 'thin_smoke'];
/** The room that an effect takes while it goes on: of its flames and of what is all around, not of single sparks. `far`: of its smoke. */
export function reachOf({ parts }: Pick<ShownEffect, 'parts'>, far = false): [Point, Point] | null {
	const least: Point = [Infinity, Infinity, Infinity], most: Point = [-Infinity, -Infinity, -Infinity];
	for (const part of parts) {
		if (!(far ? FAR : NEAR).includes(part.look)) continue;
		for (let i = 0; i < 30; i++)
			for (const { at, wide, high, alpha } of particlesOf(part, SETTLED + i * 0.2, 0))
				if (alpha > 0.25) for (const k of [0, 1, 2] as const) {
					// Smoke does not fill its picture: as far as it was seen in the game's numbers, at the most.
					const half = Math.abs(k === 1 ? high : wide) * (far ? 0.4 : 0.5);
					least[k] = Math.min(least[k], at[k] - half);
					most[k] = Math.max(most[k], at[k] + half);
				}
	}
	return least[0] === Infinity ? null : [least, most];
}

/** `s`: how much of a flame is here. Then its colour goes by bands, with no way between them in a smaller picture. */
const FLAME = (scale: string, bends: boolean) => `
	float t = gone + chance;
	float n = pow(texture2D(noise, at * ${scale} + t * vec2(0.25, 0.5)).r, 1.25);
	float x = at.x${bends ? ' + sin((t + at.y) * 4.0 * PI) * (1.0 - at.y) * 0.2' : ''};
	float s = texture2D(flame, vec2(x, at.y)).r * n * paint.a;
	a = past(0.125, s);
	colour = mix(top, vec3(2.0), at.y * at.y) * textureLod(gradient, vec2(clamp(1.0 - 2.0 * s, 0.0, 1.0), 0.0), 0.0).rgb * 3.0 * a;`;
/** A ball of smoke with a light side and a dark one. Its rough face is laid over the round one. */
const SMOKE = (speed: string, warp: string, top: string, bottom: string) => `
	float t = gone * ${speed} + chance;
	vec2 q = at * ${warp} + t * vec2(0.2, 0.4);
	float x = at.x + sin(2.0 * PI * (0.5 * t + at.y)) * (1.0 - at.y) * 0.1;
	float n = texture2D(noise, q).r;
	a = past(0.25, n * n * texture2D(glow, vec2(x, at.y)).r * 2.0 * paint.a);
	vec2 ball = texture2D(puff, at).rg * 2.0 - 1.0;
	vec2 rough = (texture2D(noise_slopes, q).rg * 2.0 - 1.0) * 0.5;
	vec3 facing = turnedBy(vec3(ball.x + rough.x, rough.y - ball.y, sqrt(max(1.0 - dot(ball, ball), 0.0))));
	colour = litHere(mix(${top}, ${bottom}, at.y * at.y) * paint.rgb, facing) * a;`;
/** Each sets `colour`, which is added, and `a`, how much it hides of what is behind it. */
const LOOKS: Record<Look, string> = {
	flame: `const vec3 top = vec3(1.0, 0.2442, 0.1458);${FLAME('0.75', true)}`,
	candle: `const vec3 top = vec3(0.8225, 0.9841, 1.0);${FLAME('0.5', false)}`,
	glow: 'float much = texture2D(glow, at).r; colour = much * paint.rgb * 5.0; a = clamp(much * paint.a, 0.0, 1.0);',
	flare: 'float much = texture2D(flare, at).r; colour = much * paint.rgb; a = clamp(much * paint.a, 0.0, 1.0);',
	ring: 'colour = paint.rgb * past(0.1, clamp(texture2D(ring, at).r - (1.0 - paint.a), 0.0, 1.0));',
	flash: `float much = texture2D(flash, vec2((at.x + floor(min(age, 0.999) * 4.0)) * 0.25, at.y)).r;
	colour = paint.rgb * vec3(2.0, 2.0, 1.0) * much * much * (behind > 0.0 ? clamp(0.5 * (behind - away), 0.0, 1.0) : 1.0);`,
	sparkle: `const vec3 tint = vec3(1.0, 0.65, 0.0);
	vec4 much = texture2D(sparkle, at);
	a = clamp(much.a - (1.0 - paint.a), 0.0, 1.0);
	colour = (much.r * tint + much.g * mix(tint, vec3(1.0), paint.a)) * a * paint.rgb * 2.0;`,
	wisp: `float p = at.y + chance + 0.25 * gone;
	float w = (sin(3.0 * PI * p) + sin(5.0 * PI * p)) * 0.2;
	float much = texture2D(wisp, vec2(at.x + w * (1.0 - at.y), at.y)).r;
	a = past(0.3333, texture2D(bubbles, at * 0.5 + vec2(0.0, 0.2 * gone)).r - (1.0 - much) + step(0.85, much));
	colour = vec3(0.2231, 0.2292, 0.2216) * (1.0 - at.y) * a;`,
	smoke: SMOKE('1.0', '0.5', 'vec3(0.0833, 0.081, 0.0807)', 'vec3(0.1146, 0.0698, 0.0698)'),
	thin_smoke: SMOKE('0.25', '0.33', 'vec3(0.505208, 0.49124, 0.489421)', 'vec3(0.380208, 0.299017, 0.299017)'),
	streak: 'a = past(0.1, clamp(texture2D(drop, at).r - (1.0 - paint.a), 0.0, 1.0)); colour = paint.rgb * a;',
	trail: 'colour = texture2D(circle, vec2(mix(chance, age, 1.0 - at.y), at.x)).r * paint.a * paint.rgb;',
	dust: `a = past(0.1, clamp(texture2D(dust, at).r - (1.0 - paint.a), 0.0, 1.0));
	vec2 bend = texture2D(dust_slopes, at).rg * 2.0 - 1.0;
	colour = litHere(paint.rgb, turnedBy(vec3(bend, sqrt(max(1.0 - dot(bend, bend), 0.0))))) * a;`
};
const isLit = (look: Look) => look === 'smoke' || look === 'thin_smoke' || look === 'dust';
/** These hide what is behind them as things do: they are drawn first, and of two the nearer one is seen. */
const SOLID: readonly Look[] = ['flame', 'candle', 'wisp', 'smoke', 'thin_smoke', 'dust', 'streak'];
const VERTEX = `
attribute vec3 middle;
attribute vec3 across;
attribute vec3 over;
attribute vec4 tinted;
attribute vec2 more;
attribute vec3 top;
varying vec2 at;
varying vec4 paint;
varying float chance;
varying float age;
varying float away;
varying vec3 rightward;
varying vec3 downward;
varying vec3 vViewPosition;
void main() {
	// Counted from the top, as pictures are.
	at = vec2(position.x + 0.5, 0.5 - position.y);
	paint = tinted;
	chance = more.x;
	age = more.y;
	vec4 seen = viewMatrix * vec4(middle + mix(across, top, position.y + 0.5) * position.x + over * position.y, 1.0);
	away = -seen.z;
	vViewPosition = -seen.xyz;
	rightward = mat3(viewMatrix) * across;
	downward = mat3(viewMatrix) * -over;
	gl_Position = projectionMatrix * seen;
}`;
const EDGE = `float past(float edge, float value) {
	float wide = clamp(fwidth(value), 0.0001, 0.1);
	return smoothstep(edge - wide * 0.7, edge + wide * 0.7, value);
}`;
const LIGHTS = `varying vec3 rightward;
varying vec3 downward;
varying vec3 vViewPosition;
${HEAD}${LIT}
/** On the picture to the right, down it and towards the eye: as the camera sees it. */
vec3 turnedBy(vec3 way) {
	vec3 front = cross(rightward, downward);
	return normalize(way.x * normalize(rightward) + way.y * normalize(downward) + way.z * normalize(front) * sign(front.z));
}`;
const fragmentOf = (look: Look) => `
#include <common>
varying vec2 at;
varying vec4 paint;
varying float chance;
varying float age;
varying float away;
uniform float gone;
uniform sampler2D shape;
uniform vec2 size;
${PICTURES_OF[look].map((name) => `uniform sampler2D ${name};`).join('\n')}
${isLit(look) ? LIGHTS : EDGE}
void main() {
	float behind = texture2D(shape, gl_FragCoord.xy / size).a;
	vec3 colour = vec3(0.0);
	float a = 0.0;
	${LOOKS[look]}
	if ((behind > 0.0 && behind < away) || (a <= 0.0 && colour.r + colour.g + colour.b <= 0.0)) discard;
	gl_FragColor = vec4(colour, a);
}`;
const FIELDS = { middle: 3, across: 3, over: 3, tinted: 4, more: 2, top: 3 } as const;

type Playing = { part: Emitter; field: Field | null; before: Playing | null; which: number; when: PlacedEffect['when']; points: Vector3[]; mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; now: { particle: Particle; from: Vector3 }[] };
/** Seconds since each kind began. null: it is not there. */
export type Times = Record<PlacedEffect['when'], number | null>;

/** Pictures whose numbers are no colours. */
const PLAIN = ['noise', 'noise_slopes', 'puff', 'drop', 'dust', 'dust_slopes'];
const isField = (one: string) => one.startsWith(`${FIELD.name} `);
function fieldOf(image: HTMLImageElement): Field {
	const { wide, beside } = FIELD;
	const canvas = Object.assign(document.createElement('canvas'), { width: wide * beside, height: (wide * wide) / beside });
	const place = canvas.getContext('2d', { willReadFrequently: true })!;
	place.drawImage(image, 0, 0);
	const { data } = place.getImageData(0, 0, canvas.width, canvas.height);
	const ways = new Float32Array(wide ** 3 * 3);
	for (let z = 0, i = 0; z < wide; z++) for (let y = 0; y < wide; y++) for (let x = 0; x < wide; x++) for (let k = 0; k < 3; k++) ways[i++] = data[((Math.floor(z / beside) * wide + y) * canvas.width + (z % beside) * wide + x) * 4 + k]! / 127.5 - 1;
	return { wide, ways };
}
/** `point`: the number of its place. A band goes by the same particles as the part that it follows. */
const momentOf = ({ part, before, field, which }: Playing, seconds: number, point: number): Particle[] =>
	before ? bandsOf(part, particlesOf(before.part, seconds, point * 101 + before.which, before.field, part)) : particlesOf(part, seconds, point * 101 + which, field);

export function openParticles(picture: (path: string) => Promise<Texture>) {
	const scene = new Scene();
	const corner = new PlaneGeometry(1, 1);
	let playing: Playing[] = [];
	let goesOut = 0;
	const clear = () => {
		scene.clear();
		for (const { mesh } of playing) {
			mesh.geometry.dispose();
			mesh.material.dispose();
		}
		playing = [];
		goesOut = 0;
	};
	return {
		/** Nothing is loaded for a thing without effects. `up`: how high the thing hangs. */
		async set(placed: PlacedEffect[], how: Record<string, ShownEffect>, up: number, still: () => boolean): Promise<void> {
			const names = [...new Set(placed.flatMap(({ effect }) => how[effect]!.parts.flatMap(({ look, sway }) => [...PICTURES_OF[look], ...(sway ? [FIELD.name] : [])].map((name) => `${name} ${how[effect]!.pictures[name]}`))))];
			const maps = new Map(
				await Promise.all(
					names.filter((one) => !isField(one)).map(async (one) => {
						const [name, path] = one.split(' ') as [string, string];
						const map = await picture(path);
						Object.assign(map, { wrapS: name === 'gradient' ? ClampToEdgeWrapping : RepeatWrapping, wrapT: RepeatWrapping, colorSpace: PLAIN.includes(name) ? NoColorSpace : SRGBColorSpace, generateMipmaps: name !== 'gradient', needsUpdate: true });
						return [one, map] as const;
					})
				)
			);
			const fields = new Map(await Promise.all(names.filter(isField).map(async (one) => [one, fieldOf((await picture(one.slice(FIELD.name.length + 1))).image as HTMLImageElement)] as const)));
			if (!still()) return;
			clear();
			for (const { effect, when, at } of placed) {
				const { parts, pictures } = how[effect]!;
				if (when === 'off') goesOut = Math.max(goesOut, lengthOf(how[effect]!));
				const here: Playing[] = [];
				for (const part of parts) {
					const geometry = new InstancedBufferGeometry();
					geometry.index = corner.index;
					geometry.setAttribute('position', corner.attributes.position!);
					for (const [name, size] of Object.entries(FIELDS)) geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array((part.follows === undefined ? MOST : MOST_PIECES) * size), size));
					const uniforms = { gone: { value: 0 }, shape: { value: null }, size: { value: new Vector2() }, ...Object.fromEntries(PICTURES_OF[part.look].map((name) => [name, { value: maps.get(`${name} ${pictures[name]}`)! }])) };
					// What is added and what hides something are one: light, and the part of what is behind it that stays.
					const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: fragmentOf(part.look), uniforms, side: DoubleSide, transparent: true, depthTest: true, depthWrite: SOLID.includes(part.look), blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
					const mesh = new Mesh(geometry, material);
					mesh.frustumCulled = false;
					mesh.renderOrder = (SOLID.includes(part.look) ? 0 : 100) + playing.length + here.length;
					scene.add(mesh);
					here.push({ part, field: part.sway ? fields.get(`${FIELD.name} ${pictures[FIELD.name]}`)! : null, before: null, which: playing.length + here.length, when, mesh, now: [], points: at.map(([x, y, z]) => new Vector3(x, y + up, z)) });
				}
				for (const one of here) if (one.part.follows !== undefined) one.before = here[one.part.follows]!;
				playing.push(...here);
			}
		},
		/** Where all of it is now. */
		moment(times: Times): void {
			for (const one of playing) {
				const seconds = times[one.when];
				one.now = seconds === null ? [] : one.points.flatMap((from, i) => momentOf(one, seconds, i).map((particle) => ({ particle, from })));
				one.mesh.material.uniforms.gone!.value = seconds ?? 0;
				one.mesh.visible = one.now.length > 0;
			}
		},
		/** Something of it can be seen at the moment that was said last. */
		any: () => playing.some(({ now }) => now.length > 0),
		none: () => playing.length === 0,
		/** That goes on by itself. `off`: and for so many seconds after it was switched off. */
		has: (when: PlacedEffect['when']) => playing.some((one) => one.when === when),
		goesOut: () => goesOut,
		fades: true,
		reachOf,
		/** Into what the renderer is set to: linear light, and how much it hides. `shape`: how far away the things are, in its fourth number. */
		draw(renderer: WebGLRenderer, camera: PerspectiveCamera, shape: Texture, size: Vector2, light: Record<string, { value: unknown }>): void {
			const [right, above, back] = [new Vector3(), new Vector3(), new Vector3()];
			camera.matrixWorld.extractBasis(right, above, back);
			for (const { part, now, mesh } of playing) {
				if (now.length === 0) continue;
				const { geometry, material } = mesh;
				// The same numbers as those of the things, so they need to be given only once.
				if (isLit(part.look) && !material.uniforms.sunFrom) Object.assign(material.uniforms, light);
				material.uniforms.shape!.value = shape;
				(material.uniforms.size!.value as Vector2).copy(size);
				const put = (name: keyof typeof FIELDS, i: number, ...to: number[]) => (geometry.attributes[name]!.array as Float32Array).set(to, i * FIELDS[name]);
				const quads = now.map(({ particle, from }) => {
					const middle = new Vector3(...particle.at).add(from);
					return { particle, middle, far: middle.clone().sub(camera.position).dot(back) };
				});
				// The farthest one first.
				quads.sort((a, b) => a.far - b.far);
				for (const [i, { particle, middle }] of quads.slice(0, geometry.attributes.middle!.count).entries()) {
					let [x, y] = [right, above];
					if (part.upright) [x, y] = [new Vector3(0, 1, 0).cross(camera.position.clone().sub(middle).setY(0)).normalize(), new Vector3(0, 1, 0)];
					if (part.along_motion) {
						const way = new Vector3(...particle.speed);
						way.addScaledVector(back, -way.dot(back));
						if (way.lengthSq() > 1e-12) [x, y] = [way.clone().cross(back).normalize(), way.normalize()];
					}
					const [c, s] = [Math.cos(particle.turned), Math.sin(particle.turned)];
					const across = x.clone().multiplyScalar(c).addScaledVector(y, s).multiplyScalar(particle.wide * (particle.mirrored ? -1 : 1));
					const over = particle.cuts ? new Vector3(...particle.speed) : y.clone().multiplyScalar(c).addScaledVector(x, -s).multiplyScalar(particle.high);
					// A band turns to the eye at each place by itself, so what two pieces share is the same for both.
					const [below, top] = particle.cuts?.map(({ way, wide }, k) => camera.position.clone().sub(middle).addScaledVector(over, 0.5 - k).cross(new Vector3(...way)).normalize().multiplyScalar(wide)) ?? [across, across];
					if (part.stands) middle.addScaledVector(over, 0.5);
					put('middle', i, ...middle.toArray());
					put('across', i, ...below!.toArray());
					put('over', i, ...over.toArray());
					put('tinted', i, ...particle.colour, particle.alpha);
					put('more', i, particle.chance, particle.age);
					put('top', i, ...top!.toArray());
				}
				for (const name of Object.keys(FIELDS)) geometry.attributes[name]!.needsUpdate = true;
				geometry.instanceCount = Math.min(quads.length, geometry.attributes.middle!.count);
			}
			renderer.render(scene, camera);
		},
		clear,
		close(): void {
			clear();
			corner.dispose();
		}
	};
}
