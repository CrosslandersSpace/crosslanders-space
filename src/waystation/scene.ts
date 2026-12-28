import {
	AmbientLight, type AnimationAction, type AnimationClip, AnimationMixer, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, DataTexture, DepthTexture, DirectionalLight, DoubleSide, Euler,
	Float32BufferAttribute, FloatType, Fog, Group, HalfFloatType, IcosahedronGeometry, InstancedMesh, LinearFilter, LoopOnce, type Material, Matrix4, Mesh, MeshBasicMaterial,
	type MeshStandardMaterial, MeshToonMaterial, type MeshToonMaterialParameters, type Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, ShaderMaterial,
	SkinnedMesh, SphereGeometry, SRGBColorSpace, Texture, UniformsLib, UniformsUtils, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, Box3
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SET_IDS, type SetId } from '../lib/waystation/sets.ts';
import { FIELD } from '../lib/waystation/views.ts';
import { ARCHED, CLOUDS, COPY, CROWN, GROUND_COLOUR, GROUND_TOOLS, LINES, SKY } from './shaders.ts';

/** Numbers that look random and are the same each time, so that the pictures and the scene agree. */
let seed = 7;
const part = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const within = (least: number, most: number) => least + part() * (most - least);
const smooth = (from: number, to: number, x: number) => {
	const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
	return t * t * (3 - 2 * t);
};
const hash = (x: number, z: number) => {
	const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
	return s - Math.floor(s);
};
const noise = (x: number, z: number) => {
	const i = Math.floor(x);
	const j = Math.floor(z);
	const u = smooth(0, 1, x - i);
	const v = smooth(0, 1, z - j);
	return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};

/* The island. Metres; the front is +Z. */
const HALF_WIDE = 20;
const HALF_DEEP = 12.4;
const edge = (a: number) => 1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5 + 2.2) + 0.035 * Math.sin(a * 9);
/** Metres to the edge of the paved way, negative on it. The same as `way` in the shader. */
const toWay = (x: number, z: number) => {
	const across = Math.abs(z - (3.1 + 0.9 * Math.sin(x * 0.28))) - 0.95;
	const front = z > 2 ? Math.abs(x - (1.2 + 0.8 * Math.sin(z * 0.5))) - 1 : 9;
	return Math.min(across, front, Math.hypot(x - 0.5, (z - 2.2) * 1.15) - 3.3);
};
const height = (x: number, z: number) => {
	const d = Math.hypot(x / HALF_WIDE, z / HALF_DEEP);
	const hill = 1.5 * smooth(-3, -11, z) * smooth(1.05, 0.55, d) * (0.6 + 0.4 * noise(x * 0.16 + 4, z * 0.16));
	return hill + 0.16 * (noise(x * 0.5, z * 0.5) - 0.5) * smooth(0, 1.6, toWay(x, z)) - smooth(0.9, 1.04, d);
};
/** Where grass would stand in things. */
const isFree = (x: number, z: number) =>
	Math.hypot(x + 11.4, (z - 4.9) * 0.95) > 3.5 && Math.hypot(x + 4.4, z - 7) > 1.5 && Math.hypot(x - 12.2, z - 3.6) > 1.9 && !(Math.abs(x - 6.4) < 2.6 && z > -2 && z < 0.6);

/** Light and shade with a clear edge between them, as the game draws them. */
const tones = (() => {
	const steps = 128;
	const data = new Uint8Array(steps * 4);
	for (let i = 0; i < steps; i++) {
		const v = 255 * smooth(0.555, 0.585, i / (steps - 1));
		data.set([v, v, v, 255], i * 4);
	}
	const texture = new DataTexture(data, steps, 1);
	texture.minFilter = texture.magFilter = LinearFilter;
	texture.needsUpdate = true;
	return texture;
})();
const paint = (more: MeshToonMaterialParameters = {}) => new MeshToonMaterial({ gradientMap: tones, ...more });

type At = { x: number; z: number; turn?: number; scale?: number; /** Metres above the ground. */ up?: number; /** Metres above the sea of clouds, whatever the ground. */ y?: number };
type Placed = At & { model: string };
const at = (model: string, x: number, z: number, turn = 0, more: Omit<At, 'x' | 'z' | 'turn'> = {}): Placed => ({ model, x, z, turn, ...more });

