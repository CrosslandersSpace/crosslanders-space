import {
	CustomBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, type PerspectiveCamera, PlaneGeometry, RepeatWrapping, ClampToEdgeWrapping, NoColorSpace, Scene, ShaderMaterial, SRGBColorSpace, type Texture, Vector2, Vector3, type WebGLRenderer
} from 'three';
import { type Curve, type Emitter, type Look, PICTURES_OF, type Point, type Spawn } from '../lib/contracts/assets.ts';
import type { PlacedEffect, ShownEffect } from '../lib/models/scene.ts';

/**
 * Fire, sparks and what else an effect is made of: small pictures that face the one who looks. When they begin, how long
 * they stay and how they change comes with the effect, READ from the game; the calculations of their colours are READ from
 * its compiled shaders. Nothing is counted on from picture to picture: where all of them are follows from the time alone.
 * So a still moment is one of the burning fire, and the same one each time.
 */
/** A moment when all that goes on is there, in seconds: for who wants it calm, and where nobody has just switched anything. */
export const SETTLED = 10;
/** No effect needs more at once. */
const MOST = 200;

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

export type Particle = { at: Point; speed: Point; wide: number; high: number; turned: number; mirrored: boolean; colour: Point; alpha: number; chance: number; age: number };
const between = ([least, most]: [number, number], part: number) => least + (most - least) * part;
/** All particles of a part that are there `seconds` after it began. `which`: the same part at another point is not the same. */
export function particlesOf(part: Emitter, seconds: number, which: number): Particle[] {
	const all: Particle[] = [];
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
			const speed: Point = [0, part.up ? between(part.up, chance()) : 0, 0];
			const add = (way: Point, much: number) => way.forEach((n, i) => (speed[i]! += n * much));
			if (part.cone) add(toward(Math.cos((part.cone.angle * Math.PI) / 180)), part.cone.speed);
			if (part.outward) {
				const way = begin.map((n, i) => n - part.outward!.from[i]!) as Point;
				add(way, between(part.outward.speed, chance()) / Math.max(Math.hypot(...way), 1e-6));
			}
			// What slows it down takes the same part of its speed in every moment.
			const gone = part.drag ? (1 - Math.exp(-part.drag * age)) / part.drag : age;
			const rise = part.rise ?? 0;
			const at = begin.map((n, i) => n + speed[i]! * gone) as Point;
			at[1] += 0.5 * rise * age * age;
			const now = speed.map((n) => n * (part.drag ? Math.exp(-part.drag * age) : 1)) as Point;
			now[1] += rise * age;
			const size = chance();
			const over = part.grows ? Math.min(age / part.grows, 1) : share;
			const [wide, high] = [part.wide, part.high ?? part.wide].map((range) => between(range, size) * (part.size_curve ? curveAt(part.size_curve, over) : 1)) as [number, number];
			const bright = part.colour_curve ? curveAt(part.colour_curve, share) : 1;
			all.push({
				at,
				speed: now,
				wide: wide * (part.wide_curve ? curveAt(part.wide_curve, share) : 1),
				high: high * (part.high_curve ? curveAt(part.high_curve, share) : 1),
				turned: (((part.turned ? between(part.turned, chance()) : 0) + (part.turn ?? 0) * age) * Math.PI) / 180,
				mirrored: part.mirror === true && chance() < 0.5,
				colour: part.colour.map((c) => c * bright) as Point,
				alpha: part.alpha_curve ? curveAt(part.alpha_curve, share) : (part.alpha ?? 1),
				chance: chance(),
				age: share
			});
		}
	}
	return all;
}
/** When the last particle of an effect is gone. Infinity: it goes on. */
export const lengthOf = ({ parts }: Pick<ShownEffect, 'parts'>): number =>
	Math.max(0, ...parts.flatMap(({ spawn, life }) => spawn.map((s) => ('at' in s ? s.at : 'every' in s || s.lasts === undefined || s.pause !== undefined ? Infinity : (s.after ?? 0) + s.lasts) + (life?.[1] ?? Infinity))));
/** The room that an effect takes while it goes on: of its flames and of what is all around, not of single sparks. */
export function reachOf({ parts }: Pick<ShownEffect, 'parts'>): [Point, Point] | null {
	const least: Point = [Infinity, Infinity, Infinity], most: Point = [-Infinity, -Infinity, -Infinity];
	for (const part of parts) {
		if (!['flame', 'candle', 'sparkle'].includes(part.look)) continue;
		for (let i = 0; i < 30; i++)
			for (const { at, wide, high, alpha } of particlesOf(part, SETTLED + i * 0.2, 0))
				if (alpha > 0.25) for (const k of [0, 1, 2] as const) {
					const half = (k === 1 ? high : wide) / 2;
					least[k] = Math.min(least[k], at[k] - half);
					most[k] = Math.max(most[k], at[k] + half);
				}
	}
	return least[0] === Infinity ? null : [least, most];
}

