import {
	AmbientLight, type AnimationAction, type AnimationClip, AnimationMixer, BackSide, type Bone, BoxGeometry, BufferAttribute, BufferGeometry, Color, DataTexture, DepthTexture, DirectionalLight, DoubleSide, Euler,
	Float32BufferAttribute, FloatType, Fog, FrontSide, Group, HalfFloatType, IcosahedronGeometry, InstancedMesh, LinearFilter, LoopRepeat, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshDepthMaterial, type MeshStandardMaterial,
	MeshToonMaterial, type MeshToonMaterialParameters, type Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Points, Quaternion, Scene, ShaderMaterial, SkinnedMesh, SphereGeometry, SRGBColorSpace,
	Texture, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Flame } from '../lib/contracts/assets.ts';
import type { Pack } from '../lib/waystation/pack.ts';
import { SET_IDS, type SetId } from '../lib/waystation/sets.ts';
import { FIELD, type Point, standFor, VIEWS } from '../lib/waystation/views.ts';
import { flameMaterial } from '../viewer/flames.ts';
import { ARCHED, COPY, GROUND_COLOUR, GROUND_TOOLS, LINES, SKY, SPARKS_GLOW, SPARKS_RISE } from './shaders.ts';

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

/* A plaza in a clearing of a grove. Metres; the front is +Z, the middle of the plaza is at 0, 0. */
/** The paved round. */
const ROUND = 8.6;
/** Metres to the edge of what is paved, negative on it. The same as `way` in the shader. */
const toWay = (x: number, z: number) => {
	const across = Math.abs(x) > 6 ? Math.abs(z - (1.4 + 0.9 * Math.sin(x * 0.28))) - 0.95 : 9;
	const front = z > 5 ? Math.abs(x - 0.8 * Math.sin(z * 0.5)) - 1.2 : 9;
	const back = z < 0 && z > -13 ? Math.abs(x) - 1.7 : 9;
	return Math.min(across, front, back, Math.hypot(x, z) - ROUND);
};
/** Even where the places are; hills all around behind them. */
const height = (x: number, z: number) => {
	const hills = smooth(21, 54, Math.hypot(x * 0.8, Math.min(z, 0))) * (3.4 + 4.6 * noise(x * 0.055 + 4, z * 0.05));
	return hills + 0.2 * (noise(x * 0.4, z * 0.4) - 0.4) * smooth(0, 1.8, toWay(x, z));
};
/** Where grass would stand in things. */
const isFree = (x: number, z: number) =>
	Math.hypot(x - GARDEN.x, (z - GARDEN.z) * 0.95) > 3.6 && Math.hypot(x - DESK.x, z - DESK.z) > 1.9 && !(Math.abs(x) < 8 && z < -10) && Math.hypot(x - BOARD.x, z - BOARD.z) > 1.6;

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