const HOUSE = { x: -9.6, z: -4.4 };
const wall = (model: string, x: number, z: number, turn: number, up = 0): Placed => at(model, HOUSE.x + x, HOUSE.z + z, turn, { y: height(HOUSE.x, HOUSE.z + 2) + 0.1 + up });
const PLACED: Placed[] = [
	at('tree-nut-big', -17, -3.4, 20, { scale: 0.86, up: -0.05 }),
	at('tree-fruit-big', -14.6, -7.6, 90, { up: -0.05 }),
	at('tree-pine', -10.6, -10.8, 0, { scale: 0.92, up: -0.05 }),
	at('tree-nut-big', -2.6, -11, 200, { scale: 0.92, up: -0.05 }),
	at('eudora-house', 1.5, -7.9, -6),
	at('tree-cluster', -1.9, -7.4, 0, { scale: 0.8, up: -0.05 }),
	at('tree-cluster', -18.6, 1.6, 50, { scale: 0.8, up: -0.05 }),
	// The house.
	wall('3101', 0, 3.5, 0), wall('3109', 3.5, 0, 90), wall('3105', 0, -3.5, 180), wall('3109', -3.5, 0, 270),
	wall('3107', 3.5, 3.5, 0), wall('3107', -3.5, 3.5, 270), wall('3107', 3.5, -3.5, 90), wall('3107', -3.5, -3.5, 180),
	wall('3102', 0, 0, 0, 5), wall('3104', 0, 5, 0, -0.45),
	// The stop of the trolley.
	at('station-cover-iron', 13.4, -3.4, 0, { scale: 0.9 }), at('station-pole', 18, -2.4, 0, { scale: 0.75 }), at('sign', 10.4, -1.6, 10),
	// What stands at the places.
	at('1466', 3, 4.2, -10), at('1457', -5.4, 2),
	at('1462', 6.4, -1.6, 0, { scale: 0.85 }), at('bulletin-board', 8.1, -1.25, 0, { scale: 0.85, up: 1.5 }), at('easel', 9.4, 0.2, -24, { scale: 1.3 }),
	at('telescope', -17, 3.4, -30, { scale: 1.3 }),
	at('1188', 12.4, 3.6, 12), at('1231', 12.4, 3.6, 0, { up: 1 }), at('1413', 11.6, 3.9, 0, { up: 1 }),
	at('1239', 0.6, -3.4), at('553', 0.6, -3.4, -10, { up: 0.5 }),
	at('1198', -2.6, -4.6), at('1198', -4.7, -4.6),
	// Bushes and flowers.
	at('3061', -5.4, -7.6), at('3064', -16, 0.4, 60), at('3061', 16.4, 1.2, 60), at('1479', 3, 8.6), at('1479', -2.6, 8.2), at('1479', -4.4, 7.6)
];
/** The train of the game has two cars. The first leads, its front is at -X; the second hangs this far behind it. */
const TRAIN = [at('trolley', 0, 0, 0, { y: 0 }), at('trolley-2', 9.737, 0, 0, { y: 0 })];
const RAIL = { y: 0.5, z: -13.4, stop: 8.6, away: 62 };
/** Seconds: it stands, leaves, is away, comes. Then it begins again. */
const TIMES = { stands: 40, leaves: 14, away: 4, comes: 14 };
/** Metres along X from where it stops. It flies towards -X. */
export function trainAt(seconds: number): number {
	const { stands, leaves, away, comes } = TIMES;
	const t = seconds % (stands + leaves + away + comes);
	if (t < stands) return 0;
	if (t < stands + leaves) return -RAIL.away * ((t - stands) / leaves) ** 2;
	return t < stands + leaves + away ? -RAIL.away : RAIL.away * (1 - (t - stands - leaves - away) / comes) ** 2;
}
/** Sets of furniture in the garden, one at a time. Each stands around the middle of its rug. */
const GARDEN = { x: -11.4, z: 5.2 };
const inGarden = (model: string, x: number, z: number, turn = 0, up = 0): Placed => at(model, GARDEN.x + x, GARDEN.z + z, turn, { up });
const SETS = {
	wild: [
		inGarden('1494', 0, 0, 0, 0.05), inGarden('1485', -1.2, -1.7), inGarden('1486', 1.2, -1.7), inGarden('1482', 1.2, -1.7, 0, 0.5),
		inGarden('1488', -1.6, -2.4), inGarden('1488', 0.4, -2.4), inGarden('1488', 2.4, -2.4), inGarden('1481', -0.8, 0.5, 20, 0.06), inGarden('1495', 0.9, 0.3, 0, 0.06)
	],
	witch: [
		inGarden('1508', 0, 0, 0, 0.05), inGarden('1500', 0, 0.1, 0, 0.06), inGarden('1512', -1.7, -1.3, 20), inGarden('1507', -1.7, -1.3, 0, 1),
		inGarden('1498', 1.7, -1.3, -20), inGarden('1502', 1.5, 1, -30), inGarden('1514', -1.4, 1.2)
	],
	cafe: [
		inGarden('1407', 0, 0, 0, 0.05), inGarden('1411', 0, 0, 0, 0.06), inGarden('1413', -0.25, 0, 30, 1.05), inGarden('1418', 0.35, 0.25, 0, 1.05), inGarden('1419', -1.5, 0.3),
		inGarden('1419', 1.5, 0.4), inGarden('1410', -1.9, -1.4, 10), inGarden('1412', 1.9, -1.4), inGarden('1417', 1.9, -1.4, 0, 1)
	],
	swamp: [
		inGarden('1371', 0, 0.3, 0, 0.05), inGarden('1372', 0, -1.5), inGarden('1377', 0.2, 0.4, 0, 0.1), inGarden('1375', 0.2, 0.4, 0, 1.1), inGarden('1373', 2.1, -1.3),
		inGarden('1374', -2.4, -0.4, 60), inGarden('1378', -1.4, 0.9, 50)
	]
} satisfies Record<SetId, Placed[]>;
/** They stand before other places, and are not there when one of those is looked at. */
const BEFORE: Placed[] = [at('1478', 9.8, 8.6), at('1488', 5.2, 10, -6), at('1488', 7.2, 9.8, -8)];
/** Who lives here, and the mirror beside one of them. Each can be hidden. */
export const RESIDENTS = {
	mirror: at('1', 6.9, 4.1, -62, { scale: 1.1 }),
	eudora: at('eudora', -1.6, 6.4, 8, { scale: 1.25 }),
	nibbit: at('nibbit', 4.3, 5.4, -14, { scale: 1.25 }),
	housebear: at('housebear', -9.5, 6.9, -20, { scale: 1.25 }),
	djbear: at('djbear', -0.9, -2.5, 16, { scale: 1.2 }),
	painterbear: at('painterbear', 4.7, -0.1, 4, { scale: 1.25 }),
	candlewic: at('candlewic', -4.1, -2.7, 30, { scale: 1.1 }),
	marj: at('marj', 10.3, 1.9, 12, { scale: 1.1 }),
	clothingbear: at('clothingbear', 8.7, 4.7, -14, { scale: 1.25 }),
	'fluffalo-spring': at('fluffalo-spring', -5.8, 7.4, 30),
	'spirit-small': at('spirit-small', 2.5, -2.7, -28, { scale: 0.75 }),
	'spirit-small-2': at('spirit-small-2', 13.9, 1.6, -20, { scale: 0.72 }),
	'spirit-bird': at('spirit-bird', -14.6, 2.2, 20, { scale: 0.6 })
};
export type Resident = keyof typeof RESIDENTS;

