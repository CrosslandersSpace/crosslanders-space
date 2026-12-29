import {
	AlwaysDepth, AmbientLight, type AnimationAction, type AnimationClip, AnimationMixer, BackSide, BatchedMesh, Bone, Box3, BoxGeometry, BufferAttribute, BufferGeometry, Color, DataTexture, DepthTexture, DirectionalLight, DoubleSide, Euler,
	Float32BufferAttribute, Fog, FrontSide, Group, IcosahedronGeometry, InstancedMesh, LinearFilter, LoopRepeat, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshDepthMaterial, type MeshStandardMaterial,
	MeshToonMaterial, type MeshToonMaterialParameters, type Object3D, OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry, NearestFilter, RGBFormat, UnsignedInt101111Type, UnsignedIntType, PointLight, Points, Quaternion, Scene, ShaderMaterial, Skeleton, SkinnedMesh, SphereGeometry, SRGBColorSpace,
	Texture, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Flame } from '../lib/contracts/assets.ts';
import { drawnByProcessor } from '../lib/graphics-card.ts';
import type { Pack } from '../lib/waystation/pack.ts';
import { heightIn, HOST, inGarden, LAID, pathsIn, type Placed, type PlanId, PLANS, type Resident, standing } from '../lib/waystation/garden.ts';
import type { HostedId, PlaceId } from '../lib/waystation/places.ts';
import { FIELD, type Point, SHAPE, standFor, type ViewName, viewOf } from '../lib/waystation/views.ts';
import { flameMaterial } from '../viewer/flames.ts';
import { AGAIN, ARCHED, COPY, GROUND_COLOUR, GROUND_TOOLS, LINES, SKY, SPARKS_GLOW, SPARKS_RISE } from './shaders.ts';
import { FIRELIGHT, giveTone, SUNSHINE, type Tone } from './tone.ts';
import { type Bundle, bodyOf, bundled, joined, type Kind, likeBatch, Palette, Standing } from './merge.ts';
import { texturesFromHere } from './textures.ts';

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

/** The train of the game has two cars. The first leads, its front is at -X; the second hangs this far behind it. It floats above the ground. */
const TRAIN: Placed[] = [{ model: 'trolley', x: 0, z: 0 }, { model: 'trolley-2', x: 9.737, z: 0 }];
const NAMES: Resident[] = ['eudora', 'nibbit', 'housebear', 'djbear', 'painterbear', 'candlewic', 'marj', 'clothingbear'];
const homeOf = (plan: PlanId, name: Resident): Placed => {
	const id = (Object.keys(HOST) as HostedId[]).find((place) => HOST[place] === name)!;
	return { model: name, ...inGarden(plan, id, LAID[id].host) };
};
/** The movement of somebody who is spoken to. The other ones begin with `act-`. */
export const GREETING = 'extra';
/** How many metres before the camera each model is, in its own axes: in the first view, and in the nearest of all views. For the maker of the packs. */
export function modelsOfViews(): Map<string, { home: number; nearest: number }> {
	const near = new Map<string, { home: number; nearest: number }>();
	for (const plan of ['wide', 'high'] as const) {
		const stands = (['home', ...Object.keys(LAID)] as ViewName[]).map((name) => standFor(viewOf(plan, name), SHAPE[plan]));
		const see = ({ model, scale = 1, x, z }: Placed) => {
			const far = ([a, b, c]: Point) => Math.max(1, Math.hypot(x - a, b, z - c) - sizeOf(model) * scale) / scale;
			const old = near.get(model) ?? { home: Infinity, nearest: Infinity };
			near.set(model, { home: Math.min(old.home, far(stands[0]!)), nearest: Math.min(old.nearest, ...stands.map(far)) });
		};
		const { train, fire } = PLANS[plan];
		for (const placed of [{ model: 'bonfire', x: 0, z: 0, scale: fire.scale }, ...standing(plan), ...NAMES.map((name) => homeOf(plan, name)), ...TRAIN.map((car) => ({ ...car, ...train })), ...CLOUDS.map(([kind]) => ({ model: `cloud-card-${kind}`, x: 0, z: -40 }))]) see(placed);
	}
	return near;
}
/** Metres from the middle of a thing to its edge, roughly. */
const sizeOf = (model: string) => ({ 'beacon-guild': 7, bonfire: 2.2, 'fire-bench': 1.6, trolley: 5, 'trolley-2': 5, 'station-cover-iron': 2.5, 3100: 2.8, 2984: 2, 1332: 2.8, 1341: 2.8, 1462: 2, 556: 1.8, 'tree-nut-big': 1.2, 'tree-fruit-big': 1.2 })[model] ?? 0.8;

/** So much stronger than their own the colours of a model are drawn. */
const STRONG = 1.45;
/** A material of a model, as it is drawn here. */
const painted = (own: MeshStandardMaterial) =>
	paint({
		map: own.map,
		color: own.color.clone().multiplyScalar(STRONG),
		vertexColors: own.vertexColors,
		alphaTest: own.alphaTest || (own.transparent && own.map ? 0.5 : 0),
		side: own.side,
		emissive: own.emissive,
		emissiveMap: own.emissiveMap,
		emissiveIntensity: own.emissiveIntensity
	});