/** `s`: how much of a flame is here. Then its colour goes by bands, with no way between them in a smaller picture. */
const FLAME = (scale: string, bends: boolean) => `
	float t = seconds + chance;
	float n = pow(texture2D(noise, at * ${scale} + t * vec2(0.25, 0.5)).r, 1.25);
	float x = at.x${bends ? ' + sin((t + at.y) * 4.0 * PI) * (1.0 - at.y) * 0.2' : ''};
	float s = texture2D(flame, vec2(x, at.y)).r * n * paint.a;
	a = past(0.125, s);
	colour = mix(top, vec3(2.0), at.y * at.y) * textureLod(gradient, vec2(clamp(1.0 - 2.0 * s, 0.0, 1.0), 0.0), 0.0).rgb * 3.0 * a;`;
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
	wisp: `float p = at.y + chance + 0.25 * seconds;
	float w = (sin(3.0 * PI * p) + sin(5.0 * PI * p)) * 0.2;
	float much = texture2D(wisp, vec2(at.x + w * (1.0 - at.y), at.y)).r;
	a = past(0.3333, texture2D(bubbles, at * 0.5 + vec2(0.0, 0.2 * seconds)).r - (1.0 - much) + step(0.85, much));
	colour = vec3(0.2231, 0.2292, 0.2216) * (1.0 - at.y) * a;`
};
/** These hide what is behind them, so they are drawn first. */
const SOLID: readonly Look[] = ['flame', 'candle', 'wisp'];
const VERTEX = `
attribute vec3 middle;
attribute vec3 across;
attribute vec3 over;
attribute vec4 tinted;
attribute vec2 more;
varying vec2 at;
varying vec4 paint;
varying float chance;
varying float age;
varying float away;
void main() {
	// Counted from the top, as pictures are.
	at = vec2(position.x + 0.5, 0.5 - position.y);
	paint = tinted;
	chance = more.x;
	age = more.y;
	vec4 seen = viewMatrix * vec4(middle + across * position.x + over * position.y, 1.0);
	away = -seen.z;
	gl_Position = projectionMatrix * seen;
}`;
const fragmentOf = (look: Look) => `
#define PI 3.141592653589793
varying vec2 at;
varying vec4 paint;
varying float chance;
varying float age;
varying float away;
uniform float seconds;
uniform sampler2D shape;
uniform vec2 size;
${PICTURES_OF[look].map((name) => `uniform sampler2D ${name};`).join('\n')}
float past(float edge, float value) {
	float wide = clamp(fwidth(value), 0.0001, 0.1);
	return smoothstep(edge - wide * 0.7, edge + wide * 0.7, value);
}
void main() {
	float behind = texture2D(shape, gl_FragCoord.xy / size).a;
	vec3 colour = vec3(0.0);
	float a = 0.0;
	${LOOKS[look]}
	if ((behind > 0.0 && behind < away) || (a <= 0.0 && colour.r + colour.g + colour.b <= 0.0)) discard;
	gl_FragColor = vec4(colour, a);
}`;
const FIELDS = { middle: 3, across: 3, over: 3, tinted: 4, more: 2 } as const;

