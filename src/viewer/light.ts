import {
	type Blending, Box3, Color, CustomBlending, DepthTexture, EqualDepth, HalfFloatType, LessEqualDepth, type Material, Matrix4, Mesh, MeshStandardMaterial, NearestFilter, NoBlending, NormalBlending,
	OneFactor, OrthographicCamera, type PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, UnsignedIntType, Vector2, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer, WebGLRenderTarget
} from 'three';
import type { Shining } from '../lib/models/outfit.ts';

/**
 * The one light of the 3D view and of the pictures of the items. It needs only three.js, so a script without a page can
 * use it too. The tone is MEASURED on 19 colours of furniture in pictures of the running game's menus, on things whose dye
 * is known; it is not read from the game's files, and where the 1.37 comes from is open. The menus' light is a little
 * green and blue; that is left out, so greens and woods are a little warmer here:
 * - The colour of the dye strip counts as light (linear). It is 1.82 times as bright, and every channel is 1.37 times as
 *   far from the brightness of the colour, so what is dark in one channel gets darker there, down to nothing: the game
 *   does that too, seen on six of the 19. Near white it bends.
 * - No strong colour was measured whose brightest channel is above 207 of 255. There the 1.37 fades out until, from 235 on,
 *   no channel is lost that the colour has. This is NOT measured. All 19 colours stay as they were.
 * - There are two tones with a clear edge between them. The shade has 0.26, 0.30 and 0.36 of the light.
 * - What a person wears adds 0.6 of its own colour to all light (1.6 in the sun). This is read from its shader, and the pictures agree.
 * - A resident of the world takes 1.25 instead of 1.37, and none of the 0.6. This is FITTED to two pictures of two bears,
 *   not read from the game: 14 colours, mean error 0.039 (0 to 1); 0.050 with 1.37, 0.077 with the tone before. One bear, in
 *   shade, alone asks for 1.31; the other, too bright in its picture, for 1.10. Another resident in plain daylight, or the
 *   second bear in shade, would test it.
 * - Lines go around things and along their edges, in a dark tone of their own colour.
 * Corners that see little of the sky are a little darker. This and the width of the lines are not measured.
 * The light turns with the camera, as if the thing stood on a turntable.
 */
type Tone = { bright: number; strong: number; resident: number; knee: number; shade: readonly [number, number, number]; own: number; linear: boolean };
const TONES = {
	menus: { bright: 1.82, strong: 1.37, resident: 1.25, knee: 0.857, shade: [0.26, 0.3, 0.36], own: 0.6, linear: true },
	/** The tone before: measured in the drawings that the game has of some things, which are flatter than the things. */
	drawings: { bright: 1.5, strong: 1, resident: 1, knee: 0.7, shade: [0.71, 0.77, 0.83], own: 0, linear: false }
} satisfies Record<string, Tone>;
/** The one switch between them. */
const TONE: Tone = TONES.menus;
export const SHADE = TONE.shade;
/** How far a colour is spread from its brightness: that of a thing, and that of a resident. The only place for both. */
export const STRONG = { thing: TONE.strong, resident: TONE.resident } as const;
/** What a thing that a person wears has of its colour without any light. */
export const OWN = TONE.own;
/** The part of its colour with which a thing glows at night. */
const ALWAYS = 0.6;
/** How much each channel counts for the brightness of a colour. */
const PARTS = [0.2126, 0.7152, 0.0722] as const;
/** Where the sun stands, seen from the camera when it looks straight ahead: to the left, up, towards the eye. */
export const SUN = new Vector3(-0.65, 0.75, 0.45).normalize();
/** The radius of the sun: how soft the edge of its shadows is. */
const WIDE = 0.035;