const paintedAll = ({ map, hasHoles, side, isColoured, tone }: Kind) => {
	const material = paint({ map, alphaTest: hasHoles ? 0.5 : 0, side, vertexColors: isColoured });
	if (tone) return giveTone(material, tone);
	material.color.setScalar(STRONG);
	return material;
};
/** What grows, also the hedges and bushes among the items, keeps the tone that it was compared in with pictures of the game, together with the ground around it. */
const toneOf = (model: string): Tone | null => (/^((tree|shrub)-|(3039|3047|3048|3061|3062)$)/.test(model) ? null : 'thing');

/** One triangle of each kind of thing that is drawn here, in the same form as the real ones. */
function tinyThings(): Mesh[] {
	const map = Object.assign(new DataTexture(new Uint8Array(4), 1, 1), { colorSpace: SRGBColorSpace, needsUpdate: true });
	const kind = (hasHoles: boolean, tone: Tone | null, isBody = false): Kind => ({ key: '', map, hasHoles, side: hasHoles && !isBody ? DoubleSide : FrontSide, isColoured: hasHoles && !isBody, tone });
	const things = [
		...[false, true].flatMap((hasHoles) => [
			tiny(kind(hasHoles, 'thing'), true),
			tiny(kind(hasHoles, null), true),
			tiny(kind(hasHoles, 'thing'), false),
			tiny(kind(hasHoles, 'resident', true), false)
		]),
		new Mesh(new PlaneGeometry(0.01, 0.01), paint()),
		new Mesh(new PlaneGeometry(0.01, 0.01), new MeshBasicMaterial({ map })),
		new Mesh(new PlaneGeometry(0.01, 0.01), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: DoubleSide, fog: false }))
	];
	for (const thing of things) Object.assign(thing, { frustumCulled: false, castShadow: !(thing.material instanceof MeshBasicMaterial), receiveShadow: true, userData: { isOwn: true } });
	return things;
	function tiny(what: Kind, isBatch: boolean): Mesh {
		const isBody = what.tone === 'resident';
		const shape = new BufferGeometry().setIndex([0, 1, 2]);
		shape.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
		shape.setAttribute('normal', new BufferAttribute(new Int8Array(12), 4, true));
		shape.setAttribute('uv', new BufferAttribute(new Float32Array(6), 2));
		if (what.isColoured) shape.setAttribute('color', new BufferAttribute(new Float32Array(9), 3));
		if (isBody) {
			shape.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(12), 4));
			shape.setAttribute('skinWeight', new BufferAttribute(new Float32Array(12), 4));
			const body = new SkinnedMesh(shape, paintedAll(what));
			body.bind(new Skeleton([new Bone()]), new Matrix4());
			return body;
		}
		if (!isBatch) return new Mesh(shape, paintedAll(what));
		const batch = new BatchedMesh(1, 3, 3, paintedAll(what));
		batch.addInstance(batch.addGeometry(shape));
		batch.setColorAt(0, new Color());
		return batch;
	}
}

const breathe = () => new Promise<void>((done) => setTimeout(done));
const meshesOf = (root: Object3D) => {
	const meshes: Mesh[] = [];
	root.traverse((o) => o instanceof Mesh && meshes.push(o));
	return meshes;
};

/** The layer of what moves. All else is drawn once, as long as the camera stands still. */
const MOVING = 1;
/** Seconds between two things that somebody does unasked. What is shorter than `SHORT` is done more than once. */
const PAUSE: [least: number, most: number] = [3, 9];
const SHORT = 1.4;
/** So far a head turns away from the body, in radians, and a body turns in a second. */
const NECK = 0.95;
const SPIN = 3.2;
const UNDER_HAT: Resident = 'clothingbear';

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

const DRAWING = { antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true } as const;

/** Throws without WebGL, and where the processor would have to draw. three writes errors to the console then; the picture that stands there instead is none. */
export function askToDraw(canvas: HTMLCanvasElement | OffscreenCanvas) {
	// A canvas keeps to its first answer, so this has what three asks for.
	const gl = canvas.getContext('webgl2', { alpha: true, depth: true, stencil: false, premultipliedAlpha: true, ...DRAWING }) as WebGL2RenderingContext | null;
	if (!gl || drawnByProcessor(gl)) throw new Error('no WebGL');
}

/**
 * The Waystation as it is seen from afar; `complete` adds what is seen from near. A model that is missing leaves its place
 * empty. What needs no model is made while they are still coming. Throws without WebGL, and where the processor would have to draw. In steps, so that the page answers meanwhile.
 */