type Playing = { part: Emitter; when: PlacedEffect['when']; points: Vector3[]; mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; now: { particle: Particle; from: Vector3 }[] };
/** Seconds since each kind began. null: it is not there. */
export type Times = Record<PlacedEffect['when'], number | null>;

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
			const names = [...new Set(placed.flatMap(({ effect }) => how[effect]!.parts.flatMap(({ look }) => PICTURES_OF[look].map((name) => `${name} ${how[effect]!.pictures[name]}`))))];
			const maps = new Map(
				await Promise.all(
					names.map(async (one) => {
						const [name, path] = one.split(' ') as [string, string];
						const map = await picture(path);
						Object.assign(map, { wrapS: name === 'gradient' ? ClampToEdgeWrapping : RepeatWrapping, wrapT: RepeatWrapping, colorSpace: name === 'noise' ? NoColorSpace : SRGBColorSpace, generateMipmaps: name !== 'gradient', needsUpdate: true });
						return [one, map] as const;
					})
				)
			);
			if (!still()) return;
			clear();
			for (const { effect, when, at } of placed) {
				const { parts, pictures } = how[effect]!;
				if (when === 'off') goesOut = Math.max(goesOut, lengthOf(how[effect]!));
				for (const part of parts) {
					const geometry = new InstancedBufferGeometry();
					geometry.index = corner.index;
					geometry.setAttribute('position', corner.attributes.position!);
					for (const [name, size] of Object.entries(FIELDS)) geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(MOST * size), size));
					const uniforms = { seconds: { value: 0 }, shape: { value: null }, size: { value: new Vector2() }, ...Object.fromEntries(PICTURES_OF[part.look].map((name) => [name, { value: maps.get(`${name} ${pictures[name]}`)! }])) };
					// What is added and what hides something are one: light, and the part of what is behind it that stays.
					const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: fragmentOf(part.look), uniforms, side: DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
					const mesh = new Mesh(geometry, material);
					mesh.frustumCulled = false;
					mesh.renderOrder = (SOLID.includes(part.look) ? 0 : 100) + playing.length;
					scene.add(mesh);
					playing.push({ part, when, mesh, now: [], points: at.map(([x, y, z]) => new Vector3(x, y + up, z)) });
				}
			}
		},
		/** Where all of it is now. */
		moment(times: Times): void {
			for (const one of playing) {
				const seconds = times[one.when];
				one.now = seconds === null ? [] : one.points.flatMap((from, i) => particlesOf(one.part, seconds, i * 101 + one.mesh.renderOrder).map((particle) => ({ particle, from })));
				one.mesh.material.uniforms.seconds!.value = seconds ?? 0;
				one.mesh.visible = one.now.length > 0;
			}
		},
		/** Something of it can be seen at the moment that was said last. */
		any: () => playing.some(({ now }) => now.length > 0),
		none: () => playing.length === 0,
		/** That goes on by itself. `off`: and for so many seconds after it was switched off. */
		has: (when: PlacedEffect['when']) => playing.some((one) => one.when === when),
		goesOut: () => goesOut,
		/** Into what the renderer is set to: linear light, and how much it hides. `shape`: how far away the things are, in its fourth number. */
		draw(renderer: WebGLRenderer, camera: PerspectiveCamera, shape: Texture, size: Vector2): void {
			const [right, above, back] = [new Vector3(), new Vector3(), new Vector3()];
			camera.matrixWorld.extractBasis(right, above, back);
			for (const { part, now, mesh } of playing) {
				if (now.length === 0) continue;
				const { geometry, material } = mesh;
				material.uniforms.shape!.value = shape;
				(material.uniforms.size!.value as Vector2).copy(size);
				const put = (name: keyof typeof FIELDS, i: number, ...to: number[]) => (geometry.attributes[name]!.array as Float32Array).set(to, i * FIELDS[name]);
				const quads = now.map(({ particle, from }) => {
					const middle = new Vector3(...particle.at).add(from);
					return { particle, middle, far: middle.clone().sub(camera.position).dot(back) };
				});
				// The farthest one first.
				quads.sort((a, b) => a.far - b.far);
				for (const [i, { particle, middle }] of quads.slice(0, MOST).entries()) {
					let [x, y] = [right, above];
					if (part.upright) [x, y] = [new Vector3(0, 1, 0).cross(camera.position.clone().sub(middle).setY(0)).normalize(), new Vector3(0, 1, 0)];
					if (part.along_motion) {
						const way = new Vector3(...particle.speed);
						way.addScaledVector(back, -way.dot(back));
						if (way.lengthSq() > 1e-12) [x, y] = [way.clone().cross(back).normalize(), way.normalize()];
					}
					const [c, s] = [Math.cos(particle.turned), Math.sin(particle.turned)];
					const across = x.clone().multiplyScalar(c).addScaledVector(y, s).multiplyScalar(particle.wide * (particle.mirrored ? -1 : 1));
					const over = y.clone().multiplyScalar(c).addScaledVector(x, -s).multiplyScalar(particle.high);
					if (part.stands) middle.addScaledVector(over, 0.5);
					put('middle', i, ...middle.toArray());
					put('across', i, ...across.toArray());
					put('over', i, ...over.toArray());
					put('tinted', i, ...particle.colour, particle.alpha);
					put('more', i, particle.chance, particle.age);
				}
				for (const name of Object.keys(FIELDS)) geometry.attributes[name]!.needsUpdate = true;
				geometry.instanceCount = Math.min(quads.length, MOST);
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