/** It keeps the storm away. */
const FIRE = { x: 0, z: 0, scale: 0.74 };
const DESK = { x: 11, z: 5 };
const BOARD = { x: 12.6, z: -2, turn: -42 };
/** Something at the board, as if it stood at 0 and looked to the front. */
const atBoard = (model: string, right: number, ahead: number, more: Partial<At> = {}): Placed => {
	const a = (BOARD.turn * Math.PI) / 180;
	return at(model, BOARD.x + right * Math.cos(a) + ahead * Math.sin(a), BOARD.z - right * Math.sin(a) + ahead * Math.cos(a), BOARD.turn + (more.turn ?? 0), { ...more });
};
const TREE = 'tree-nut-big';
const OTHER = 'tree-fruit-big';
const BUSH = '3061';
const FLOWERS = '1479';
const PLACED: Placed[] = [
	// Seats around the fire, open to the front.
	at('fire-bench', -5, 0.3, 90), at('fire-bench', 5, 0.3, -90), at('fire-stool', 3.4, -3.6, -140), at('fire-stool', -3.6, -3.4, 140),
	// The Shrineworks at the back, the large ones and two on the way there.
	at('beacon-guild', 0, -18, 0, { scale: 0.76 }), at('stone-lantern', -5, -8.6, 25, { scale: 1.1 }), at('stone-lantern', 4.4, -8.9, -30, { scale: 1.25 }),
	// What stands at the places.
	at('1466', 5.3, 5.6, -12),
	at('1198', -10.1, -8.2, 40), at('1198', -11.8, -6.8, 40),
	at('1239', 9.6, -6.6, -35), at('553', 9.6, -6.6, -45, { up: 0.5 }),
	atBoard('1462', 0, 0, { scale: 0.85 }), atBoard('bulletin-board', 1.8, 0.35, { scale: 0.85, up: 1.5 }), atBoard('easel', -2.3, 1.5, { scale: 1.3, turn: 20 }),
	at('1188', DESK.x, DESK.z, -28), at('1231', DESK.x, DESK.z, -28, { up: 1 }), at('1413', DESK.x - 0.7, DESK.z - 0.1, -28, { up: 1 }),
	// The stop of the train.
	at('station-cover-iron', 16.4, -9.4, 0, { scale: 0.85 }), at('sign', 12.2, -8.8, -10),
	// The grove, the near trees first.
	at(TREE, -17.6, -4.6, 20, { scale: 0.9 }), at(OTHER, -15.6, -11.6, 90), at(TREE, -10, -14.6, 200, { scale: 0.95 }), at(OTHER, 18.6, -1.6, 30, { scale: 0.9 }),
	at(TREE, -23, -10, 70, { scale: 1.1 }), at(OTHER, -17.5, -19, 150, { scale: 1.1 }), at(TREE, -9, -24, 300, { scale: 1.15 }), at(OTHER, 0.5, -28, 10, { scale: 1.2 }), at(TREE, 10, -22, 60, { scale: 1.1 }), at(OTHER, 17, -20, 210, { scale: 1.1 }), at(TREE, 24, -19, 10, { scale: 1.1 }),
	at(TREE, -28, -19, 40, { scale: 1.2 }), at(OTHER, 29, -13, 110, { scale: 1.1 }), at(TREE, -17, -31, 130, { scale: 1.3 }), at(TREE, 17, -33, 170, { scale: 1.3 }), at(OTHER, -29, -31, 80, { scale: 1.3 }), at(OTHER, 31, -29, 200, { scale: 1.3 }),
	at(BUSH, -13.6, -5.2), at(BUSH, -8, -11.2, 60), at(BUSH, 8.2, -10.6, 130), at(BUSH, 15.2, 1.6, 200), at(BUSH, -15.6, 5.4, 90), at(BUSH, 14.6, 7.6, 20),
	at(FLOWERS, -6.4, -8.6), at(FLOWERS, 6.6, -9.4, 50), at(FLOWERS, 8.4, 8.2, 20), at(FLOWERS, -4.6, 8.8), at(FLOWERS, 14.2, -5.6), at(FLOWERS, -13, 6.6)
];

/** The train of the game has two cars. The first leads, its front is at -X; the second hangs this far behind it. It floats above the ground. */
const TRAIN = [at('trolley', 0, 0, 0, { y: 0 }), at('trolley-2', 9.737, 0, 0, { y: 0 })];
/** Where its first car stands. */
const STOP = { x: 14.4, y: 0.5, z: -13.8 };
/** Sets of furniture in the garden, one at a time. Each stands around the middle of its rug. */
const GARDEN = { x: -13, z: 1.6 };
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
/** Who lives here, and the mirror beside one of them. They turn to whoever comes. */
export const RESIDENTS = {
	mirror: at('1', -9.5, 6.3, 48, { scale: 1.1 }),
	eudora: at('eudora', -2, -8, 14, { scale: 1.25 }),
	nibbit: at('nibbit', 3.4, 6, -16, { scale: 1.25 }),
	housebear: at('housebear', -10.4, 3.2, 40, { scale: 1.25 }),
	djbear: at('djbear', 7.9, -5.6, -38, { scale: 1.2 }),
	painterbear: at('painterbear', 10.4, -0.9, -30, { scale: 1.25 }),
	candlewic: at('candlewic', -9.3, -5.6, 44, { scale: 1.1 }),
	marj: at('marj', 9.4, 3.9, -40, { scale: 1.1 }),
	clothingbear: at('clothingbear', -7.8, 6.7, 30, { scale: 1.25 }),
	'fluffalo-spring': at('fluffalo-spring', -5.8, -3, 62),
	'spirit-small': at('spirit-small', 4.4, 2.6, -70, { scale: 0.8 })
};
export type Resident = keyof typeof RESIDENTS;
/** The movement of somebody who is spoken to. The other ones begin with `act-`. */
export const GREETING = 'extra';
/** The set that is in the garden at first. The others come when somebody asks for them. */
const FIRST_SET: SetId = SET_IDS[0]!;
/**
 * How many metres before the camera each model is, in its own axes: in the first view, and in the nearest of all views.
 * And the models that each other set of furniture adds. For the maker of the packs.
 */
