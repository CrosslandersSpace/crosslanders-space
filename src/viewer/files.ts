import { type Color, Group, Mesh, type MeshStandardMaterial, NearestFilter, RepeatWrapping, type Skeleton, SkinnedMesh, SRGBColorSpace, type Texture, TextureLoader, Vector4 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Colouring } from '../lib/models/outfit.ts';
import { type Painted, type Program, programsOf } from './light.ts';
import type { Flows } from './flowing.ts';
import type { Moves } from './moving.ts';
import type { Own } from './own.ts';
import type { Seasonal } from '../lib/season.ts';
import type { Sheet, Sheets } from './sheets.ts';

/** A material of a file, by its number, with the picture and the colour that it came with. */
export type Loadable = { material: MeshStandardMaterial; own: Texture | null; colour: Color };
export type Loaded = { group: Group; /** Its faces that are light or foam: they are in no scene and draw themselves. */ sheets: Sheets | null; materials: Map<number, Loadable>; /** By their number in the file, for one with a single mesh. */ primitives: Map<number, Mesh> };

/** What was made once for a key is there for the next time; what failed is tried again. */
export const kept = <T>(map: Map<string, Promise<T>>, key: string, make: () => Promise<T>) => {
	if (!map.has(key)) {
		const made = make();
		map.set(key, made);
		made.catch(() => map.delete(key));
	}
	return map.get(key)!;
};

/** What a model tells of the pictures over the colours of a material (glTF `extras`): textures by their number in the file. */
type Told = {
	layers?: { texture: number; uv: number; slots?: number[]; times?: number }[];
	/** `plain`: its numbers are not colours in sRGB. */
	ink?: { texture: number; uv: [number, number]; paint: [number, number][]; steps: [number, number, number]; edge: number; line: [number, number, number]; under?: true; plain?: true };
	up?: true;
	moves?: Moves;
	/** As `moves`, of some parts that have this material. */
	part_moves?: Moves;
	flows?: Flows;
	own?: Own;
	season?: Seasonal;
	sheet?: Sheet;
};
/** What a part is in, in metres: its places are numbers of its own. */
const gridOf = ({ matrixWorld: { elements: at } }: Mesh) => new Vector4(at[12], at[13], at[14], at[0]);
async function paintedOf({ layers = [], ink, up }: Told, texture: (number: number) => Promise<Texture>): Promise<Painted | null> {
	if (layers.length === 0 && !ink && !up) return null;
	const seen = async (number: number, colour: boolean) => {
		const map = await texture(number);
		if (colour && map.colorSpace !== SRGBColorSpace) Object.assign(map, { colorSpace: SRGBColorSpace, needsUpdate: true });
		return map;
	};
	return {
		layers: await Promise.all(layers.map(async (l) => ({ map: await seen(l.texture, true), uv: l.uv, slots: l.slots ?? null, times: l.times ?? 1 }))),
		ink: ink ? { map: await seen(ink.texture, !ink.plain), uv: ink.uv, paint: ink.paint, steps: ink.steps, edge: ink.edge, line: ink.line, under: ink.under === true } : null,
		up: up === true
	};
}

