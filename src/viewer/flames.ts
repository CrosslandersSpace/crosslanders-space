import { type BufferGeometry, Mesh, type PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, type Texture, Vector3, Vector4, type WebGLRenderer } from 'three';
import type { Flame, FlameKind, Point } from '../lib/contracts/assets.ts';
import type { ShownFlame } from '../lib/models/scene.ts';

/** A flat flame that turns to the camera around the upright axis. */
const VERTEX = `
varying vec2 place;
void main() {
	place = uv;
	gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAGMENT = `
varying vec2 place;
uniform sampler2D shape;
uniform sampler2D noise;
uniform vec4 bands[8];
uniform float ends[8];
uniform vec3 upper;
uniform vec3 lower;
uniform float noiseScale;
uniform float erode;
uniform float moved;
uniform float much;
void main() {
	// Counted from the top, as pictures are.
	vec2 at = vec2(place.x, 1.0 - place.y);
	float eaten = erode * (1.0 - texture2D(noise, at * noiseScale + vec2(0.0, moved)).r) * (1.0 - at.y);
	float k = clamp(1.0 - (texture2D(shape, at).r - eaten), 0.0, 1.0);
	vec4 colour = vec4(0.0);
	for (int i = 7; i >= 0; i--) if (k <= ends[i]) colour = bands[i];
	if (colour.a == 0.0) discard;
	gl_FragColor = vec4(min(sRGBTransferEOTF(vec4(colour.rgb, 1.0)).rgb * mix(upper, lower, at.y), vec3(1.0)), colour.a * much);
	#include <colorspace_fragment>
}`;

/** The flame of an effect. Its uniform `moved` goes from 0 to 1 again and again, `much` hides it at 0. */
export function flameMaterial(how: Pick<Flame, 'bands' | 'top' | 'bottom' | 'noise_scale' | 'erode' | 'speed'>, shape: Texture, noise: Texture): ShaderMaterial {
	Object.assign(noise, { wrapS: RepeatWrapping, wrapT: RepeatWrapping, needsUpdate: true });
	const band = (i: number) => how.bands[Math.min(i, how.bands.length - 1)]!;
	const uniforms = {
		shape: { value: shape },
		noise: { value: noise },
		bands: { value: Array.from({ length: 8 }, (_, i) => new Vector4(...band(i).rgba).divideScalar(255)) },
		ends: { value: Array.from({ length: 8 }, (_, i) => band(i).to) },
		upper: { value: new Vector3(...how.top) },
		lower: { value: new Vector3(...how.bottom) },
		noiseScale: { value: how.noise_scale },
		erode: { value: how.erode },
		moved: { value: 0 },
		much: { value: 1 }
	};
	const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, transparent: true, depthWrite: false });
	material.userData.speed = how.speed;
	return material;
}

export function openFlames(picture: (path: string) => Promise<Texture>) {
	const scene = new Scene();
	const kinds = new Map<FlameKind, { geometry: BufferGeometry; material: ShaderMaterial }>();
	const clear = () => {
		scene.clear();
		for (const { geometry, material } of kinds.values()) {
			geometry.dispose();
			material.dispose();
		}
		kinds.clear();
	};
	return {
		/** Nothing is loaded for a thing without flames. */
		async set(flames: { kind: FlameKind; at: Point }[], how: Partial<Record<FlameKind, ShownFlame>>, up: number, still: () => boolean): Promise<void> {
			const ready = await Promise.all([...new Set(flames.map((f) => f.kind))].map(async (kind) => [kind, how[kind]!, await Promise.all([picture(how[kind]!.shape), picture(how[kind]!.noise)])] as const));
			if (!still()) return;
			clear();
			for (const [kind, one, [shape, noise]] of ready) {
				const [width, height] = one.size;
				const material = flameMaterial(one, shape, noise);
				kinds.set(kind, { geometry: new PlaneGeometry(width, height).translate(0, height / 2, 0), material });
			}
			for (const { kind, at } of flames) {
				const { geometry, material } = kinds.get(kind)!;
				const flame = new Mesh(geometry, material);
				flame.position.set(at[0], at[1] + up, at[2]);
				scene.add(flame);
			}
		},
		/** Over what the camera has just seen, whose depths are still there. `time` in seconds, `much`: 0 to 1. */
		draw(renderer: WebGLRenderer, camera: PerspectiveCamera, time: number, much: number): void {
			if (scene.children.length === 0 || much === 0) return;
			for (const flame of scene.children) flame.rotation.y = Math.atan2(camera.position.x - flame.position.x, camera.position.z - flame.position.z);
			for (const { material } of kinds.values()) {
				material.uniforms.moved!.value = (time * (material.userData.speed as number)) % 1;
				material.uniforms.much!.value = much;
			}
			const own = renderer.autoClear;
			renderer.autoClear = false;
			renderer.render(scene, camera);
			renderer.autoClear = own;
		},
		any: () => scene.children.length > 0,
		clear
	};
}