const breathe = () => new Promise<void>((done) => setTimeout(done));

/**
 * The Waystation. `models` by name; one that is missing leaves its place empty. Throws without WebGL, and where the
 * processor would have to draw. In steps, so that the page answers meanwhile.
 */
export async function buildScene(canvas: HTMLCanvasElement, models: ReadonlyMap<string, Uint8Array<ArrayBuffer>>) {
	seed = 7;
	const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = PCFShadowMap;
	// Nothing that throws a shadow moves.
	renderer.shadowMap.autoUpdate = false;
	renderer.shadowMap.needsUpdate = true;
	const scene = new Scene();
	scene.fog = new Fog('#cfeaf0', 70, 330);
	const camera = new PerspectiveCamera(FIELD, 1, 0.5, 900);

	// Measured on pictures of the game: blue shade, warm light.
	const bright = Math.PI * 1.06;
	const shade = new AmbientLight(0xffffff, bright);
	shade.color.setRGB(0.47, 0.56, 0.66);
	const sun = new DirectionalLight(0xffffff, bright);
	sun.color.setRGB(0.55, 0.44, 0.31);
	sun.position.set(-26, 40, 24);
	sun.castShadow = true;
	Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 28, bottom: -24, near: 1, far: 110 });
	const most = Math.min(4096, renderer.capabilities.maxTextureSize);
	sun.shadow.mapSize.set(most, most);
	Object.assign(sun.shadow, { bias: -0.0004, normalBias: 0.05, radius: 1.2 });
	scene.add(shade, sun, sun.target);

	scene.add(
		new Mesh(
			new SphereGeometry(800, 32, 24),
			new ShaderMaterial({
				side: BackSide,
				depthWrite: false,
				uniforms: { high: { value: new Color('#3aa0ee') }, middle: { value: new Color('#7accf8') }, low: { value: new Color('#d9f4fb') } },
				vertexShader: ARCHED,
				fragmentShader: SKY
			})
		)
	);

	const puff = new IcosahedronGeometry(1, 2);
	const clouds = makeClouds(puff);
	scene.add(clouds);
	await breathe();
	scene.add(makeGround());
	await breathe();
	const island = new Group();
	scene.add(island);
	for (const plants of makePlants()) island.add(plants);
	const floor = new Mesh(new BoxGeometry(8.4, 1.6, 8.4), paint({ color: '#a79c8f' }));
	floor.position.set(HOUSE.x, height(HOUSE.x, HOUSE.z + 2) - 0.7, HOUSE.z);
	floor.receiveShadow = true;
	island.add(floor);
	await breathe();

	const loader = new GLTFLoader();
	const loaded = new Map<string, Promise<Group | null>>();
	const loadedClips = new Map<string, AnimationClip[]>();
	const load = (name: string): Promise<Group | null> => {
		if (!loaded.has(name)) loaded.set(name, read(name));
		return loaded.get(name)!;
	};
	async function read(name: string): Promise<Group | null> {
		const file = models.get(name);
		if (!file) return null;
		await breathe();
		const { scene: group, animations } = await loader.parseAsync(file.buffer, '');
		loadedClips.set(name, animations);
		group.traverse((o) => {
			if (!(o instanceof Mesh)) return;
			const own = o.material as MeshStandardMaterial;
			o.material = paint({
				map: own.map,
				color: own.color.clone().multiplyScalar(1.45),
				vertexColors: own.vertexColors,
				alphaTest: own.alphaTest || (own.transparent && own.map ? 0.5 : 0),
				side: own.side,
				emissive: own.emissive,
				emissiveMap: own.emissiveMap,
				emissiveIntensity: own.emissiveIntensity
			});
			o.castShadow = true;
			// Shadows are drawn once: on a body that moves its own would stay behind.
			o.receiveShadow = !(o instanceof SkinnedMesh);
		});
		return group;
	}
	const place = async ({ model, x, z, turn = 0, scale = 1, up = 0, y }: Placed, into: Object3D = island): Promise<Group> => {
		const spot = new Group();
		spot.position.set(x, (y ?? height(x, z)) + up, z);
		spot.rotation.y = (turn * Math.PI) / 180;
		spot.scale.setScalar(scale);
		into.add(spot);
		const group = await load(model);
		// A body with bones is there once, and a plain copy would hang on the bones of the first.
		if (group) spot.add(loadedClips.get(model)?.length ? group : group.clone());
		return spot;
	};
	const residents = {} as Record<Resident, Group>;
	const sets = {} as Record<SetId, Group[]>;
	const train = new Group();
	train.position.set(RAIL.stop, RAIL.y, RAIL.z);
	scene.add(train);
	const before: Group[] = [];
	const floats: Object3D[] = [];

	const beacon = makeIsland(puff, 5, -1, -112, 15);
	const onBeacon = new Group();
	onBeacon.position.copy(beacon.position);
	floats.push(makeIsland(puff, -52, 7, -84, 11), makeIsland(puff, 64, 12, -110, 13), beacon, onBeacon);
	scene.add(...floats);
	await Promise.all([
		...PLACED.map((p) => place(p)),
		...BEFORE.map(async (p) => before.push(await place(p))),
		...TRAIN.map(async (p) => {
			// It moves, and shadows are drawn once.
			(await place(p, train)).traverse((o) => (o.castShadow = false));
		}),
		...SET_IDS.map(async (id) => (sets[id] = await Promise.all(SETS[id].map((p) => place(p))))),
		...(Object.keys(RESIDENTS) as Resident[]).map(async (name) => (residents[name] = await place(RESIDENTS[name]))),
		place(at('beacon', 0, 0, 0, { scale: 1.15, y: 4.6 }), onBeacon),
		...FAR.map(async ([kind, x, y, z, high, colour]) => {
			const group = (await load(`sky-island-${kind}`))?.clone();
			if (!group) return;
			group.traverse((o) => {
				if (o instanceof Mesh) o.material = new MeshBasicMaterial({ color: colour, map: (o.material as MeshToonMaterial).map, alphaTest: 0.5, side: DoubleSide, fog: false });
			});
			const box = new Box3().setFromObject(group);
			group.scale.setScalar(high / (box.max.y - box.min.y));
			group.position.set(x, y, z);
			scene.add(group);
		}),
		...PHOTOS.map(async ([x, y, turn], i) => {
			const file = models.get(`photo-${i + 1}`);
			const card = new Group();
			const paper = new Mesh(new BoxGeometry(1.34, 1.02, 0.03), paint({ color: '#fffdf6' }));
			paper.castShadow = true;
			card.add(paper);
			if (file) {
				const map = new Texture(await createImageBitmap(new Blob([file], { type: 'image/webp' }), { imageOrientation: 'flipY' }));
				Object.assign(map, { flipY: false, colorSpace: SRGBColorSpace, needsUpdate: true });
				const picture = new Mesh(new PlaneGeometry(1.2, 0.8), new MeshBasicMaterial({ map }));
				picture.position.set(0, 0.05, 0.02);
				card.add(picture);
			}
			card.position.set(x, height(6.4, -1.2) + y, -1.2);
			card.rotation.z = turn;
			island.add(card);
		})
	]);

	// They move as in the game while nobody speaks to them. Who has no movement of the game breathes at least.
	type Alive = { name: Resident; body: Object3D; i: number; moves?: { mixer: AnimationMixer; rest: AnimationAction; wave: AnimationAction | null } };
	const alive = (Object.keys(RESIDENTS) as Resident[]).flatMap((name, i): Alive[] => {
		const body = residents[name].children[0];
		if (!body || name === 'mirror') return [];
		const clips = loadedClips.get(RESIDENTS[name].model) ?? [];
		const idle = clips.find((c) => c.name === 'idle');
		if (!idle) return [{ name, body, i }];
		const mixer = new AnimationMixer(body);
		const rest = mixer.clipAction(idle).play();
		// Not all in the same step.
		mixer.update(i * 1.7);
		const extra = clips.find((c) => c.name === 'extra');
		const wave = extra ? mixer.clipAction(extra).setLoop(LoopOnce, 1) : null;
		if (wave) {
			wave.clampWhenFinished = true;
			mixer.addEventListener('finished', () => rest.reset().play().crossFadeFrom(wave, 0.3, false));
		}
		return [{ name, body, i, moves: { mixer, rest, wave } }];
	});
	let drifted = 0;

	const lights = Array.from({ length: 26 }, (_, n) => {
		const light = new Mesh(new SphereGeometry(1, 10, 8), new MeshBasicMaterial({ color: n % 3 ? '#dffcff' : '#fff3b8' }));
		light.scale.setScalar(within(0.05, 0.13));
		light.position.set(within(-19, 19), within(1.5, 9), within(-9, 8));
		scene.add(light);
		return { light, home: light.position.clone() };
	});

	/** All is drawn into this first: the lines are found in the distances. */
	const drawn = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4, depthTexture: new DepthTexture(4, 4, FloatType) });
	const lines = new ShaderMaterial({
		depthTest: false,
		depthWrite: false,
		uniforms: { picture: { value: drawn.texture }, depth: { value: drawn.depthTexture }, step: { value: new Vector2() }, range: { value: new Vector2(camera.near, camera.far) } },
		vertexShader: COPY,
		fragmentShader: LINES
	});
	const sheet = new FullScreenQuad(lines);

	return {
		camera,
		residents,
		sets,
		before,
		lights,
		size(width: number, height: number, ratio: number): void {
			renderer.setPixelRatio(ratio);
			renderer.setSize(width, height, false);
			const x = Math.max(1, Math.round(width * ratio));
			const y = Math.max(1, Math.round(height * ratio));
			drawn.setSize(x, y);
			// A line is as thick on every screen.
			const thick = Math.max(1, y / 900);
			(lines.uniforms.step!.value as Vector2).set(thick / x, thick / y);
		},
		/** `time` in milliseconds: what floats, and the clouds. */
		drift(time: number): void {
			for (const [i, one] of floats.entries()) one.position.y = (one.userData.y ??= one.position.y) + 0.45 * Math.sin(time / 2600 + Math.min(i, 2) * 2);
			for (const [i, { light, home }] of lights.entries()) light.position.set(home.x + Math.sin(time / 3100 + i) * 0.8, home.y + Math.sin(time / 2300 + i * 1.7) * 0.5, home.z);
			train.position.x = RAIL.stop + trainAt(time / 1000);
			train.position.y = RAIL.y + 0.12 * Math.sin(time / 1700);
			const passed = Math.min(0.2, Math.max(0, (time - drifted) / 1000));
			drifted = time;
			for (const { body, moves, i } of alive) {
				if (moves) moves.mixer.update(passed);
				else {
					const breath = Math.sin(time / 620 + i * 1.9);
					body.scale.set(1 - 0.006 * breath, 1 + 0.014 * breath, 1 - 0.006 * breath);
					body.rotation.set(0, 0.05 * Math.sin(time / 2300 + i * 2.3), 0.018 * Math.sin(time / 1500 + i));
				}
			}
			clouds.position.x = Math.sin(time / 60_000) * 14;
		},
		/** Somebody has come to this one. */
		greet(name: Resident): void {
			const moves = alive.find((a) => a.name === name)?.moves;
			if (moves?.wave && !moves.wave.isRunning()) moves.wave.reset().play().crossFadeFrom(moves.rest, 0.25, false);
		},
		/** Ends when everything asked for until now is drawn. The page goes on meanwhile. */
		async finished(): Promise<void> {
			const gl = renderer.getContext() as WebGL2RenderingContext;
			const drawnAll = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
			gl.flush();
			// A context that is lost has nothing more to wait for: then the answer is no longer this one.
			while (drawnAll && gl.clientWaitSync(drawnAll, 0, 0) === gl.TIMEOUT_EXPIRED) await new Promise((next) => setTimeout(next, 8));
			gl.deleteSync(drawnAll);
		},
		draw(): void {
			renderer.setRenderTarget(drawn);
			renderer.render(scene, camera);
			renderer.setRenderTarget(null);
			sheet.render(renderer);
		},
		shadowsAgain(): void {
			renderer.shadowMap.needsUpdate = true;
		},
		close(): void {
			scene.traverse((o) => {
				if (!(o instanceof Mesh)) return;
				(o.geometry as BufferGeometry).dispose();
				for (const material of [o.material as Material].flat()) material.dispose();
			});
			drawn.dispose();
			sheet.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		}
	};
}
export type WaystationScene = Awaited<ReturnType<typeof buildScene>>;