export function modelsOfViews(): { near: Map<string, { home: number; nearest: number }>; sets: Partial<Record<SetId, string[]>> } {
	const near = new Map<string, { home: number; nearest: number }>();
	const eyes = Object.values(VIEWS).map((view) => standFor(view));
	const see = ({ model, scale = 1, x, z }: Placed) => {
		const far = ([a, b, c]: Point) => Math.max(1, Math.hypot(x - a, b, z - c) - sizeOf(model)) / scale;
		const old = near.get(model) ?? { home: Infinity, nearest: Infinity };
		near.set(model, { home: Math.min(old.home, far(standFor(VIEWS.home))), nearest: Math.min(old.nearest, ...eyes.map(far)) });
	};
	for (const placed of [at('bonfire', FIRE.x, FIRE.z, 0, { scale: FIRE.scale }), ...PLACED, ...SETS[FIRST_SET], ...Object.values(RESIDENTS)]) see(placed);
	for (const car of TRAIN) see({ ...car, x: car.x + STOP.x, z: STOP.z });
	for (const [kind, x, , z, size] of CLOUDS) see(at(`cloud-card-${kind}`, x, z, 0, { scale: size }));
	const sets = Object.fromEntries(SET_IDS.filter((id) => id !== FIRST_SET).map((id) => [id, [...new Set(SETS[id].map((p) => p.model))].filter((name) => !near.has(name))]));
	return { near, sets };
}
/** Metres from the middle of a thing to its edge, roughly. */
const sizeOf = (model: string) => ({ 'beacon-guild': 7, bonfire: 2.2, 'fire-bench': 1.6, trolley: 5, 'trolley-2': 5, 'station-cover-iron': 2.5, [TREE]: 1.2, [OTHER]: 1.2 })[model] ?? 0.8;

/** A material of a model, as it is drawn here. */
const painted = (own: MeshStandardMaterial) =>
	paint({
		map: own.map,
		color: own.color.clone().multiplyScalar(1.45),
		vertexColors: own.vertexColors,
		alphaTest: own.alphaTest || (own.transparent && own.map ? 0.5 : 0),
		side: own.side,
		emissive: own.emissive,
		emissiveMap: own.emissiveMap,
		emissiveIntensity: own.emissiveIntensity
	});

const breathe = () => new Promise<void>((done) => setTimeout(done));
const meshesOf = (root: Object3D) => {
	const meshes: Mesh[] = [];
	root.traverse((o) => o instanceof Mesh && meshes.push(o));
	return meshes;
};

/** Seconds between two things that somebody does unasked. What is shorter than `SHORT` is done more than once. */
const PAUSE: [least: number, most: number] = [3, 9];
const SHORT = 1.4;
/** So far a head turns away from the body, in radians, and a body turns in a second. */
const NECK = 0.95;
const SPIN = 3.2;

/** The head of somebody, and which way its face looks in the axes of its bone. */
type Head = { bone: Bone; face: Vector3; weight: number };
function headOf(body: Object3D): Head | null {
	let found: Head | null = null;
	body.traverse((o) => {
		if (found || !(o instanceof SkinnedMesh)) return;
		const i = o.skeleton.bones.findIndex((b) => b.name.toLowerCase() === 'head');
		if (i < 0) return;
		// As the skin was laid on, everybody looks to the front.
		const turned = new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(o.skeleton.boneInverses[i]!));
		found = { bone: o.skeleton.bones[i]!, face: new Vector3(0, 0, 1).applyQuaternion(turned).normalize(), weight: 0 };
	});
	return found;
}
const spot = new Vector3();
const looks = new Vector3();
const front = new Vector3();
const turning = new Quaternion();
const above = new Quaternion();
/** Turns a head towards a point, as far as a neck allows and as much as `weight` says. After the clips have moved it. */
function look({ bone, face, weight }: Head, body: Object3D, to: Vector3): void {
	body.updateWorldMatrix(true, true);
	bone.getWorldQuaternion(turning);
	looks.copy(face).applyQuaternion(turning).normalize();
	spot.setFromMatrixPosition(bone.matrixWorld);
	spot.subVectors(to, spot).normalize();
	front.set(0, 0, 1).transformDirection(body.matrixWorld);
	const away = front.angleTo(spot);
	if (away > NECK) spot.copy(front.lerp(spot, NECK / away)).normalize();
	const all = new Quaternion().setFromUnitVectors(looks, spot);
	const part = new Quaternion().slerp(all, weight).multiply(turning);
	bone.parent!.getWorldQuaternion(above);
	bone.quaternion.copy(above.invert().multiply(part));
}

/**
 * The Waystation as it is seen from afar; `complete` adds what is seen from near. A model that is missing leaves its place
 * empty. Throws without WebGL, and where the processor would have to draw. In steps, so that the page answers meanwhile.
 */
