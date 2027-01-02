import { Box3, CustomBlending, DoubleSide, FrontSide, Group, type Material, type Mesh, type MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, type PerspectiveCamera, ShaderMaterial, type Texture, Vector2, type WebGLRenderer } from 'three';
import { type Burning, EVEN, HEAD, LIT } from './light.ts';

/**
 * Faces of a model that are not things but light, or that a part of what is behind them is seen through (glTF
 * `extras.sheet`), READ from the pixel shaders of the game's PC version. They throw no shadow and have no lines, so they
 * are drawn as what burns is: over all things, hidden by what is nearer.
 */
export type Sheet =
	/** A card of light: its linear colour, all of it from so many metres away, and less of it the nearer one is. By day as by night. */
	| { card: { tint: [number, number, number]; far: number } }
	/**
	 * The light of a room that shows only from outside it: nothing of it for who looks from inside the box `half` metres to each
	 * side of the origin of the thing, or from less than `from` metres before it, and all of it `far` metres further away.
	 */
	| { card: { tint: [number, number, number]; far: number; from: number; half: number } }
	/**
	 * Foam that runs up a shore again and again. `picture`: where it is, how far it came, and a noise. `often`: a wave so many
	 * times a second. `rise`: how far it is pushed back over one wave, evenly spread from its end to its beginning. `strong`:
	 * so many times it has the light that comes from everywhere; that of the sun and of lamps it has once.
	 */
	| { foam: { picture: number; often: number; rise: number[]; strong: number } };

const VERTEX = `
varying vec2 at;
varying vec3 looks;
varying vec3 vViewPosition;
void main() {
	at = uv;
	looks = normalMatrix * normal;
	vec4 seen = modelViewMatrix * vec4(position, 1.0);
	vViewPosition = -seen.xyz;
	gl_Position = projectionMatrix * seen;
}`;
const fragmentOf = (head: string, body: string) => `
#include <common>
varying vec2 at;
varying vec3 looks;
varying vec3 vViewPosition;
uniform sampler2D shape;
uniform vec2 size;
${head}
void main() {
	float behind = texture2D(shape, gl_FragCoord.xy / size).a;
	if (behind > 0.0 && behind < vViewPosition.z) discard;
	${body}
}`;
const CARD = fragmentOf('uniform vec3 tint;\nuniform float far;\nuniform float beyond;', 'gl_FragColor = vec4(tint * clamp((vViewPosition.z - beyond) / far, 0.0, 1.0), 0.0);');
const ROOM = fragmentOf(
	'uniform vec3 tint;\nuniform float far;\nuniform float beyond;\nuniform float from;\nuniform float halfWide;\nuniform vec3 middle;',
	`float away = length(max(abs(cameraPosition - middle) - halfWide, 0.0)) - beyond;
	gl_FragColor = vec4(tint * clamp((away - from) / far, 0.0, 1.0), 0.0);`
);
const FOAM = fragmentOf(
	`uniform sampler2D foam;
uniform float often;
uniform float risen;
uniform float strong;
${HEAD}${LIT}`,
	`vec2 here = texture2D(foam, vec2(at.x + risen, at.y)).xy;
	float noise = texture2D(foam, at + vec2(0.5 * (pow(max(here.y, 0.0), 8.0) + often * seconds), 0.0)).z;
	float much = here.y * at.x;
	float a = clamp(much * step(0.1, (here.x + noise) * (0.11 + 0.39 * pow(max(much, 0.0), 3.0))), 0.0, 1.0);
	if (a <= 0.0) discard;
	vec3 facing = normalize(looks) * (gl_FrontFacing ? 1.0 : -1.0);
	vec3 even = aroundOn(0.0) + (night > 0.0 ? 0.0 : ${EVEN.toFixed(1)});
	gl_FragColor = vec4((litHere(vec3(1.0), facing) + (strong - 1.0) * even) * a, a);`
);

/** How far the foam is pushed back after so many seconds, by the numbers of the model, as a picture of them is read. */
export function risenAt(seconds: number, { often, rise }: { often: number; rise: number[] }): number {
	const wave = seconds * often;
	const at = Math.min(Math.max((1 - (wave - Math.floor(wave))) * rise.length - 0.5, 0), rise.length - 1);
	const from = Math.floor(at);
	return rise[from]! + ((rise[from + 1] ?? rise[from]!) - rise[from]!) * (at - from);
}

/** What the files need of it. `box`: where its faces are. `stirs`: it moves by itself. `follow`: the thing stands there. */
export type Sheets = Burning & { box: Box3; stirs: boolean; follow(group: Group): void; drop(): void };

/** Takes these parts out of their model and draws them by itself. */
export async function openSheets(parts: Mesh[], texture: (number: number) => Promise<Texture>): Promise<Sheets> {
	const own = new Group();
	const ends: (() => void)[] = [];
	const made: { material: ShaderMaterial; foam: { often: number; rise: number[] } | null }[] = [];
	const common = { shape: { value: null as Texture | null }, size: { value: new Vector2() }, beyond: { value: 0 } };
	const box = new Box3();
	for (const part of parts) {
		box.expandByObject(part);
		const sheet = (part.material as Material).userData.sheet as Sheet;
		const foam = 'foam' in sheet ? sheet.foam : null;
		const picture = foam && (await texture(foam.picture));
		const room = 'card' in sheet && 'half' in sheet.card ? { from: { value: sheet.card.from }, halfWide: { value: sheet.card.half }, middle: { value: own.position } } : null;
		const uniforms = {
			...common,
			...('card' in sheet ? { tint: { value: sheet.card.tint }, far: { value: sheet.card.far }, ...room } : { foam: { value: picture }, often: { value: foam!.often }, strong: { value: foam!.strong }, risen: { value: 0 } })
		};
		const material = new ShaderMaterial({
			vertexShader: VERTEX,
			fragmentShader: foam ? FOAM : room ? ROOM : CARD,
			uniforms,
			side: (part.material as MeshStandardMaterial).side === DoubleSide ? DoubleSide : FrontSide,
			transparent: true,
			depthWrite: false,
			blending: CustomBlending,
			blendSrc: OneFactor,
			blendDst: OneMinusSrcAlphaFactor
		});
		made.push({ material, foam });
		ends.push(() => (part.geometry.dispose(), material.dispose(), picture?.dispose()));
		own.attach(part);
		part.material = material;
	}
	return {
		box,
		stirs: made.some(({ foam }) => foam),
		fades: false,
		follow: (group) => void own.position.copy(group.position),
		draw(renderer: WebGLRenderer, camera: PerspectiveCamera, shape: Texture, size: Vector2, light: Record<string, { value: unknown }>): void {
			common.shape.value = shape;
			common.size.value.copy(size);
			common.beyond.value = light.beyond!.value as number;
			for (const { material, foam } of made) {
				if (!foam) continue;
				// The same numbers as those of the things, so they need to be given only once.
				if (!material.uniforms.sunFrom) Object.assign(material.uniforms, light);
				material.uniforms.risen!.value = risenAt(light.seconds!.value as number, foam);
			}
			renderer.render(own as never, camera);
		},
		drop: () => ends.forEach((end) => end())
	};
}