/** Shapes of the game's islands far away: kind, place, metres high, colour of the air before them. */
const FAR: [kind: number, x: number, y: number, z: number, high: number, colour: string][] = [
	[1, -120, -6, -205, 46, '#9fcdf0'],
	[2, 92, -8, -212, 54, '#9fcdf0'],
	[5, 34, -12, -225, 40, '#b4d9f3'],
	[3, -34, -10, -222, 38, '#b4d9f3'],
	[2, -74, -10, -235, 30, '#c3e1f5'],
	[5, 148, -10, -225, 38, '#b4d9f3']
];
/** On the board: place, height, turn. */
const PHOTOS: [x: number, y: number, turn: number][] = [[5.45, 3.05, 0.05], [6.85, 3.15, -0.04], [6, 1.75, -0.03]];

function makeClouds(puff: BufferGeometry): InstancedMesh {
	const balls: [x: number, y: number, z: number, size: number, flat: number][] = [];
	const heap = (x: number, y: number, z: number, wide: number, high: number, count: number) => {
		for (let i = 0; i < count; i++) {
			const t = part();
			const a = within(-1, 1);
			const top = high * (1 - Math.abs(a)) ** 0.8 * (0.6 + 0.4 * part());
			balls.push([x + a * wide, y + t * top, z + within(-0.35, 0.35) * wide, (0.13 + 0.1 * part()) * Math.min(wide, high * 1.2) * (1.15 - 0.55 * t), 0.85]);
		}
	};
	for (let row = 0; row < 26; row++) {
		const z = 34 - row * row * 0.52 - row * 4;
		const span = 40 + (34 - z) * 0.62;
		for (let i = 0; i < 20; i++)
			balls.push([-span + (2 * span * (i + part())) / 20, -15.5 + within(-1, 1.4) - (34 - z) * 0.006, z + within(-3, 3), (3.4 + (34 - z) * 0.026) * within(1, 1.75), 0.62]);
	}
	heap(-118, -14, -200, 46, 62, 230);
	heap(-60, -14, -220, 34, 30, 90);
	heap(20, -14, -260, 60, 24, 170);
	heap(52, -14, -235, 26, 46, 130);
	heap(112, -14, -225, 40, 50, 190);
	heap(150, -14, -210, 40, 30, 90);
	heap(66, -14, -255, 30, 20, 50);
	const material = new ShaderMaterial({
		fog: true,
		uniforms: UniformsUtils.merge([
			UniformsLib.fog,
			{ sun: { value: new Vector3(-26, 40, 24).normalize() }, lit: { value: new Color('#ffffff') }, middle: { value: new Color('#dceffa') }, dark: { value: new Color('#b7dcf2') } }
		]),
		vertexShader: CROWN,
		fragmentShader: CLOUDS
	});
	const clouds = new InstancedMesh(puff, material, balls.length);
	const place = new Matrix4();
	for (const [i, [x, y, z, size, flat]] of balls.entries()) clouds.setMatrixAt(i, place.compose(new Vector3(x, y, z), new Quaternion(), new Vector3(size * 1.12, size * flat, size)));
	clouds.frustumCulled = false;
	return clouds;
}