export async function buildScene(canvas: HTMLCanvasElement, models: Pack) {
	seed = 7;
	const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = PCFShadowMap;
	// What stands on the ground does not leave its place.
	renderer.shadowMap.autoUpdate = false;
	renderer.shadowMap.needsUpdate = true;
	const scene = new Scene();
	scene.fog = new Fog('#cfeaf0', 60, 260);
	const camera = new PerspectiveCamera(FIELD, 1, 0.5, 900);

	// Measured on pictures of the game: blue shade, warm light.
	const bright = Math.PI * 1.06;
	const shade = new AmbientLight(0xffffff, bright);
	shade.color.setRGB(0.47, 0.56, 0.66);
	const sun = new DirectionalLight(0xffffff, bright);
	sun.color.setRGB(0.55, 0.44, 0.31);
	sun.position.set(-26, 40, 24);
	sun.castShadow = true;
	Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -24, near: 1, far: 110 });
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
	scene.add(makeGround(), makeBushes());
	await breathe();
	scene.add(...makePlants());
	await breathe();

	const loader = new GLTFLoader();
	const packs = [models];
	const loaded = new Map<string, Promise<Group | null>>();
	const loadedClips = new Map<string, AnimationClip[]>();
	const load = (name: string): Promise<Group | null> => {
		if (!loaded.has(name)) loaded.set(name, read(name));
		return loaded.get(name)!;
	};
	async function read(name: string): Promise<Group | null> {
		await breathe();
		const file = packs.find((pack) => pack.names.includes(name))?.get(name);
		if (!file) return null;
		const { scene: group, animations } = await loader.parseAsync(file.buffer, '');
		loadedClips.set(name, animations);
		for (const mesh of meshesOf(group)) {
			mesh.material = painted(mesh.material as MeshStandardMaterial);
			mesh.castShadow = true;
			// Shadows are drawn once: on a body that moves its own would stay behind.
			mesh.receiveShadow = !(mesh instanceof SkinnedMesh);
		}
		return group;
	}
	const place = async ({ model, x, z, turn = 0, scale = 1, up = 0, y }: Placed, into: Object3D = scene): Promise<Group> => {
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
	const sets: Partial<Record<SetId, Group[]>> = {};
	/** What can stand between the camera and somebody. */
	const things: { thing: Object3D; wide: number }[] = [];
	const train = new Group();
	train.position.set(STOP.x, STOP.y, STOP.z);
	const clouds = new Group();
	const fire = new Group();
	fire.position.set(FIRE.x, height(FIRE.x, FIRE.z), FIRE.z);
	fire.scale.setScalar(FIRE.scale);
	scene.add(train, clouds, fire);
	things.push({ thing: fire, wide: sizeOf('bonfire') });
	const burning = await makeFire(models);
	if (burning) fire.add(burning.things);
	await Promise.all([
		place(at('bonfire', 0, 0, 0, { y: 0 }), fire),
		...PLACED.map(async (p) => things.push({ thing: await place(p), wide: sizeOf(p.model) })),
		...TRAIN.map(async (p) => {
			// It moves, and shadows are drawn once.
			for (const mesh of meshesOf(await place(p, train))) mesh.castShadow = false;
		}),
		Promise.all(SETS[FIRST_SET].map((p) => place(p))).then((all) => (sets[FIRST_SET] = all)),
		...(Object.keys(RESIDENTS) as Resident[]).map(async (name) => {
			residents[name] = await place(RESIDENTS[name]);
			things.push({ thing: residents[name], wide: 0.9 });
		}),
		...CLOUDS.map(async ([kind, x, y, z, size]) => {
			const cloud = (await load(`cloud-card-${kind}`))?.clone();
			if (!cloud) return;
			for (const mesh of meshesOf(cloud)) {
				mesh.material = new MeshBasicMaterial({ map: (mesh.material as MeshToonMaterial).map, transparent: true, depthWrite: false, side: DoubleSide, fog: false });
				mesh.castShadow = false;
			}
			cloud.scale.setScalar(size);
			cloud.position.set(x, y, z);
			clouds.add(cloud);
		}),
		...PHOTOS.map(async ([right, y, turn], i) => {
			const file = models.get(`photo-${i + 1}`);
			const card = new Group();
			const paper = new Mesh(new BoxGeometry(1.34, 1.02, 0.03), paint({ color: '#fffdf6' }));
			paper.castShadow = true;
			card.add(paper);
			if (file) {
				const picture = new Mesh(new PlaneGeometry(1.2, 0.8), new MeshBasicMaterial({ map: await pictureOf(file) }));
				picture.position.set(0, 0.05, 0.02);
				card.add(picture);
			}
			const { x, z } = atBoard('', right, 0.4);
			card.position.set(x, height(BOARD.x, BOARD.z) + y, z);
			card.rotation.set(0, (BOARD.turn * Math.PI) / 180, turn, 'YXZ');
			scene.add(card);
		})
	]);

	let drifted = 0;
	let isClosed = false;
	/** Whom somebody has come to. */
	let host: Resident | null = null;
	/** They move as in the game. Who has no movement of the game breathes at least. */
	type Moves = { mixer: AnimationMixer; rest: AnimationAction; greeting: AnimationAction | null; acts: AnimationAction[]; now: AnimationAction | null; next: number };
	/** `glance`: what is looked at for a while, unasked. */
	type Alive = { name: Resident; body: Object3D; home: number; i: number; head: Head | null; moves?: Moves; glance: { to: Vector3 | null; until: number } };
	const alive = (Object.keys(RESIDENTS) as Resident[]).flatMap((name, i): Alive[] => {
		const body = residents[name].children[0];
		if (!body || name === 'mirror') return [];
		const one: Alive = { name, body, home: residents[name].rotation.y, i, head: headOf(body), glance: { to: null, until: 2 + i * 1.3 } };
		const idle = loadedClips.get(RESIDENTS[name].model)?.find((c) => c.name === 'idle');
		if (!idle) return [one];
		const mixer = new AnimationMixer(body);
		const rest = mixer.clipAction(idle).play();
		// Not all in the same step.
		mixer.update(i * 1.7);
		const moves: Moves = { mixer, rest, greeting: null, acts: [], now: null, next: 0 };
		mixer.addEventListener('finished', ({ action }) => {
			rest.reset().play().crossFadeFrom(action, 0.35, false);
			moves.now = null;
			moves.next = drifted / 1000 + within(...PAUSE);
		});
		return [{ ...one, moves }];
	});
	const play = (moves: Moves, action: AnimationAction) => {
		if (moves.now) return;
		moves.now = action;
		action.reset().play().crossFadeFrom(moves.rest, 0.3, false);
	};
	/** Whoever stands near, or the fire. */
	const targets = () => [new Vector3(FIRE.x, 1.4, FIRE.z), ...alive.map(({ name }) => residents[name].position.clone().setY(1.5))];
	const toCamera = (name: Resident) => Math.atan2(camera.position.x - residents[name].position.x, camera.position.z - residents[name].position.z);
	/** `passed` in seconds. The host turns to the camera, the others look at each other now and then. */
	const gaze = (passed: number, now: number) => {
		for (const one of alive) {
			const isHost = one.name === host;
			const spotted = residents[one.name];
			const wish = isHost ? toCamera(one.name) : one.home;
			const left = Math.atan2(Math.sin(wish - spotted.rotation.y), Math.cos(wish - spotted.rotation.y));
			spotted.rotation.y += Math.sign(left) * Math.min(Math.abs(left), SPIN * passed);
			const { head, glance } = one;
			if (!head) continue;
			if (now > glance.until) {
				const near = targets().filter((t) => t.distanceTo(spotted.position) > 1 && t.distanceTo(spotted.position) < 9);
				glance.to = glance.to || near.length === 0 ? null : near[Math.floor(part() * near.length)]!;
				glance.until = now + within(1.6, glance.to ? 3.5 : 7);
			}
			const to = isHost ? camera.position : glance.to;
			const much = isHost ? 1 : to ? 0.8 : 0;
			head.weight += Math.sign(much - head.weight) * Math.min(Math.abs(much - head.weight), passed * 2.5);
			if (head.weight > 0) look(head, spotted, to ?? spot.set(0, 0, 9).applyMatrix4(spotted.matrixWorld).clone());
		}
	};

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
		size(width: number, height: number, ratio: number): void {
			renderer.setPixelRatio(ratio);
			renderer.setSize(width, height, false);
			const x = Math.max(1, Math.round(width * ratio));
			const y = Math.max(1, Math.round(height * ratio));
			drawn.setSize(x, y);
			burning?.size(y);
			// A line is as thick on every screen.
			const thick = Math.max(1, y / 900);
			(lines.uniforms.step!.value as Vector2).set(thick / x, thick / y);
		},
		/** `time` in milliseconds: who lives here, the fire, the train and the clouds. After the camera has its place. */
		drift(time: number): void {
			train.position.y = STOP.y + 0.16 * Math.sin(time / 1500);
			train.rotation.z = 0.006 * Math.sin(time / 2100 + 1);
			clouds.position.x = Math.sin(time / 60_000) * 14;
			burning?.burn(time / 1000, camera, fire.position);
			const passed = Math.min(0.2, Math.max(0, (time - drifted) / 1000));
			drifted = time;
			for (const { body, moves, i } of alive) {
				if (moves) {
					moves.next ||= time / 1000 + within(1, PAUSE[1]);
					if (moves.acts.length > 0 && time / 1000 > moves.next) play(moves, moves.acts[Math.floor(part() * moves.acts.length)]!);
					moves.mixer.update(passed);
				} else {
					const breath = Math.sin(time / 620 + i * 1.9);
					body.scale.set(1 - 0.006 * breath, 1 + 0.014 * breath, 1 - 0.006 * breath);
					body.rotation.set(0, 0.05 * Math.sin(time / 2300 + i * 2.3), 0.018 * Math.sin(time / 1500 + i));
				}
			}
			gaze(passed, time / 1000);
		},
		/** Somebody has come to this one, or gone away. `atOnce`: for a picture. */
		meet(name: Resident | null, atOnce = false): void {
			host = name;
			const moves = alive.find((a) => a.name === name)?.moves;
			if (moves?.greeting && !atOnce) play(moves, moves.greeting);
			if (atOnce) gaze(9, 0);
		},
		/** Degrees between the face of somebody and the way from it to the camera. null: no such face. */
		missedBy(name: Resident): number | null {
			const head = alive.find((a) => a.name === name)?.head;
			if (!head) return null;
			residents[name].updateWorldMatrix(true, true);
			const at = new Vector3().setFromMatrixPosition(head.bone.matrixWorld);
			const face = head.face.clone().applyQuaternion(head.bone.getWorldQuaternion(new Quaternion()));
			return (face.angleTo(new Vector3().subVectors(camera.position, at)) * 180) / Math.PI;
		},
		/** Takes away what stands between the camera at `eye` and the place that it looks at. Without `eye` all is there. */
		clear(eye: Point | null, to: Point): void {
			for (const { thing, wide } of things) {
				thing.visible = true;
				if (!eye) continue;
				const [ax, az] = [to[0] - eye[0], to[2] - eye[2]];
				const long = Math.hypot(ax, az);
				const [bx, bz] = [thing.position.x - eye[0], thing.position.z - eye[2]];
				const along = (ax * bx + az * bz) / long;
				const beside = Math.abs(ax * bz - az * bx) / long;
				// The nearer to the camera, the less of the picture is left beside it.
				thing.visible = along < -wide || along > long - 1.4 || beside > wide + 0.25 + 0.42 * Math.max(0, along);
			}
			renderer.shadowMap.needsUpdate = true;
		},
		/**
		 * Brings what is seen from near: each shape finer, in the place of the one for the first view, and all that the
		 * residents can do. In steps, and so that nobody sees it happen.
		 */
		async complete(pack: Pack): Promise<void> {
			const users = new Map<BufferGeometry, Mesh[]>();
			const groups = await Promise.all(loaded.values());
			for (const mesh of new Set([scene, ...groups].flatMap((root) => (root ? meshesOf(root) : [])))) users.set(mesh.geometry, [...(users.get(mesh.geometry) ?? []), mesh]);
			for (const name of pack.names) {
				const group = await loaded.get(name);
				if (!group) continue;
				await breathe();
				const { scene: fine, animations } = await loader.parseAsync(pack.get(name)!.buffer, '');
				if (isClosed) return;
				const after = meshesOf(fine);
				const before = meshesOf(group).map((mesh) => mesh.geometry as BufferGeometry);
				if (after.length === before.length)
					for (const [i, old] of before.entries()) {
						for (const mesh of users.get(old) ?? []) mesh.geometry = after[i]!.geometry;
						old.dispose();
					}
				for (const { name: who, moves } of alive) {
					if (!moves || RESIDENTS[who].model !== name) continue;
					for (const clip of animations) {
						if (clip.name === 'idle') continue;
						const action = moves.mixer.clipAction(clip).setLoop(LoopRepeat, Math.max(1, Math.round(SHORT / clip.duration)));
						action.clampWhenFinished = true;
						if (clip.name === GREETING) moves.greeting = action;
						else moves.acts.push(action);
					}
					if (moves.acts.length === 0 && moves.greeting) moves.acts.push(moves.greeting);
				}
			}
			renderer.shadowMap.needsUpdate = true;
		},
		/** Puts this set into the garden, with the models of its own pack. False without them, or when it is no longer wanted. */
		async furnish(id: SetId, pack: Pack | null, isWanted: () => boolean = () => true): Promise<boolean> {
			if (pack && !packs.includes(pack)) packs.push(pack);
			if (!sets[id]) {
				if (!pack) return false;
				const all = await Promise.all(SETS[id].map((p) => place(p)));
				for (const thing of all) thing.visible = false;
				sets[id] = all;
			}
			if (!isWanted() || isClosed) return false;
			for (const [one, all] of Object.entries(sets)) for (const thing of all) thing.visible = one === id;
			renderer.shadowMap.needsUpdate = true;
			return true;
		},
		/**
		 * All programs for the graphics card, begun at once and waited for together: one after another they take seconds.
		 * Before the first picture.
		 */
		async compiled(): Promise<void> {
			const shadows = new Scene();
			const kinds = new Set<string>();
			for (const mesh of meshesOf(scene)) {
				if (!mesh.castShadow) continue;
				const { map, alphaTest, side } = mesh.material as MeshToonMaterial;
				// As the shadows are drawn: from behind, and with holes where the picture has them.
				const holes = alphaTest > 0 ? map : null;
				const kind = [mesh instanceof SkinnedMesh, mesh instanceof InstancedMesh, holes?.channel, side].join();
				if (kinds.has(kind)) continue;
				kinds.add(kind);
				const one = mesh.clone(false);
				one.material = new MeshDepthMaterial({ map: holes, alphaTest: holes ? alphaTest : 0, side: side === DoubleSide ? DoubleSide : side === BackSide ? FrontSide : BackSide });
				shadows.add(one);
			}
			renderer.setRenderTarget(drawn);
			const [all, more] = [renderer.compileAsync(scene, camera), renderer.compileAsync(shadows, camera, scene)];
			renderer.setRenderTarget(null);
			await Promise.all([all, more, renderer.compileAsync(new Mesh(new PlaneGeometry(), lines), camera)]);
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
		/** Returns how many things were drawn. */
		draw(): number {
			renderer.setRenderTarget(drawn);
			renderer.render(scene, camera);
			const { calls } = renderer.info.render;
			renderer.setRenderTarget(null);
			sheet.render(renderer);
			return calls;
		},
		close(): void {
			isClosed = true;
			for (const { geometry, material } of meshesOf(scene)) {
				(geometry as BufferGeometry).dispose();
				for (const one of [material].flat()) one.dispose();
			}
			drawn.dispose();
			sheet.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		}
	};
}
export type WaystationScene = Awaited<ReturnType<typeof buildScene>>;