type Three = readonly [number, number, number];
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
/** A colour in sRGB, 0 to 1, as it is shown in the sun, or in so much `light`. The same as `toned` below. */
export function lit(colour: Three, light: Three = [1, 1, 1], strong: number = STRONG.thing): Three {
	if (!TONE.linear) return colour.map((c, i) => bent(c * TONE.bright) * light[i]!) as unknown as Three;
	const seen = colour.map((c, i) => linear(c) * light[i]! * TONE.bright);
	const grey = seen.reduce((sum, c, i) => sum + c * PARTS[i]!, 0);
	const spread = held(colour.map(linear) as unknown as Three, strong);
	return seen.map((c) => bent(coded(Math.max(grey + spread * (c - grey), 0)))) as unknown as Three;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Directions on the disc of the sun and all around. Always the same ones, so that a picture can be made again. */
function directions(sun: number, sky: number): { from: Vector3; isSun: boolean }[] {
	const side = new Vector3(0, 1, 0).cross(SUN).normalize();
	const over = SUN.clone().cross(side);
	const disc = Array.from({ length: sun }, (_, i) => {
		const away = WIDE * Math.sqrt((i + 0.5) / sun);
		return { from: SUN.clone().addScaledVector(side, away * Math.cos(i * GOLDEN)).addScaledVector(over, away * Math.sin(i * GOLDEN)).normalize(), isSun: true };
	});
	const around = Array.from({ length: sky }, (_, i) => {
		const y = 1 - (2 * (i + 0.5)) / sky;
		const flat = Math.sqrt(1 - y * y);
		return { from: new Vector3(flat * Math.cos(i * GOLDEN), y, flat * Math.sin(i * GOLDEN)), isSun: false };
	});
	return [...disc, ...around];
}

const n = (value: number) => value.toFixed(6);
const vec = (c: readonly number[]) => `vec3(${c.map(n).join(', ')})`;
/** So many lamps shine at the same time. */
export const LAMPS = 6;
const HEAD = `
uniform int phase;
uniform mat4 toBeam;
uniform vec3 beamFrom;
uniform bool beamIsSun;
uniform float beamShare;
uniform float beamLift;
uniform float beamSlack;
uniform sampler2D beamDepth;
uniform sampler2D lightHere;
uniform vec2 lightSize;
uniform vec3 sunFrom;
uniform vec3 upwards;
uniform float night;
uniform float lampOn;
uniform vec3 lampAt[${LAMPS}];
uniform vec3 lampColour[${LAMPS}];
uniform float lampRadius[${LAMPS}];
uniform float lampExponent[${LAMPS}];
uniform vec3 glows[4];
uniform int shineSlots;
uniform float shineTimes;
uniform bool shineInPattern;
uniform float own;
uniform float strongHere;
/** The light of the lamps that comes to this point. */
vec3 lampsHere(vec3 facing) {
	vec3 all = vec3(0.0);
	for (int i = 0; i < ${LAMPS}; i++) {
		vec3 to = lampAt[i] + vViewPosition;
		float part = dot(to, to) / (lampRadius[i] * lampRadius[i]);
		if (lampOn == 0.0 || part >= 1.0) continue;
		all += lampColour[i] * lampOn * pow(1.0 - part, lampExponent[i]) * mix(0.25, 1.0, smoothstep(0.0, 0.12, dot(facing, normalize(to))));
	}
	return all;
}
/** x: how much of the sun is seen, y: how much of the sky. */
vec2 lightAt() {
	vec4 here = texture2D(lightHere, gl_FragCoord.xy / lightSize);
	// At the edge of a thing its light may not have been measured in this point, but beside it.
	if (here.a < 0.5) for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) here += texture2D(lightHere, (gl_FragCoord.xy + vec2(x, y)) / lightSize);
	return here.a < 0.5 ? vec2(1.0) : vec2(here.r / here.a, here.b > 0.0 ? here.g / here.b : 1.0);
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
/** What is shown of a (linear) colour in this light, in sRGB. */
vec3 toned(vec3 colour, vec3 light, float strong) {
	${
		TONE.linear
			? `vec3 seen = colour * light * ${n(TONE.bright)};
	return bent(sRGBTransferOETF(vec4(max(mix(vec3(dot(seen, ${vec(PARTS)})), seen, held(colour, strong)), 0.0), 1.0)).rgb);`
			: `return bent(sRGBTransferOETF(vec4(colour, 1.0)).rgb * ${n(TONE.bright)}) * light;`
	}
}
vec3 toned(vec3 colour, vec3 light) { return toned(colour, light, strongHere); }
`;
const BODY = `
if (phase == 0) { gl_FragColor = vec4(normal, vViewPosition.z); return; }
if (phase == 4) { gl_FragColor = vec4(toned(diffuseColor.rgb, vec3(1.0 + own)), 1.0); return; }
if (phase == 1) { gl_FragColor = vec4(0.0); return; }
if (phase == 2) {
	vec3 at = (toBeam * vec4(normal * beamLift - vViewPosition, 1.0)).xyz * 0.5 + 0.5;
	bool inside = all(greaterThan(at, vec3(0.0))) && all(lessThan(at, vec3(1.0)));
	float open = inside ? step(at.z - beamSlack, texture2D(beamDepth, at.xy).r) : 1.0;
	float met = max(dot(normal, beamFrom), 0.0);
	gl_FragColor = beamIsSun ? vec4(open, 0.0, 0.0, 1.0) * beamShare : vec4(0.0, met * open, met, 0.0);
	return;
}
vec2 light = lightAt();
float sunny = smoothstep(0.35, 0.65, light.x) * smoothstep(0.0, 0.05, dot(normal, sunFrom));
#ifdef IS_GROUND
	if (night > 0.0) {
		vec3 pool = lampsHere(normal);
		float most = max(max(pool.r, pool.g), pool.b);
		gl_FragColor = vec4(sRGBTransferEOTF(vec4(min(pool / max(most, 0.001), vec3(1.0)) * vec3(0.48, 0.42, 0.39), 1.0)).rgb, min(most, 1.0) * 0.8);
	} else {
	float dark = 0.34 * (1.0 - smoothstep(0.1, 0.9, light.x)) + 0.4 * smoothstep(0.18, 0.95, 1.0 - light.y);
	gl_FragColor = vec4(sRGBTransferEOTF(vec4(0.13, 0.13, 0.21, 1.0)).rgb, dark);
	}
#else
	vec3 here = mix(${vec(SHADE)}, vec3(1.0), sunny) * mix(vec3(0.66, 0.68, 0.76), vec3(1.0), smoothstep(0.1, 0.85, light.y));
	if (metalnessFactor > 0.0) {
		// Broad bands, as metal is drawn: bright towards the sun and the sky above, dark below.
		vec3 to = reflect(-normalize(vViewPosition), normal);
		float high = dot(to, upwards);
		float bright = 0.62 + 0.3 * smoothstep(-0.05, 0.05, high) + 0.45 * smoothstep(0.86, 0.9, dot(to, sunFrom));
		here *= mix(1.0, bright, metalnessFactor);
	}
	vec3 shown = toned(diffuseColor.rgb, here + own);
	if (night > 0.0) {
		vec3 near = min(lampsHere(normal), vec3(1.0));
		shown = shown * vec3(0.2, 0.23, 0.36) * (1.0 - near) + toned(diffuseColor.rgb, vec3(1.0)) * near;
		#ifdef USE_MAP
			float column = floor(vMapUv.x * float(textureSize(map, 0).x));
			for (int i = 0; i < 4; i++) if (glows[i].x == column) {
				shown = max(shown, toned(diffuseColor.rgb * mix(glows[i].z, glows[i].y, lampOn), vec3(${n(ALWAYS)})));
			}
		#endif
	}
	float alpha = diffuseColor.a;
	#ifdef USE_MAP
		if (shineSlots != 0 || shineInPattern) {
			float times = 1.0;
			if (shineInPattern) {
				times += (shineTimes - 1.0) * clamp((1.0 - alpha) * 255.0 / 127.0, 0.0, 1.0);
				alpha = 1.0;
			} else if (((shineSlots >> int(vMapUv.x * float(textureSize(map, 0).x))) & 1) == 1) times = shineTimes;
			// The game makes all light but that of the sun so many times as strong: by day that of the shade. The one lamp
			// that was measured keeps more of its weakest channel than other things do.
			if (times > 1.0) shown = max(shown, toned(diffuseColor.rgb * times, night > 0.0 ? vec3(${n(ALWAYS)}) : ${vec(SHADE)}, 1.0));
		}
	#endif
	gl_FragColor = vec4(sRGBTransferEOTF(vec4(shown, 1.0)).rgb, alpha);
#endif
`;
/**
 * Lines where the depth jumps or two faces meet in an edge. A round face turns too, but little from one point to the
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
uniform float dim;
vec4 at(vec2 by) { return texture2D(shape, (gl_FragCoord.xy + by) / size); }
void main() {
	vec4 here = at(vec2(0.0));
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
	gl_FragColor = vec4(own * own * 0.42 * dim, dark);
}`
};

/** `sun`, `sky`: numbers of directions. `map`: points along a shadow map. `line`: width of the lines for each 1000 points of height. */
export type Quality = { sun: number; sky: number; map: number; line: number };
/** While it is turned: without the dark corners, which need many directions. */
export const MOVING: Quality = { sun: 3, sky: 0, map: 1024, line: 1.6 };
export const RESTING: Quality = { sun: 8, sky: 88, map: 1024, line: 1.6 };
export const PICTURE: Quality = { sun: 16, sky: 240, map: 2048, line: 1.6 };

/** What is there instead of the sun. `on`: how much of the lamps, 0 to 1. `at`: in the scene. Those after the first `LAMPS` are left out. */
export type Night = { on: number; lamps: { at: Vector3; colour: Color; radius: number; exponent: number }[] };
/** A column of the strip of a material that is so many times as bright, on and off. */
export type Glow = { slot: number; on: number; off: number };

/** Draws `scene` in this light. No other light may be in it, and only materials of the kind `MeshStandardMaterial`. `who`: what the scene shows. */
export function openLight(renderer: WebGLRenderer, scene: Scene, who: keyof typeof STRONG = 'thing') {
	const uniforms = {
		strongHere: { value: STRONG[who] },
		phase: { value: 0 },
		toBeam: { value: new Matrix4() },
		beamFrom: { value: new Vector3() },
		beamIsSun: { value: true },
		beamShare: { value: 1 },
		beamLift: { value: 0 },
		beamSlack: { value: 0 },
		beamDepth: { value: null as DepthTexture | null },
		lightHere: { value: null as WebGLRenderTarget['texture'] | null },
		lightSize: { value: new Vector2() },
		sunFrom: { value: new Vector3() },
		upwards: { value: new Vector3() },
		night: { value: 0 },
		lampOn: { value: 0 },
		lampAt: { value: Array.from({ length: LAMPS }, () => new Vector3()) },
		lampColour: { value: Array.from({ length: LAMPS }, () => new Color()) },
		lampRadius: { value: Array.from({ length: LAMPS }, () => 1) },
		lampExponent: { value: Array.from({ length: LAMPS }, () => 1) }
	};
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
	let night: Night | null = null;
	const patch = (shader: WebGLProgramParametersWithUniforms, material: Material) => {
		Object.assign(shader.uniforms, uniforms, { glows: glowOf(material) }, shineOf(material));
		shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${HEAD}\nvoid main() {`).replace('#include <opaque_fragment>', BODY).replace('#include <colorspace_fragment>', 'gl_FragColor = linearToOutputTexel(gl_FragColor);');
	};
	const ready = new WeakSet<Material>();
	const floor = new MeshStandardMaterial({ transparent: true, depthWrite: false });
	floor.defines = { ...floor.defines, IS_GROUND: '' };
	floor.onBeforeCompile = (shader) => patch(shader, floor);
	const ground = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), floor);
	ground.renderOrder = -1;
	const eye = new OrthographicCamera();
	const lines = new ShaderMaterial({ ...LINES, transparent: true, depthTest: false, depthWrite: false, uniforms: { shape: { value: null }, colours: { value: null }, size: { value: new Vector2() }, wide: { value: 1 }, reach: { value: 1 }, dim: { value: 1 } } });
	const sheet = new Mesh(new PlaneGeometry(2, 2), lines);
	sheet.frustumCulled = false;
	const over = new Scene().add(sheet);
	const targets = new Map<string, WebGLRenderTarget>();
	const targetOf = (name: string, width: number, height: number) => {
		const old = targets.get(name);
		if (old?.width === width && old.height === height) return old;
		old?.depthTexture?.dispose();
		old?.dispose();
		const isMap = name === 'map';
		const made = new WebGLRenderTarget(width, height, { minFilter: NearestFilter, magFilter: NearestFilter, ...(!isMap && { type: HalfFloatType }) });
		if (isMap) made.depthTexture = new DepthTexture(width, height, UnsignedIntType);
		targets.set(name, made);
		return made;
	};

	/** Every material of the scene has this light before it is drawn for the first time. */
	const know = (material: MeshStandardMaterial) => {
		if (ready.has(material)) return;
		ready.add(material);
		material.onBeforeCompile = (shader) => patch(shader, material);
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
	function* steps(camera: PerspectiveCamera | OrthographicCamera, bounds: Box3, floorAt: number | null, { sun, sky, map, line }: Quality): Generator<void, void> {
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
		ground.visible = false;
		const shadows = targetOf('map', map, map);
		const light = targetOf('light', size.x, size.y);
		const shape = targetOf('shape', size.x, size.y);
		const colours = targetOf('colours', size.x, size.y);
		uniforms.lightSize.value.copy(size);
		uniforms.beamShare.value = 1 / sun;
		uniforms.beamLift.value = (radius / map) * 5;
		uniforms.beamSlack.value = 1.5 / map;
		camera.updateMatrixWorld();
		// Only around the upright axis: up stays up.
		const ahead = new Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
		const turn = new Matrix4().makeRotationY(Math.atan2(ahead.x, ahead.z));
		const inView = (v: Vector3) => v.transformDirection(camera.matrixWorldInverse);
		uniforms.sunFrom.value.copy(inView(SUN.clone().transformDirection(turn)));
		uniforms.upwards.value.copy(inView(new Vector3(0, 1, 0)));
		uniforms.night.value = night ? 1 : 0;
		uniforms.lampOn.value = night?.on ?? 0;
		for (let i = 0; i < LAMPS; i++) {
			const lamp = night?.lamps[i];
			uniforms.lampColour.value[i]!.copy(lamp?.colour ?? new Color(0));
			if (!lamp) continue;
			uniforms.lampAt.value[i]!.copy(lamp.at).applyMatrix4(camera.matrixWorldInverse);
			uniforms.lampRadius.value[i] = lamp.radius;
			uniforms.lampExponent.value[i] = lamp.exponent;
		}
		const into = (where: WebGLRenderTarget, phase: number, from: PerspectiveCamera | OrthographicCamera, fresh: boolean) => {
			uniforms.phase.value = phase;
			// What is drawn into must not be read at the same time, not even by a part of the program that is not run.
			uniforms.beamDepth.value = phase === 2 ? shadows.depthTexture : null;
			uniforms.lightHere.value = null;
			renderer.setRenderTarget(where);
			if (fresh) renderer.clear();
			renderer.render(scene, from);
		};
		const plain = { blending: NormalBlending, depthFunc: LessEqualDepth, depthWrite: true };
		const begin = () => {
			renderer.autoClear = false;
			renderer.setClearColor(0x000000, 0);
			for (const mesh of layers) mesh.visible = false;
			scene.add(ground);
		};
		/** As the caller had it. */
		const rest = () => {
			for (const material of solid) Object.assign(material, plain);
			Object.assign(floor, plain, { depthWrite: false });
			for (const mesh of layers) mesh.visible = true;
			scene.remove(ground);
			renderer.setRenderTarget(target);
			renderer.setClearColor(own.colour, own.alpha);
			renderer.autoClear = own.autoClear;
		};

		begin();
		for (const material of solid) material.blending = NoBlending;
		into(shape, 0, camera, true);
		into(colours, 4, camera, true);
		// The ground is behind all, so that it gets light only where it is seen.
		ground.visible = floorAt !== null;
		Object.assign(floor, { blending: NoBlending, depthWrite: true });
		into(light, 1, camera, true);
		for (const [i, { from, isSun }] of directions(sun, sky).entries()) {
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
			ground.visible = false;
			for (const material of solid) Object.assign(material, plain, { blending: NoBlending });
			into(shadows, 1, eye, true);

			uniforms.toBeam.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse).multiply(camera.matrixWorld);
			uniforms.beamFrom.value.copy(inView(to));
			uniforms.beamIsSun.value = isSun;
			ground.visible = floorAt !== null;
			for (const material of [...solid, floor]) Object.assign(material, { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, depthFunc: EqualDepth, depthWrite: false });
			into(light, 2, camera, false);
		}
		rest();
		uniforms.phase.value = 3;
		uniforms.beamDepth.value = null;
		uniforms.lightHere.value = light.texture;
		Object.assign(lines.uniforms, { shape: { value: shape.texture }, colours: { value: colours.texture }, size: { value: size }, wide: { value: Math.max((size.y / 1000) * line, 0.75) }, reach: { value: radius }, dim: { value: night ? 0.12 : 1 } });
		scene.add(ground);
		ground.visible = floorAt !== null;
		renderer.clear();
		renderer.autoClear = false;
		renderer.render(scene, camera);
		renderer.render(over, camera);
		rest();
	}
	return {
		steps,
		prepare,
		/** From the next drawing on. null: the sun again. */
		night(to: Night | null): void {
			night = to;
		},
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
			lines.dispose();
		}
	};
}