function makeGround(): Mesh {
	const around = 220;
	const rings = 70;
	const positions: number[] = [];
	const colours: number[] = [];
	const put = (x: number, y: number, z: number, colour: Color) => {
		positions.push(x, y, z);
		colours.push(colour.r, colour.g, colour.b);
	};
	/** The shader draws grass and way itself wherever this is. */
	const grass = new Color(1, 1, 1);
	const rock = new Color('#c9c6b6');
	const darkRock = new Color('#b3b0a4');
	for (let i = 0; i <= rings; i++)
		for (let j = 0; j < around; j++) {
			const a = (j / around) * Math.PI * 2;
			const r = (i / rings) * edge(a);
			const x = Math.cos(a) * r * HALF_WIDE;
			const z = Math.sin(a) * r * HALF_DEEP;
			put(x, height(x, z), z, grass);
		}
	const levels = [[1, -1.9], [0.955, -3], [0.84, -5.2], [0.66, -8], [0.44, -11.5], [0.2, -15], [0.02, -18]] as const;
	for (const [q, [size, y]] of levels.entries())
		for (let j = 0; j < around; j++) {
			const a = (j / around) * Math.PI * 2;
			const r = edge(a) * size * (q < 1 ? 1 : 0.86 + 0.3 * noise(Math.cos(a) * 9 + q * 3, Math.sin(a) * 9 + q));
			put(Math.cos(a) * r * HALF_WIDE, y + (q ? 1.4 * (noise(j * 0.21, q * 5) - 0.5) : 0), Math.sin(a) * r * HALF_DEEP, q < 2 ? grass : noise(j * 0.09, q * 2) > 0.5 ? darkRock : rock);
		}
	const faces: number[] = [];
	for (let i = 0; i < rings + levels.length; i++)
		for (let j = 0; j < around; j++) {
			const a = i * around + j;
			const b = i * around + ((j + 1) % around);
			faces.push(a, b, a + around, b, b + around, a + around);
		}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
	geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
	geometry.setIndex(faces);
	geometry.computeVertexNormals();
	const material = paint({ vertexColors: true, side: DoubleSide });
	material.onBeforeCompile = (shader) => {
		shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 at;').replace('#include <begin_vertex>', '#include <begin_vertex>\nat = position;');
		shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${GROUND_TOOLS}`).replace('#include <color_fragment>', `#include <color_fragment>\n${GROUND_COLOUR}`);
	};
	const ground = new Mesh(geometry, material);
	ground.receiveShadow = ground.castShadow = true;
	return ground;
}