/** The game's own clouds, flat as there: kind, place of the lower edge, size. Only over the hills. */
const CLOUDS: [kind: number, x: number, y: number, z: number, size: number][] = [
	[1, -92, -4, -225, 24],
	[1, 82, -6, -235, 20],
	[3, 14, 22, -240, 11]
];
/** On the board: metres to the right of its middle, height, turn. */
const PHOTOS: [right: number, y: number, turn: number][] = [[-0.95, 3.05, 0.05], [0.45, 3.15, -0.04], [-0.4, 1.75, -0.03]];

async function pictureOf(file: Uint8Array<ArrayBuffer>, colours = true): Promise<Texture> {
	const map = new Texture(await createImageBitmap(new Blob([file], { type: 'image/webp' }), { imageOrientation: 'flipY', ...(!colours && { colorSpaceConversion: 'none' }) }));
	return Object.assign(map, { flipY: false, needsUpdate: true, ...(colours && { colorSpace: SRGBColorSpace }) });
}

/** The flames of the game over the wood, with sparks and their light. How large they are and where is chosen here. */
async function makeFire(models: Pack) {
	const [about, shape, noise] = ['flame', 'flame-shape', 'flame-noise'].map((name) => models.get(name));
	if (!about || !shape || !noise) return null;
	const how = JSON.parse(new TextDecoder().decode(about)) as Flame;
	const material = flameMaterial(how, await pictureOf(shape, false), await pictureOf(noise, false));
	const things = new Group();
	const flames = ([[0, 0, 0.7, 2.6], [-0.62, 0.2, 0.65, 1.8], [0.64, 0.1, 0.65, 1.9], [0.1, 0.6, 0.6, 1.4]] as const).map(([x, z, y, high]) => {
		const flame = new Mesh(new PlaneGeometry(high * 0.62, high).translate(0, high / 2, 0), material);
		flame.position.set(x, y, z);
		things.add(flame);
		return flame;
	});
	const count = 16;
	const glow = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, size: { value: 1 } }, vertexShader: SPARKS_RISE, fragmentShader: SPARKS_GLOW });
	const sparks = new Points(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(Array.from({ length: count * 3 }, part)), 3)), glow);
	sparks.frustumCulled = false;
	const light = new PointLight('#ff9a3c', 1, 8, 1);
	light.position.set(0, 2.2, 0);
	things.add(sparks, light);
	return {
		things,
		size: (high: number) => void (glow.uniforms.size!.value = high),
		burn(time: number, { position }: PerspectiveCamera, at: Vector3): void {
			for (const flame of flames) flame.rotation.y = Math.atan2(position.x - at.x, position.z - at.z);
			material.uniforms.moved!.value = (time * how.speed) % 1;
			glow.uniforms.time!.value = time;
			light.intensity = 9 + 1.2 * Math.sin(time * 9) + Math.sin(time * 23);
		}
	};
}