export async function buildScene(canvas: HTMLCanvasElement | OffscreenCanvas, coming: Pack | Promise<Pack>, plan: PlanId) {
	seed = 7;
	const { fire: hearth, train: stop } = PLANS[plan];
	const ground = groundOf(plan);
	const { height } = ground;
	askToDraw(canvas);
	const renderer = new WebGLRenderer({ canvas, ...DRAWING });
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
	sun.color.copy(SUNSHINE).multiplyScalar(Math.PI / bright);
	sun.position.set(-26, 40, 24);
	sun.castShadow = true;
	Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -24, near: 1, far: 110 });
	const most = Math.min(2560, renderer.capabilities.maxTextureSize);
	sun.shadow.mapSize.set(most, most);
	Object.assign(sun.shadow, { bias: -0.0004, normalBias: 0.05, radius: 1.2 });
	scene.add(shade, sun, sun.target);
	for (const light of [shade, sun]) light.layers.enable(MOVING);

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
	/** All is drawn into this first: the lines are found in the distances. */
	const colours = { type: UnsignedInt101111Type, format: RGBFormat } as const;
	const drawn = new WebGLRenderTarget(4, 4, { ...colours, samples: 4, depthTexture: new DepthTexture(4, 4, UnsignedIntType) });
	/** What stands still, as it was drawn last, with its distances. */
	const kept = new WebGLRenderTarget(4, 4, { ...colours, minFilter: NearestFilter, magFilter: NearestFilter, depthTexture: new DepthTexture(4, 4, UnsignedIntType) });
	const flat = new OrthographicCamera();
	const whole = new PlaneGeometry(2, 2);
	// As `few`: with another kind of shape there would be a second program of each, made while the first picture waits.
	whole.deleteAttribute('normal');
	/** Fills the picture. */
	const pass = (material: ShaderMaterial) => Object.assign(new Mesh(whole, material), { frustumCulled: false });
	const again = (from: WebGLRenderTarget) => pass(new ShaderMaterial({ depthFunc: AlwaysDepth, uniforms: { picture: { value: from.texture }, depth: { value: from.depthTexture } }, vertexShader: COPY, fragmentShader: AGAIN }));
	const [keep, bring] = [again(drawn), again(kept)];
	const lines = new ShaderMaterial({
		depthTest: false,
		depthWrite: false,
		uniforms: { picture: { value: drawn.texture }, depth: { value: drawn.depthTexture }, step: { value: new Vector2() }, part: { value: new Vector2() }, range: { value: new Vector2(camera.near, camera.far) } },
		vertexShader: COPY,
		fragmentShader: LINES
	});
	const sheet = pass(lines);
	/** The same for a few parts of the picture. */
	const few = new BufferGeometry();
	const inFew = ({ material }: { material: ShaderMaterial }) => Object.assign(new Mesh(few, material), { frustumCulled: false });
	const [bringFew, sheetFew] = [inFew(bring), inFew(sheet)];
	let isClosed = false;
	/** Some browsers cannot make programs beside the drawing. three would complain there and then wait for nothing. */
	const beside = renderer.extensions.has('KHR_parallel_shader_compile');
	/** All programs for the graphics card, begun at once and waited for together: one after another they take seconds. */
	const prepare = async (what: Scene): Promise<void> => {
		const shadows = new Scene();
		const kinds = new Set<string>();
		for (const mesh of meshesOf(what)) {
			if (!mesh.castShadow) continue;
			const { map, alphaTest, side } = mesh.material as MeshToonMaterial;
			const isBatch = mesh instanceof BatchedMesh;
			// As three draws the shadows: from behind, with the picture also where it has no holes.
			const kind = [mesh instanceof SkinnedMesh, isBatch, map?.channel, alphaTest > 0, side].join();
			if (kinds.has(kind)) continue;
			kinds.add(kind);
			const material = new MeshDepthMaterial({ map, alphaTest, side: side === DoubleSide ? DoubleSide : side === BackSide ? FrontSide : BackSide });
			shadows.add(isBatch ? likeBatch(mesh, material) : Object.assign(mesh.clone(false), { material }));
		}
		renderer.setRenderTarget(drawn);
		const ready = async (...what: Parameters<typeof renderer.compile>) => void (beside ? await renderer.compileAsync(...what) : renderer.compile(...what));
		const all = [ready(what, camera), ready(keep, flat), ready(bring, flat)];
		// Shadows know no fog.
		const { fog } = what;
		what.fog = null;
		all.push(ready(shadows, camera, what));
		what.fog = fog;
		renderer.setRenderTarget(null);
		await Promise.all([...all, ready(sheet, flat)]);
	};
	const trial = new Scene();
	let isOpening = false;
	/**
	 * The graphics card needs a second until it can draw each kind of thing for the first time. So it draws one tiny
	 * thing of each kind while the models are still coming. A kind that is missing here only makes the first picture later.
	 */
	const rehearse = async (): Promise<void> => {
		await prepare(trial);
		if (isClosed || isOpening) return;
		// Asking about one program after the drawing has begun would wait for the end of it.
		for (const program of renderer.info.programs ?? []) {
			program.getUniforms();
			program.getAttributes();
		}
		renderer.setRenderTarget(drawn);
		renderer.render(trial, camera);
		renderer.setRenderTarget(kept);
		renderer.render(keep, flat);
		renderer.setRenderTarget(drawn);
		renderer.render(bring, flat);
		renderer.setRenderTarget(null);
		renderer.render(sheet, flat);
		renderer.shadowMap.needsUpdate = true;
	};
	/** Before `prepare` for all that is really there, what was tried is kept: its programs go with the last thing that uses them. */
	const endTrial = () => {
		for (const mesh of meshesOf(trial)) {
			if (mesh instanceof BatchedMesh) mesh.dispose();
			if (!mesh.userData.isOwn) continue;
			mesh.geometry.dispose();
			(mesh.material as Material).dispose();
		}
		trial.traverse((o) => o instanceof DirectionalLight && o.dispose());
		trial.clear();
	};
	if (beside) {
		trial.fog = scene.fog;
		const low = sun.clone();
		low.shadow.mapSize.set(16, 16);
		trial.add(shade.clone(), low, low.target, new PointLight(FIRELIGHT, 9, 8, 1), ...tinyThings());
		void prepare(trial).catch(() => {});
	}
	scene.add(makeGround(plan, ground));
	await breathe();
	scene.add(...makePlants(plan, ground));
	await breathe();

	const pictures = new Map<string, Promise<Texture>>();
	const loader = new GLTFLoader().register(texturesFromHere(pictures));
	if (beside) {
		for (const mesh of meshesOf(scene)) trial.add(Object.assign(mesh.clone(false), { frustumCulled: false }));
		void rehearse().catch(() => {});
	}
	const models = await coming;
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
		for (const mesh of meshesOf(group)) mesh.material = painted(mesh.material as MeshStandardMaterial);
		return group;
	}
	const palette = new Palette();
	const still = new Standing();
	/** What a finer shape of a model has to go into: by name the parts, and how to exchange one. */
	const finer = new Map<string, { bundle: Bundle; exchange(shape: BufferGeometry): void }[]>();
	/** Puts a model wherever it stands, among all that does not move. */
	const stand = async (model: string, where: Matrix4[], tint: Color | null = null): Promise<number[]> => {
		const group = await load(model);
		if (!group) return [];
		let bundles = finer.get(model)?.map(({ bundle }) => bundle);
		if (!bundles) {
			bundles = bundled(group, meshesOf(group), palette, STRONG, toneOf(model));
			finer.set(model, bundles.map((bundle) => ({ bundle, exchange: (shape) => still.refine(bundle, shape) })));
		}
		return still.add(bundles, where, tint);
	};
	const exchangeOf = (mesh: Mesh) => (shape: BufferGeometry) => {
		mesh.geometry.dispose();
		mesh.geometry = shape;
	};
	const residents = {} as Record<Resident, Group>;
	/** What can stand between the camera and somebody. */
	const things: { x: number; z: number; wide: number; show(isSeen: boolean): void }[] = [];
	const train = new Group();
	train.position.set(stop.x, stop.up, stop.z);
	train.rotation.y = (stop.turn * Math.PI) / 180;
	train.scale.setScalar(stop.scale);
	const clouds = new Group();
	const fire = new Group();
	fire.position.set(0, height(0, 0), 0);
	fire.scale.setScalar(hearth.scale);
	scene.add(train, clouds, fire);
	const burning = await makeFire(models);
	// The light is not part of what can be hidden: with another number of lights every program is made anew.
	if (burning) {
		fire.add(burning.things);
		burning.light.position.add(fire.position);
		scene.add(burning.light);
	}
	await Promise.all([
		stand('bonfire', [new Matrix4().compose(fire.position, new Quaternion(), fire.scale)]).then(([wood]) => {
			const show = (isSeen: boolean) => {
				fire.visible = isSeen;
				if (wood !== undefined) still.show(wood, isSeen);
			};
			things.push({ x: 0, z: 0, wide: sizeOf('bonfire') * hearth.scale, show });
		}),
		...[...Map.groupBy(standing(plan), (p) => `${p.model} ${p.tint ?? ''}`)].map(async ([, all]) => {
			const { model, tint } = all[0]!;
			const where = all.map(({ x, z, turn = 0, scale = 1, up = 0 }) => new Matrix4().compose(new Vector3(x, height(x, z) + up, z), new Quaternion().setFromEuler(new Euler(0, (turn * Math.PI) / 180, 0)), new Vector3(scale, scale, scale)));
			for (const [i, thing] of (await stand(model, where, tint ? new Color(tint) : null)).entries()) {
				const { x, z, scale = 1 } = all[i]!;
				things.push({ x, z, wide: sizeOf(model) * scale, show: (isSeen) => still.show(thing, isSeen) });
			}
		}),
		...TRAIN.map(async ({ model, x, z }) => {
			const car = (await load(model))?.clone();
			if (!car) return;
			car.position.set(x, 0, z);
			const root = new Group().add(car);
			const parts = bundled(root, meshesOf(car), palette, STRONG, 'thing').map((bundle) => {
				const mesh = new Mesh(joined(bundle), paintedAll(bundle.kind));
				// It moves, and shadows are drawn once: its own would stay behind.
				mesh.receiveShadow = true;
				train.add(mesh);
				return { bundle, exchange: exchangeOf(mesh) };
			});
			finer.set(model, parts);
		}),
		...NAMES.map(async (name) => {
			const { x, z, turn = 0, scale = 1, up = 0 } = homeOf(plan, name);
			const spot = (residents[name] = new Group());
			spot.position.set(x, height(x, z) + up, z);
			spot.rotation.y = (turn * Math.PI) / 180;
			spot.scale.setScalar(scale);
			scene.add(spot);
			things.push({ x, z, wide: 0.9, show: (isSeen) => void (spot.visible = isSeen) });
			const group = await load(name);
			if (!group) return;
			spot.add(group);
			const old = meshesOf(group).filter((mesh) => mesh instanceof SkinnedMesh);
			const { bodies } = bodyOf(old, palette, STRONG, renderer, paintedAll);
			for (const mesh of old) mesh.removeFromParent();
			for (const { mesh } of bodies) {
				mesh.castShadow = true;
				group.add(mesh);
			}
			finer.set(name, bodies.map(({ mesh, bundle }) => ({ bundle, exchange: exchangeOf(mesh) })));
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
			cloud.rotation.x = -0.6;
			clouds.add(cloud);
		}),
		...LAID.photos.photos!.map(async ([right, up, ahead], i) => {
			const file = models.get(`photo-${i + 1}`);
			const card = new Group();
			const paper = new Mesh(new BoxGeometry(1.1, 0.84, 0.03), paint({ color: '#fffdf6' }));
			paper.castShadow = true;
			card.add(paper);
			if (file) {
				const picture = new Mesh(new PlaneGeometry(1, 0.67), new MeshBasicMaterial({ map: await pictureOf(file) }));
				picture.position.set(0, 0.03, 0.02);
				card.add(picture);
			}
			const to = inGarden(plan, 'photos', { x: right, z: ahead, up });
			card.position.set(to.x, height(to.x, to.z) + to.up, to.z);
			card.rotation.set(-0.12, (to.turn * Math.PI) / 180, 0, 'YXZ');
			card.scale.setScalar(to.scale);
			scene.add(card);
		})
	]);
	await breathe();
	for (const batch of still.build(paintedAll)) scene.add(batch);

	let drifted = 0;
	/** Whom somebody has come to. */
	let host: Resident | null = null;
	/** They move as in the game. Who has no movement of the game breathes at least. */
	type Moves = { mixer: AnimationMixer; rest: AnimationAction; greeting: AnimationAction | null; acts: AnimationAction[]; now: AnimationAction | null; next: number };
	/** `glance`: what is looked at for a while, unasked. */
	type Alive = { name: Resident; body: Object3D; home: number; i: number; head: Head | null; moves?: Moves; glance: { to: Vector3 | null; until: number } };
	const alive = NAMES.flatMap((name, i): Alive[] => {
		const body = residents[name].children[0];
		if (!body) return [];
		const one: Alive = { name, body, home: residents[name].rotation.y, i, head: headOf(body), glance: { to: null, until: 2 + i * 1.3 } };
		const idle = loadedClips.get(name)?.find((c) => c.name === 'idle');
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
	const targets = () => [new Vector3(0, 1.4, 0), ...alive.map(({ name }) => residents[name].position.clone().setY(1.5))];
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
				// A head under a wide hat only turns, and stays as high as towards the visitor: from above nothing else is seen of the face.
				if (glance.to && !host && one.name === UNDER_HAT) {
					const { x, y, z } = spotted.position;
					const flat = (to: Vector3) => Math.hypot(to.x - x, to.z - z);
					glance.to = glance.to.clone().setY(y + ((camera.position.y - y) * flat(glance.to)) / flat(camera.position));
				}
			}
			// From above a hat would hide a face: whoever has nothing else to look at looks up at the visitor.
			const to = isHost || (!host && !glance.to) ? camera.position : glance.to;
			const much = isHost ? 1 : to ? 0.85 : 0;
			head.weight += Math.sign(much - head.weight) * Math.min(Math.abs(much - head.weight), passed * 2.5);
			if (head.weight > 0) look(head, spotted, to ?? spot.set(0, 0, 9).applyMatrix4(spotted.matrixWorld).clone());
		}
	};

	for (const root of [train, ...Object.values(residents), ...(burning ? [burning.things] : [])]) root.traverse((o) => o.layers.set(MOVING));
	burning?.light.layers.enableAll();

	/** From where `kept` was drawn, and whether something has changed there since. */
	const keptFrom = { stand: new Matrix4(), lens: new Matrix4(), isStale: true };
	let isShadeStale = true;
	const stale = (shadows: boolean) => {
		keptFrom.isStale = true;
		isShadeStale ||= shadows;
	};
	/** The lines look a little beyond a part: that much more has to be there. */
	const setFew = (all: Part[], beyond: number) => {
		const { width, height: tall } = renderer.domElement;
		const corners = all.flatMap(({ x, y, wide, high }) => {
			const [left, right] = [Math.max(0, x - beyond) / width, Math.min(width, x + wide + beyond) / width];
			const [low, top] = [Math.max(0, y - beyond) / tall, Math.min(tall, y + high + beyond) / tall];
			return [[left, low], [right, low], [left, top], [left, top], [right, low], [right, top]] as const;
		});
		few.dispose();
		few.setAttribute('position', new Float32BufferAttribute(corners.flatMap(([x, y]) => [2 * x - 1, 2 * y - 1, 0]), 3));
		few.setAttribute('uv', new Float32BufferAttribute(corners.flat(), 2));
	};

	/** Where something may move: around what, with how much room for it, in metres. */
	const alone: { root: Object3D; room: Point }[] = [
		{ root: train, room: [0.4, 0.4, 0.4] },
		...Object.values(residents).map((root) => ({ root, room: [0.7, 0.7, 0.7] as const })),
		...(burning ? [{ root: burning.things, room: [0.8, 3, 0.8] as const }] : [])
	];
	/** The parts of the picture with these, in points of the screen from the lower left. null: all of it. */
	type Part = { x: number; y: number; wide: number; high: number };
	let parts: Part[] | null = null;
	const box = new Box3();
	const corner = new Vector4();
	const partsNow = (): Part[] | null => {
		const { width, height: tall } = renderer.domElement;
		const found: Part[] = [];
		for (const { root, room } of alone) {
			box.setFromObject(root);
			if (box.isEmpty()) continue;
			box.expandByVector(spot.set(...room));
			let [left, low, right, top] = [Infinity, Infinity, -Infinity, -Infinity];
			let behind = 0;
			for (let i = 0; i < 8; i++) {
				corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
				if (corner.w < camera.near) {
					behind++;
					continue;
				}
				const [x, y] = [corner.x / corner.w, corner.y / corner.w];
				[left, right, low, top] = [Math.min(left, x), Math.max(right, x), Math.min(low, y), Math.max(top, y)];
			}
			if (behind === 8) continue;
			// Beside the camera: no part of the picture can be told.
			if (behind > 0) return null;
			if (left > 1 || right < -1 || low > 1 || top < -1) continue;
			const [x, y] = [Math.max(0, Math.floor(((left + 1) / 2) * width) - 2), Math.max(0, Math.floor(((low + 1) / 2) * tall) - 2)];
			const [wide, high] = [Math.min(width, Math.ceil(((right + 1) / 2) * width) + 2) - x, Math.min(tall, Math.ceil(((top + 1) / 2) * tall) + 2) - y];
			if (wide > 0 && high > 0) found.push({ x, y, wide, high });
		}
		return found.reduce((sum, { wide, high }) => sum + wide * high, 0) < 0.7 * width * tall ? found : null;
	};

	return {
		camera,
		/** In points of the page. `ratio`: so many are drawn for each of them, along each side. `screen`: so many the screen has. */
		size(width: number, height: number, ratio: number, screen: number): void {
			const shown = Math.max(1, Math.min(ratio, screen));
			// A canvas that gets another size is empty at first.
			const [across, down] = [Math.floor(width * shown), Math.floor(height * shown)];
			if (renderer.domElement.width !== across || renderer.domElement.height !== down) {
				renderer.setPixelRatio(1);
				renderer.setSize(across, down, false);
			}
			const isFiner = ratio > shown * 1.2;
			const x = Math.max(1, Math.round(width * ratio));
			const y = Math.max(1, Math.round(height * ratio));
			// Several points for each one of the screen are smooth already, also in their lines. Small points hide a part of the steps.
			drawn.samples = isFiner ? 0 : ratio < 1.5 ? 4 : 2;
			drawn.setSize(x, y);
			kept.setSize(x, y);
			stale(false);
			burning?.size(y);
			// A line is as thick on every screen.
			const thick = Math.max(1, y / 900);
			(lines.uniforms.step!.value as Vector2).set(thick / x, thick / y);
			(lines.uniforms.part!.value as Vector2).set(isFiner ? 0.25 / across : 0, isFiner ? 0.25 / down : 0);
		},
		/** `time` in milliseconds: who lives here, the fire and the train. After the camera has its place. */
		drift(time: number): void {
			train.position.y = stop.up + 0.16 * Math.sin(time / 1500);
			train.rotation.z = 0.006 * Math.sin(time / 2100 + 1);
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
			for (const { x, z, wide, show } of things) {
				if (!eye) {
					show(true);
					continue;
				}
				const [ax, az] = [to[0] - eye[0], to[2] - eye[2]];
				const long = Math.hypot(ax, az);
				const [bx, bz] = [x - eye[0], z - eye[2]];
				const along = (ax * bx + az * bz) / long;
				const beside = Math.abs(ax * bz - az * bx) / long;
				// The nearer to the camera, the less of the picture is left beside it.
				show(along < -wide || along > long - 1.4 || beside > wide + 0.25 + 0.42 * Math.max(0, along));
			}
			stale(true);
		},
		/**
		 * Brings what is seen from near: each shape finer, in the place of the one for the first view, and all that the
		 * residents can do. In steps, and so that nobody sees it happen.
		 */
		async complete(pack: Pack): Promise<void> {
			for (const name of pack.names) {
				if (!finer.has(name)) continue;
				await breathe();
				const { scene: fine, animations } = await loader.parseAsync(pack.get(name)!.buffer, '');
				const shapes = meshesOf(fine).map((mesh) => mesh.geometry as BufferGeometry);
				for (const { bundle, exchange } of finer.get(name)!) {
					await breathe();
					if (isClosed) return;
					if (bundle.which.every((i) => shapes[i])) exchange(joined(bundle, shapes));
				}
				for (const { name: who, moves } of alive) {
					if (!moves || who !== name) continue;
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
			stale(true);
		},
		/** Before the first picture. */
		async compiled(): Promise<void> {
			isOpening = true;
			await prepare(scene);
			endTrial();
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
			const isMoving = !keptFrom.stand.equals(camera.matrixWorld) || !keptFrom.lens.equals(camera.projectionMatrix);
			let calls = 0;
			const render = (...layers: number[]) => {
				camera.layers.disableAll();
				for (const layer of layers) camera.layers.enable(layer);
				renderer.render(scene, camera);
				calls += renderer.info.render.calls;
			};
			renderer.setRenderTarget(drawn);
			// Shadows are only drawn of what the camera may see.
			if (isMoving || isShadeStale) {
				renderer.shadowMap.needsUpdate ||= isShadeStale;
				isShadeStale = false;
				render(0, MOVING);
				keptFrom.isStale = true;
				keptFrom.stand.copy(camera.matrixWorld);
				keptFrom.lens.copy(camera.projectionMatrix);
			} else {
				let here: Part[] | null = null;
				if (keptFrom.isStale) {
					render(0);
					renderer.setRenderTarget(kept);
					renderer.render(keep, flat);
					renderer.setRenderTarget(drawn);
					keptFrom.isStale = false;
					// With several samples the whole picture is put together each time anyway.
					parts = drawn.samples > 0 ? null : partsNow();
					if (parts) setFew(parts, 4);
				} else {
					here = parts;
					renderer.autoClear = false;
					renderer.render(here ? bringFew : bring, flat);
				}
				// The rest is drawn over it, as near and far as it is.
				renderer.autoClear = false;
				render(MOVING);
				if (here) {
					renderer.setRenderTarget(null);
					renderer.render(sheetFew, flat);
				}
				renderer.autoClear = true;
				if (here) return calls;
			}
			renderer.setRenderTarget(null);
			renderer.render(sheet, flat);
			return calls;
		},
		close(): void {
			isClosed = true;
			for (const mesh of meshesOf(scene)) {
				const { geometry, material } = mesh;
				if (mesh instanceof BatchedMesh) mesh.dispose();
				(geometry as BufferGeometry).dispose();
				for (const one of [material].flat()) one.dispose();
			}
			for (const one of [palette.map, few, drawn, kept, whole, keep.material, bring.material, lines]) one.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		}
	};
}
export type WaystationScene = Awaited<ReturnType<typeof buildScene>>;

/** The game's own clouds, flat as there: kind, place of the lower edge, size. They lie behind the edge of the garden, below it. */
const CLOUDS: [kind: number, x: number, y: number, z: number, size: number][] = [
	[1, -24, -26, -52, 7],
	[3, 2, -25, -56, 8],
	[1, 27, -27, -50, 6],
	[4, -8, -24, -60, 7]
];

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
	const light = new PointLight(FIRELIGHT, 9, 8, 1);
	light.position.set(0, 2.2, 0);
	things.add(sparks);
	return {
		things,
		light,
		size: (high: number) => void (glow.uniforms.size!.value = high),
		burn(time: number, { position }: PerspectiveCamera, at: Vector3): void {
			for (const flame of flames) flame.rotation.y = Math.atan2(position.x - at.x, position.z - at.z);
			material.uniforms.moved!.value = (time * how.speed) % 1;
			glow.uniforms.time!.value = time;
		}
	};
}

