import { Box3, Color, DirectionalLight, Group, HemisphereLight, Mesh, type MeshStandardMaterial, NearestFilter, PerspectiveCamera, Scene, SRGBColorSpace, type Texture, TextureLoader, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Look, Shown } from '../lib/models/scene.ts';

type Loaded = { group: Group; materials: Map<number, { material: MeshStandardMaterial; own: Texture | null }> };
const FIELD = 30;

/**
 * Draws a `Look`. It knows nothing of the page around it. Several things stand in one scene, each with its own dyes;
 * what a person wears will be added here, on one skeleton.
 */
export function openStage(canvas: HTMLCanvasElement, find: (id: string) => Shown) {
	// Throws without WebGL.
	const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
	const scene = new Scene();
	const camera = new PerspectiveCamera(FIELD, 1, 0.01, 200);
	const sun = new DirectionalLight(new Color(0xffffff), 1.8);
	sun.position.set(2, 4, 3);
	scene.add(new HemisphereLight(new Color(0xffffff), new Color(0xb8b0a4), 2.2), sun);
	const loaded = new Map<string, Promise<Loaded>>();
	const strips = new Map<string, Promise<Texture>>();
	let asked = 0;
	let now: Look | null = null;
	const bounds = new Box3();

	const kept = <T>(map: Map<string, Promise<T>>, key: string, make: () => Promise<T>) => {
		if (!map.has(key)) {
			const made = make();
			map.set(key, made);
			made.catch(() => map.delete(key));
		}
		return map.get(key)!;
	};
	const load = (path: string) =>
		kept(loaded, path, async () => {
			const { scene: group, parser } = await new GLTFLoader().loadAsync(path);
			const materials: Loaded['materials'] = new Map();
			group.traverse((part) => {
				if (!(part instanceof Mesh)) return;
				const material = part.material as MeshStandardMaterial;
				const number = parser.associations.get(material)?.materials;
				if (number !== undefined) materials.set(number, { material, own: material.map });
			});
			return { group, materials };
		});
	const strip = (path: string) =>
		kept(strips, path, async () => {
			const texture = await new TextureLoader().loadAsync(path);
			// Single colours side by side: nothing between them may be mixed.
			return Object.assign(texture, { magFilter: NearestFilter, minFilter: NearestFilter, generateMipmaps: false, flipY: false, colorSpace: SRGBColorSpace });
		});

	function draw(): void {
		const { clientWidth: width, clientHeight: height } = canvas;
		if (!now || width === 0 || height === 0) return;
		renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
		renderer.setSize(width, height, false);
		camera.aspect = width / height;
		const middle = bounds.getCenter(new Vector3());
		const radius = Math.max(bounds.getSize(new Vector3()).length() / 2, 0.05);
		const half = (FIELD * Math.PI) / 360;
		const away = radius / Math.sin(Math.atan(Math.tan(half) * Math.min(1, camera.aspect))) / now.near;
		const turn = (now.turn * Math.PI) / 180;
		const lift = (now.lift * Math.PI) / 180;
		camera.position.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift)).multiplyScalar(away).add(middle);
		camera.near = Math.max(away - radius * 2, away / 100);
		camera.far = away + radius * 2;
		camera.lookAt(middle);
		camera.updateProjectionMatrix();
		renderer.render(scene, camera);
	}
	const sized = new ResizeObserver(() => draw());
	sized.observe(canvas);

	return {
		/** Only the last one asked for is shown. */
		async show(look: Look): Promise<void> {
			const mine = ++asked;
			const all = await Promise.all(
				look.things.map(async ({ id, model, dyes }) => {
					const shown = find(id);
					const { path, places } = shown.models[model]!;
					const [thing, colours] = await Promise.all([
						load(path),
						Promise.all(
							places.map(async ({ place, material }) => {
								const dye = dyes[place];
								return { material, map: dye ? await strip(shown.dyes[dye]!.path) : null };
							})
						)
					]);
					return { thing, colours };
				})
			);
			if (mine !== asked) return;
			for (const part of [...scene.children]) if (part instanceof Group) scene.remove(part);
			bounds.makeEmpty();
			for (const { thing, colours } of all) {
				for (const { material, map } of colours) {
					const found = thing.materials.get(material);
					if (!found) continue;
					if (map && found.own) {
						map.wrapS = found.own.wrapS;
						map.wrapT = found.own.wrapT;
						map.channel = found.own.channel;
					}
					found.material.map = map ?? found.own;
					found.material.needsUpdate = true;
				}
				scene.add(thing.group);
				bounds.expandByObject(thing.group);
			}
			now = look;
			draw();
		},
		/** The same things from another side: at once, without waiting for anything. */
		turnTo(look: Look): void {
			now = look;
			draw();
		},
		async close(): Promise<void> {
			asked++;
			sized.disconnect();
			for (const one of await Promise.allSettled(loaded.values()))
				if (one.status === 'fulfilled') {
					one.value.group.traverse((part) => part instanceof Mesh && part.geometry.dispose());
					for (const { material, own } of one.value.materials.values()) {
						own?.dispose();
						material.dispose();
					}
				}
			for (const one of await Promise.allSettled(strips.values())) if (one.status === 'fulfilled') one.value.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		}
	};
}
