import { SRGBColorSpace, type Texture, Vector3, Vector4 } from 'three';
import type { Point } from '../lib/contracts/assets.ts';
import type { Program } from './light.ts';

/**
 * How the points of a material move by themselves (glTF `extras.moves`), READ from the vertex shaders of the game's PC
 * version: nothing here was made up or fitted. Places are in metres in the axes of the model, whose origin stands for the
 * place of the thing in the world, which a preview does not know. Every corner says how much it takes part (`_MOVE`).
 */
export type Sway = {
	/** The way of the wind, the farthest that a corner goes, waves per metre, and how fast the wind is. */
	along: Point; much: number; often: number; speed: number;
};
/** A sheet that turns to and fro about an axis through the origin, in waves that run along the thing (+z). A corner says how far, in radians. */
export type Ripple = { about: Point; often: number; speed: number; /** Its axis goes through that place, and its waves run that way. */ from?: Point; way?: Point };
/**
 * A glider. Of a corner: how high its sail is lifted, how far its bands turn (as in a ripple) and how much of a band it
 * is, and its place on the picture of a noise (`_MOVE_AT`), which drifts. `beat`: so often a second the sail goes up and down.
 */
export type Glide = Ripple & { noise: number; drift: number; beat: number; up: Point };
export type Moves = { sway: Sway } | { ripple: Ripple } | { glide: Glide };

/** What the game's shader has the same for everything that sways. */
const WIND = { across: 0.25, gust: 0.5, slow: 0.1 } as const;
const ROUND = 2 * Math.PI;
/** Where a corner is that sways with all of its `weight`. The same as `movedOf` below. */
export function swayed(at: Point, weight: number, { along, much, often, speed }: Sway, seconds: number): Point {
	const wind = seconds * speed;
	const way = at[0] * along[0] + at[1] * along[1] + at[2] * along[2];
	const across = at[0] * along[2] - at[2] * along[0];
	const wave = way * often - wind + Math.sin(ROUND * WIND.across * often * across) - WIND.gust * Math.sin(ROUND * WIND.slow * wind);
	const far = weight * much * Math.sin(ROUND * wave);
	return [at[0] + along[0] * far, at[1] + along[1] * far, at[2] + along[2] * far];
}
/** So far a corner is turned in a ripple, in radians. */
export const rippled = (at: Point, weight: number, { often, speed, from = [0, 0, 0], way = [0, 0, 1] }: Ripple, seconds: number): number => weight * Math.sin(Math.PI * (seconds * speed + at.reduce((sum, n, i) => sum + (n - from[i]!) * way[i]!, 0) * often));

const f = (value: number) => value.toFixed(6);

/** `grid`: the middle and the size of the numbers in which the file has its places. `seconds` and `stirs` are those of all materials. */
export async function moveProgram(moves: Moves, grid: Vector4, texture: (number: number) => Promise<Texture>): Promise<Program> {
	const noise = 'glide' in moves ? await texture(moves.glide.noise) : null;
	if (noise && noise.colorSpace !== SRGBColorSpace) Object.assign(noise, { colorSpace: SRGBColorSpace, needsUpdate: true });
	const kind = 'sway' in moves ? 'sway' : 'ripple' in moves ? 'ripple' : 'glide';
	const way = 'sway' in moves ? moves.sway.along : 'ripple' in moves ? moves.ripple.about : moves.glide.about;
	const { often, speed } = 'sway' in moves ? moves.sway : 'ripple' in moves ? moves.ripple : moves.glide;
	return {
		key: kind,
		maps: noise ? [noise] : [],
		stirs: true,
		uniforms: {
			moveGrid: { value: grid },
			moveWay: { value: new Vector3(...way) },
			moveWave: { value: new Vector4(often, speed, 'sway' in moves ? moves.sway.much : 0, 0) },
			...('ripple' in moves && { moveFrom: { value: new Vector3(...(moves.ripple.from ?? [0, 0, 0])) }, moveRun: { value: new Vector3(...(moves.ripple.way ?? [0, 0, 1])) } }),
			...('glide' in moves && { moveNoise: { value: noise }, moveUp: { value: new Vector3(...moves.glide.up) }, moveBeat: { value: new Vector4(moves.glide.beat, moves.glide.drift, 0, 0) } })
		},
		vertex: {
			head: `
attribute vec4 _move;
${kind === 'glide' ? 'attribute vec2 _move_at;\nuniform sampler2D moveNoise;\nuniform vec3 moveUp;\nuniform vec4 moveBeat;' : kind === 'ripple' ? 'uniform vec3 moveFrom;\nuniform vec3 moveRun;' : ''}
uniform float seconds;
uniform bool stirs;
uniform vec4 moveGrid;
uniform vec3 moveWay;
uniform vec4 moveWave;
vec3 turnedBy(vec3 at, float angle) { return moveWay * dot(at, moveWay) + (at - moveWay * dot(at, moveWay)) * cos(angle) + cross(moveWay, at) * sin(angle); }
vec3 movedOf(vec3 at) {
	${
		kind === 'sway'
			? `float wind = seconds * moveWave.y;
	float across = at.x * moveWay.z - at.z * moveWay.x;
	float wave = dot(at, moveWay) * moveWave.x - wind + sin(${f(ROUND * WIND.across)} * moveWave.x * across) - ${f(WIND.gust)} * sin(${f(ROUND * WIND.slow)} * wind);
	return at + moveWay * (_move.x * moveWave.z * sin(${f(ROUND)} * wave));`
			: `float wave = sin(${f(Math.PI)} * (seconds * moveWave.y + ${kind === 'ripple' ? 'dot(at - moveFrom, moveRun)' : 'at.z'} * moveWave.x));
	${
		kind === 'ripple'
			? 'return turnedBy(at - moveFrom, _move.x * wave) + moveFrom;'
			: `float lifted = _move.x * sin(${f(ROUND)} * moveBeat.x * seconds) * textureLod(moveNoise, _move_at - moveBeat.y * seconds, 0.0).b;
	return at + moveUp * lifted + (turnedBy(at, _move.y * wave) - at) * _move.z;`
	}`
	}
}`,
			moves: 'if (stirs) transformed = (movedOf(transformed * moveGrid.w + moveGrid.xyz) - moveGrid.xyz) / moveGrid.w;'
		}
	};
}