/** Metres from an edge, beyond which nothing depends on it. */
const SEEN = 2.2;
type Ground = ReturnType<typeof groundOf>;
/** What the ground is at each point: how high, and how far it is to what is paved and to a flower bed. */
function groundOf(plan: PlanId) {
	const height = heightIn(plan);
	const paths = pathsIn(plan).map((path) => {
		const [xs, zs] = [path.map(([x]) => x), path.map(([, z]) => z)];
		return { path, left: Math.min(...xs), right: Math.max(...xs), back: Math.min(...zs), front: Math.max(...zs) };
	});
	const { round } = PLANS[plan].fire;
	const beds = (Object.keys(LAID) as PlaceId[]).flatMap((id) => LAID[id].beds.map(([x, z, wide, deep, ...colours]) => {
		const { x: a, z: b, turn } = inGarden(plan, id, { x, z });
		const { size } = PLANS[plan].places[id];
		return { x: a, z: b, c: Math.cos((turn * Math.PI) / 180), s: Math.sin((turn * Math.PI) / 180), wide: wide * size, deep: deep * size, colours };
	}));
	/** Metres to the edge of what is paved, negative on it. Beyond `SEEN` only that it is far. */
	const toWay = (x: number, z: number) => {
		let least = Math.hypot(x, z) - round;
		for (const { path, left, right, back, front } of paths) {
			// A path that lies further away than the nearest edge cannot be nearer.
			if (Math.hypot(Math.max(left - x, 0, x - right), Math.max(back - z, 0, z - front)) - 0.78 > Math.min(least, SEEN)) continue;
			for (let i = 1; i < path.length; i++) {
				const [[ax, az], [bx, bz]] = [path[i - 1]!, path[i]!];
				const [dx, dz] = [bx - ax, bz - az];
				const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
				least = Math.min(least, Math.hypot(x - ax - dx * t, z - az - dz * t) - 0.78);
			}
		}
		return least;
	};
	/** Metres to the edge of the nearest bed, roughly. */
	const toBed = (x: number, z: number) => Math.min(...beds.map((b) => {
		const [p, q] = [(x - b.x) * b.c - (z - b.z) * b.s, (x - b.x) * b.s + (z - b.z) * b.c];
		return (Math.hypot(p / b.wide, q / b.deep) - 1) * Math.min(b.wide, b.deep);
	}));
	/** On the floor of a place, where no grass grows. */
	const isFloor = (x: number, z: number) => (Object.keys(LAID) as PlaceId[]).some((id) => {
		const { x: a, z: b, turn, size } = PLANS[plan].places[id];
		const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
		const [p, q] = [((x - a) * c - (z - b) * s) / size, ((x - a) * s + (z - b) * c) / size];
		return id === 'records' ? false : id === 'world' ? Math.hypot(p, q + 3.4) < 5 : Math.abs(p) < 4.1 && q > -2.9 && q < 1.7;
	});
	const [wide, front] = plan === 'wide' ? [36, 34] : [26, 34];
	const back = PLANS[plan].edge - 3;
	return { height, toWay, toBed, isFloor, beds, round, box: { left: -wide, wide: 2 * wide, back, deep: front - back } };
}