/** Models and strips of colours, each loaded once. `seasons`: where the colours of the seasons are. Without them everything is as its file has it. */
export function openFiles(seasons: () => string | null = () => null) {
	const loaded = new Map<string, Promise<Loaded>>();
	const strips = new Map<string, Promise<Texture>>();
	const coloured = new Map<string, ReturnType<typeof import('./seasonal.ts').seasonColours>>();
	/** `skeleton`: that of the person who wears it. */
	const load = (path: string, skeleton: Skeleton | null) =>
		kept(loaded, path, async () => {
			const { scene: file, parser } = await new GLTFLoader().loadAsync(path);
			const materials: Loaded['materials'] = new Map();
			const primitives: Loaded['primitives'] = new Map();
			const programs: Promise<void>[] = [];
			const add = (to: MeshStandardMaterial, name: string, made: Promise<Program>) => programs.push(made.then((one) => void ((to.userData.programs ??= {})[name] = one)));
			const texture = (number: number) => parser.getDependency('texture', number) as Promise<Texture>;
			const worn = new Group();
			file.updateMatrixWorld(true);
			const apart: Mesh[] = [];
			file.traverse((part) => {
				if (!(part instanceof Mesh)) return;
				const material = part.material as MeshStandardMaterial;
				if ((material.userData as Told).sheet) return void apart.push(part as Mesh);
				const number = parser.associations.get(material)?.materials;
				primitives.set(parser.associations.get(part)?.primitives ?? 0, part as Mesh);
				if (number !== undefined) materials.set(number, { material, own: material.map, colour: material.color.clone() });
				const isWorn = Boolean(skeleton) && part.geometry.hasAttribute('skinIndex');
				const { part_moves, moves = part_moves, flows } = material.userData as Told;
				// What a person wears has its places in metres. A part without numbers of its own stays.
				if (moves && part.geometry.hasAttribute('_move')) add(material, 'moves', import('./moving.ts').then(({ moveProgram }) => moveProgram(moves, isWorn ? new Vector4(0, 0, 0, 1) : gridOf(part as Mesh), texture)));
				if (flows) add(material, 'flows', import('./flowing.ts').then(({ flowProgram }) => flowProgram(flows, gridOf(part as Mesh), texture)));
				// Its box is that of the points at rest.
				if (moves) part.frustumCulled = false;
				if (!skeleton || !isWorn) return;
				const moved = new SkinnedMesh(part.geometry, material);
				moved.bind(skeleton, part.matrixWorld);
				moved.frustumCulled = false;
				// The layers of a face lie on each other.
				moved.renderOrder = number ?? 0;
				worn.add(moved);
			});
			// Before anything is made from the colours of a material.
			const ownOf = new Map([...materials.values()].map(({ material }) => [material, (material.userData as Told).own]));
			const table = seasons();
			if (table && [...materials.values()].some(({ material }) => (material.userData as Told).season)) {
				const { inItsSeason, seasonColours } = await import('./seasonal.ts');
				const all = await kept(coloured, table, () => seasonColours(table));
				for (const one of materials.values()) {
					const { season, own } = one.material.userData as Told;
					if (!season) continue;
					ownOf.set(one.material, inItsSeason(one.material, season, all, own));
					one.colour.copy(one.material.color);
				}
			}
			await Promise.all(
				[...materials.values()].map(async ({ material }) => {
					const painted = await paintedOf(material.userData, texture);
					if (painted) material.userData.painted = painted;
					const own = ownOf.get(material);
					if (own) add(material, 'own', import('./own.ts').then(({ ownProgram }) => ownProgram(own, texture, (number) => materials.get(number)?.material.map ?? null)));
					// Where the pattern of a glider ends is a step between lights, not between stored numbers.
					if (own?.kind === 'glider' && material.aoMap) Object.assign(material.aoMap, { colorSpace: SRGBColorSpace, needsUpdate: true });
				})
			);
			await Promise.all(programs);
			const sheets = apart.length > 0 ? await (await import('./sheets.ts')).openSheets(apart, texture) : null;
			return { group: skeleton ? worn : file, sheets, materials, primitives };
		});
	const picture = ({ path, pattern }: Colouring) =>
		kept(strips, path, async () => {
			const texture = await new TextureLoader().loadAsync(path);
			Object.assign(texture, { flipY: false, colorSpace: SRGBColorSpace });
			if (pattern) return Object.assign(texture, { wrapS: RepeatWrapping, wrapT: RepeatWrapping });
			// Single colours side by side: nothing between them may be mixed.
			return Object.assign(texture, { magFilter: NearestFilter, minFilter: NearestFilter, generateMipmaps: false });
		});

	const drop = ({ group, sheets, materials }: Loaded) => {
		sheets?.drop();
		group.traverse((part) => part instanceof Mesh && part.geometry.dispose());
		for (const { material, own } of materials.values()) {
			own?.dispose();
			material.emissiveMap?.dispose();
			material.aoMap?.dispose();
			material.metalnessMap?.dispose();
			const painted = material.userData.painted as Painted | undefined;
			for (const { map } of painted?.layers ?? []) map.dispose();
			painted?.ink?.map.dispose();
			for (const { maps } of programsOf(material)) for (const map of maps) map.dispose();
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