function makePlants(): InstancedMesh[] {
	const points: number[] = [];
	for (let k = 0; k < 5; k++) {
		const a = k * 1.26;
		const [x, z] = [Math.cos(a) * 0.1, Math.sin(a) * 0.1];
		const [dx, dz] = [-Math.sin(a) * 0.045, Math.cos(a) * 0.045];
		points.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x * 2.3, 0.24 + 0.09 * (k % 3), z * 2.3);
	}
	const tuft = new BufferGeometry();
	tuft.setAttribute('position', new Float32BufferAttribute(points, 3));
	tuft.setAttribute('normal', new BufferAttribute(new Float32Array(points.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
	const spots = (tries: number, most: number, wide: number, wanted: (x: number, z: number) => boolean) => {
		const found: [number, number][] = [];
		for (let i = 0; i < tries && found.length < most; i++) {
			const a = within(0, Math.PI * 2);
			const r = Math.sqrt(part()) * wide;
			const [x, z] = [Math.cos(a) * r * HALF_WIDE, Math.sin(a) * r * HALF_DEEP];
			if (isFree(x, z) && wanted(x, z)) found.push([x, z]);
		}
		return found;
	};
	const strew = (shape: BufferGeometry, material: Material, places: [number, number][], colours: string[], set: (x: number, z: number) => Matrix4) => {
		const all = new InstancedMesh(shape, material, places.length);
		for (const [i, [x, z]] of places.entries()) {
			all.setMatrixAt(i, set(x, z));
			all.setColorAt(i, new Color(colours[i % colours.length]!));
		}
		return all;
	};
	const turned = new Quaternion();
	const grass = strew(tuft, paint({ side: DoubleSide }), spots(2600, 420, 0.95, (x, z) => toWay(x, z) > 0.25 && noise(x * 0.6, z * 0.6) > 0.62), ['#7fb145', '#9cc655', '#7fb145', '#c3d768'], (x, z) =>
		new Matrix4().compose(new Vector3(x, height(x, z) - 0.02, z), turned.setFromEuler(new Euler(0, within(0, 6), 0)), new Vector3(1, within(0.6, 1.25), 1).multiplyScalar(within(0.75, 1.15)))
	);
	grass.receiveShadow = true;
	const flowers = strew(new IcosahedronGeometry(0.075, 1), paint(), spots(420, 420, 0.93, (x, z) => toWay(x, z) > 0.4 && noise(x * 0.33 + 30, z * 0.33) > 0.6), ['#ffffff', '#ffd94f', '#ff9ec2', '#ffffff', '#c7a7ff'], (x, z) =>
		new Matrix4().compose(new Vector3(x, height(x, z) + within(0.2, 0.34), z), new Quaternion(), new Vector3(1, 0.7, 1).multiplyScalar(within(0.8, 1.4)))
	);
	return [grass, flowers];
}

/** One that floats at some distance. */
function makeIsland(puff: BufferGeometry, x: number, y: number, z: number, size: number): Group {
	const island = new Group();
	const top = new Mesh(new SphereGeometry(1, 28, 12, 0, 6.3, 0, 1.57), paint({ color: '#b6c873' }));
	top.scale.set(1.25, 0.34, 0.9);
	const rock = new Mesh(mergeVertices(new ConeGeometry(1.24, 1.7, 14, 5)), paint({ color: '#c2bfae' }));
	rock.rotation.x = Math.PI;
	rock.position.y = -0.84;
	rock.scale.z = 0.72;
	const points = rock.geometry.attributes.position!;
	for (let i = 0; i < points.count; i++) {
		const k = 0.82 + 0.36 * hash(i, x);
		points.setXYZ(i, points.getX(i) * k, points.getY(i), points.getZ(i) * k);
	}
	island.add(top, rock);
	for (let i = 0; i < 9; i++) {
		const bush = new Mesh(puff, paint({ color: ['#a9bd70', '#b08bd0', '#86a85a'][i % 3]! }));
		bush.scale.setScalar(within(0.12, 0.22));
		bush.position.set(within(-0.75, 0.75), 0.3 + within(0, 0.05), within(-0.4, 0.4));
		island.add(bush);
	}
	island.position.set(x, y, z);
	island.scale.setScalar(size);
	return island;
}