function makeGround(plan: PlanId, { height, toWay, toBed, round, box }: Ground): Mesh {
	const [wide, deep] = [Math.round(box.wide / 0.5), Math.round(box.deep / 0.5)];
	const positions: number[] = [];
	for (let i = 0; i <= deep; i++)
		for (let j = 0; j <= wide; j++) {
			const [x, z] = [box.left + (box.wide * j) / wide, box.back + (box.deep * i) / deep];
			positions.push(x, height(x, z), z);
		}
	const faces: number[] = [];
	for (let i = 0; i < deep; i++)
		for (let j = 0; j < wide; j++) {
			const a = i * (wide + 1) + j;
			const b = a + wide + 1;
			faces.push(a, b, a + 1, a + 1, b, b + 1);
		}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
	geometry.setIndex(faces);
	geometry.computeVertexNormals();
	// The distances, once for all points: the shader only looks them up.
	const [across, down] = [Math.round(box.wide * 4), Math.round(box.deep * 4)];
	const away = new Uint8Array(across * down * 4);
	for (let i = 0; i < down; i++)
		for (let j = 0; j < across; j++) {
			const [x, z] = [box.left + (box.wide * (j + 0.5)) / across, box.back + (box.deep * (i + 0.5)) / down];
			for (const [k, far] of [toWay(x, z), toBed(x, z)].entries()) away[(i * across + j) * 4 + k] = Math.min(255, Math.max(0, Math.round(128 + far * 60)));
		}
	const distances = new DataTexture(away, across, down);
	distances.minFilter = distances.magFilter = LinearFilter;
	distances.needsUpdate = true;
	const material = paint({ side: DoubleSide });
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, { distances: { value: distances }, box: { value: new Vector4(box.left, box.back, box.wide, box.deep) }, edge: { value: round } });
		shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 at;').replace('#include <begin_vertex>', '#include <begin_vertex>\nat = position;');
		shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${GROUND_TOOLS}`).replace('#include <color_fragment>', `#include <color_fragment>\n${GROUND_COLOUR}`);
	};
	const mesh = new Mesh(geometry, material);
	mesh.receiveShadow = true;
	return mesh;
}