function makeGround(): Mesh {
	const [wide, deep] = [130, 90];
	const positions: number[] = [];
	for (let i = 0; i <= deep; i++) {
		// Fine where the places are, coarse on the hills.
		const z = 18 - 84 * (i / deep) ** 1.7;
		for (let j = 0; j <= wide; j++) {
			const x = ((2 * j) / wide - 1) * (24 + (18 - z) * 0.62);
			positions.push(x, height(x, z), z);
		}
	}
	const faces: number[] = [];
	for (let i = 0; i < deep; i++)
		for (let j = 0; j < wide; j++) {
			const a = i * (wide + 1) + j;
			const b = a + wide + 1;
			faces.push(a, a + 1, b, a + 1, b + 1, b);
		}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
	geometry.setIndex(faces);
	geometry.computeVertexNormals();
	const material = paint({ side: DoubleSide });
	material.onBeforeCompile = (shader) => {
		shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 at;').replace('#include <begin_vertex>', '#include <begin_vertex>\nat = position;');
		shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${GROUND_TOOLS}`).replace('#include <color_fragment>', `#include <color_fragment>\n${GROUND_COLOUR}`);
	};
	const ground = new Mesh(geometry, material);
	ground.receiveShadow = true;
	return ground;
}

/** Round bushes on the hills, so that the grove goes on behind the trees. */
function makeBushes(): InstancedMesh {
	const spots = Array.from({ length: 170 }, () => {
		const a = within(-0.25, Math.PI + 0.25);
		const r = within(19, 50) ** 1;
		return [Math.cos(a) * r * 1.15, -Math.sin(a) * r - 4] as const;
	});
	const bushes = new InstancedMesh(new IcosahedronGeometry(1, 2), paint(), spots.length);
	const colours = ['#8fb35c', '#7fa653', '#a5bf66', '#b08bd0', '#7fa653', '#93b862'].map((c) => new Color(c));
	for (const [i, [x, z]] of spots.entries()) {
		const size = within(1, 2.1) * (1 + Math.hypot(x, z) / 60);
		bushes.setMatrixAt(i, new Matrix4().compose(new Vector3(x, height(x, z) + size * 0.1, z), new Quaternion(), new Vector3(size * 1.25, size * 0.85, size)));
		bushes.setColorAt(i, colours[i % colours.length]!);
	}
	return bushes;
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
			const [x, z] = [Math.cos(a) * r * 24, Math.sin(a) * r * 19 - 4];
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
	const grass = strew(tuft, paint({ side: DoubleSide }), spots(6000, 1100, 1, (x, z) => toWay(x, z) > 0.25 && noise(x * 0.6, z * 0.6) > 0.5), ['#7fb145', '#9cc655', '#7fb145', '#c3d768'], (x, z) =>
		new Matrix4().compose(new Vector3(x, height(x, z) - 0.02, z), turned.setFromEuler(new Euler(0, within(0, 6), 0)), new Vector3(1, within(0.6, 1.25), 1).multiplyScalar(within(0.75, 1.15)))
	);
	grass.receiveShadow = true;
	const flowers = strew(new IcosahedronGeometry(0.075, 1), paint(), spots(1500, 420, 0.95, (x, z) => toWay(x, z) > 0.4 && noise(x * 0.33 + 30, z * 0.33) > 0.54), ['#ffffff', '#ffd94f', '#ff9ec2', '#ffffff', '#c7a7ff'], (x, z) =>
		new Matrix4().compose(new Vector3(x, height(x, z) + within(0.2, 0.34), z), new Quaternion(), new Vector3(1, 0.7, 1).multiplyScalar(within(0.8, 1.4)))
	);
	return [grass, flowers];
}
