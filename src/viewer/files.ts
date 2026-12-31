import { type Color, Group, Mesh, type MeshStandardMaterial, NearestFilter, RepeatWrapping, type Skeleton, SkinnedMesh, SRGBColorSpace, type Texture, TextureLoader } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Colouring } from '../lib/models/outfit.ts';

/** A material of a file, by its number, with the picture and the colour that it came with. */
export type Loadable = { material: MeshStandardMaterial; own: Texture | null; colour: Color };
export type Loaded = { group: Group; materials: Map<number, Loadable>; /** By their number in the file, for one with a single mesh. */ primitives: Map<number, Mesh> };

/** What was made once for a key is there for the next time; what failed is tried again. */
export const kept = <T>(map: Map<string, Promise<T>>, key: string, make: () => Promise<T>) => {
	if (!map.has(key)) {
		const made = make();
		map.set(key, made);
		made.catch(() => map.delete(key));
	}
	return map.get(key)!;
};

/** Models and strips of colours, each loaded once. */
export function openFiles() {
	const loaded = new Map<string, Promise<Loaded>>();
	const strips = new Map<string, Promise<Texture>>();
	/** `skeleton`: that of the person who wears it. */
	const load = (path: string, skeleton: Skeleton | null) =>
		kept(loaded, path, async () => {
			const { scene: file, parser } = await new GLTFLoader().loadAsync(path);
			const materials: Loaded['materials'] = new Map();
			const primitives: Loaded['primitives'] = new Map();
			const worn = new Group();
			file.updateMatrixWorld(true);
			file.traverse((part) => {
				if (!(part instanceof Mesh)) return;
				const material = part.material as MeshStandardMaterial;
				const number = parser.associations.get(material)?.materials;
				primitives.set(parser.associations.get(part)?.primitives ?? 0, part as Mesh);
				if (number !== undefined) materials.set(number, { material, own: material.map, colour: material.color.clone() });
				if (!skeleton || !part.geometry.hasAttribute('skinIndex')) return;
				const moved = new SkinnedMesh(part.geometry, material);
				moved.bind(skeleton, part.matrixWorld);
				moved.frustumCulled = false;
				// The layers of a face lie on each other.
				moved.renderOrder = number ?? 0;
				worn.add(moved);
			});
			return { group: skeleton ? worn : file, materials, primitives };
		});
	const picture = ({ path, pattern }: Colouring) =>
		kept(strips, path, async () => {
			const texture = await new TextureLoader().loadAsync(path);
			Object.assign(texture, { flipY: false, colorSpace: SRGBColorSpace });
			if (pattern) return Object.assign(texture, { wrapS: RepeatWrapping, wrapT: RepeatWrapping });
			// Single colours side by side: nothing between them may be mixed.
			return Object.assign(texture, { magFilter: NearestFilter, minFilter: NearestFilter, generateMipmaps: false });
		});

	const drop = ({ group, materials }: Loaded) => {
		group.traverse((part) => part instanceof Mesh && part.geometry.dispose());
		for (const { material, own } of materials.values()) {
			own?.dispose();
			material.emissiveMap?.dispose();
			material.aoMap?.dispose();
			material.metalnessMap?.dispose();
			material.dispose();
		}
	};
	return {
		load,
		picture,
		/** All but these are forgotten, also what is still on its way. */
		async keep(paths: ReadonlySet<string>): Promise<void> {
			const gone = <T>(from: Map<string, Promise<T>>, end: (one: T) => void) =>
				[...from].filter(([path]) => !paths.has(path)).map(([path, made]) => (from.delete(path), made.then(end, () => {})));
			await Promise.all([...gone(loaded, drop), ...gone(strips, (strip) => strip.dispose())]);
		}
	};
}

/** Puts the colours of a dye, or a pattern, on a material. Null: as it came. */
export function dress({ material, own }: Loadable, map: Texture | null, isPattern: boolean): void {
	if (map && own) {
		map.channel = own.channel;
		if (!isPattern) Object.assign(map, { wrapS: own.wrapS, wrapT: own.wrapT });
	}
	material.map = map ?? own;
	material.needsUpdate = true;
}