function makePlants(plan: PlanId, { height, toWay, toBed, isFloor, beds, box }: Ground): InstancedMesh[] {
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
	type Spot = { x: number; z: number; colour: string };
	const strew = (shape: BufferGeometry, material: Material, spots: Spot[], set: (x: number, z: number) => Matrix4) => {
		const all = new InstancedMesh(shape, material, spots.length);
		for (const [i, { x, z, colour }] of spots.entries()) {
			all.setMatrixAt(i, set(x, z));
			all.setColorAt(i, new Color(colour));
		}
		all.receiveShadow = true;
		return all;
	};
	const { edge } = PLANS[plan];
	/** How far something is from the lines of sight of the near views. A flower there would stand before the resident. */
	const looks = (Object.keys(LAID) as PlaceId[]).map((id) => ({ from: standFor(viewOf(plan, id), SHAPE[plan]), to: viewOf(plan, id).at }));
	const toLook = (x: number, z: number) =>
		Math.min(...looks.map(({ from, to }) => {
			const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
			const t = Math.min(1, Math.max(-0.3, ((x - from[0]) * dx + (z - from[2]) * dz) / (dx * dx + dz * dz)));
			return Math.hypot(x - from[0] - t * dx, z - from[2] - t * dz);
		}));
	const wild = (tries: number, colours: string[], wanted: (x: number, z: number) => boolean): Spot[] =>
		Array.from({ length: Math.round(tries * box.wide * box.deep) }, (_, i) => ({ x: box.left + part() * box.wide, z: edge + 1 + part() * (box.deep - 4), colour: colours[i % colours.length]! })).filter(({ x, z }) => !isFloor(x, z) && toWay(x, z) > 0.3 && toBed(x, z) > 0.1 && wanted(x, z));
	const planted = beds.flatMap(({ x, z, c, s, wide, deep, colours }) =>
		Array.from({ length: Math.round(wide * deep * 42) }, (_, i): Spot => {
			const [a, r] = [part() * 6.283, Math.sqrt(part()) * 0.92];
			const [p, q] = [Math.cos(a) * r * wide, Math.sin(a) * r * deep];
			return { x: x + p * c + q * s, z: z + q * c - p * s, colour: colours[Math.floor(noise(p * 1.4 + 9, q * 2) * 1.6 * colours.length + i * 0.001) % colours.length]! };
		})
	);
	const turned = new Quaternion();
	const blade = (x: number, z: number) => new Matrix4().compose(new Vector3(x, height(x, z) - 0.02, z), turned.setFromEuler(new Euler(0, within(0, 6), 0)), new Vector3(1, within(0.6, 1.25), 1).multiplyScalar(within(0.75, 1.15)));
	const grass = strew(tuft, paint({ side: DoubleSide }), [...wild(1.3, ['#7fb145', '#9cc655', '#7fb145', '#c3d768'], (x, z) => noise(x * 0.6, z * 0.6) > 0.52), ...planted.map((spot) => ({ ...spot, colour: '#5f9a3c' }))], blade);
	const flowers = strew(new IcosahedronGeometry(0.1, 1), paint(), [...wild(0.35, ['#ffffff', '#ffd94f', '#ffffff'], (x, z) => noise(x * 0.33 + 30, z * 0.33) > 0.6 && toLook(x, z) > 1.8), ...planted], (x, z) =>
		new Matrix4().compose(new Vector3(x, height(x, z) + within(0.24, 0.4), z), new Quaternion(), new Vector3(1, 0.7, 1).multiplyScalar(within(0.8, 1.4)))
	);
	return [grass, flowers];
}
