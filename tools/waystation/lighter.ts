import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { partsOf } from '../../src/lib/waystation/fold.ts';

const WN = Number(process.env.WN ?? 1);
type Attribute = { bufferView: number; byteOffset?: number; componentType: number; count: number; type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4' | 'MAT4'; normalized?: boolean };
type Primitive = { attributes: Record<string, number>; indices?: number; mode?: number; targets?: unknown };
type Gltf = {
	accessors: Attribute[];
	bufferViews: { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number; target?: number }[];
	buffers: { byteLength: number }[];
	meshes?: { primitives: Primitive[] }[];
	nodes?: { mesh?: number; skin?: number; scale?: number[] }[];
	skins?: { inverseBindMatrices?: number }[];
	images?: { bufferView: number; mimeType: string }[];
	textures?: unknown[];
	animations?: { name?: string; samplers: { input: number; output: number }[] }[];
};
const LISTS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array } as const;
const COUNTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const MOST: Record<number, number> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

export type Way = {
	/** Metres that a surface may differ, in the axes of the model. Without it each triangle and each number stays. */
	error?: number;
	/** Movements that stay. */
	clips?: (name: string) => boolean;
	/** Without its pictures: only the shape is wanted. */
	bare?: boolean;
};

/**
 * The same model in fewer bytes after `pack`: its points in the order of its triangles, and nothing twice. With `error`
 * also with fewer triangles and with numbers no finer than that. Meshes, materials and joints keep their numbers.
 */
export async function lighter(file: Uint8Array, { error = 0, clips = () => true, bare = false }: Way = {}): Promise<Uint8Array> {
	await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
	const { body, model } = partsOf(file)!;
	const old = model as Gltf;
	const made = structuredClone(old);
	const pieces: Uint8Array[] = [];
	made.accessors = [];
	made.bufferViews = [];
	let at = 0;
	const put = (bytes: Uint8Array, more: { byteStride?: number; target?: number } = {}) => {
		pieces.push(bytes, new Uint8Array(-bytes.length & 3));
		made.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: bytes.length, ...more });
		at += (bytes.length + 3) & ~3;
		return made.bufferViews.length - 1;
	};
	const read = (index: number) => {
		const accessor = old.accessors[index]!;
		const view = old.bufferViews[accessor.bufferView]!;
		const List = LISTS[accessor.componentType as keyof typeof LISTS];
		const wide = COUNTS[accessor.type];
		const width = wide * List.BYTES_PER_ELEMENT;
		const stride = view.byteStride ?? width;
		const list = new List(accessor.count * wide);
		const bytes = new Uint8Array(list.buffer);
		const from = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
		for (let i = 0; i < accessor.count; i++) bytes.set(body.subarray(from + i * stride, from + i * stride + width), i * width);
		return { accessor, list, wide };
	};
	/** Each point begins at a multiple of four bytes, as the format wants it. */
	const write = ({ accessor, list, wide }: ReturnType<typeof read>, target?: number) => {
		const width = wide * list.BYTES_PER_ELEMENT;
		const stride = target === 34962 ? (width + 3) & ~3 : width;
		const count = list.length / wide;
		const from = new Uint8Array(list.buffer, list.byteOffset, list.byteLength);
		const bytes = new Uint8Array(count * stride);
		for (let i = 0; i < count; i++) bytes.set(from.subarray(i * width, (i + 1) * width), i * stride);
		const words = { ...accessor };
		delete words.byteOffset;
		made.accessors.push({ ...words, count, bufferView: put(bytes, { ...(stride !== width && { byteStride: stride }), ...(target && { target }) }) });
		return made.accessors.length - 1;
	};
	const copies = new Map<number, number>();
	const copy = (index: number) => {
		if (!copies.has(index)) copies.set(index, write(read(index)));
		return copies.get(index)!;
	};

	for (const [m, mesh] of (made.meshes ?? []).entries()) {
		const size = Math.max(...(old.nodes?.find((n) => n.mesh === m)?.scale ?? [1]).map(Math.abs));
		for (const primitive of mesh.primitives) {
			if (primitive.indices === undefined || primitive.targets || (primitive.mode ?? 4) !== 4) throw new Error('a kind of shape that is not known here');
			const attributes = Object.entries(primitive.attributes).map(([name, index]) => ({ name, ...read(index) }));
			const places = attributes.find((a) => a.name === 'POSITION')!;
			let corners = Uint32Array.from(read(primitive.indices).list);
			if (error) {
				const unit = (places.accessor.normalized ? MOST[places.accessor.componentType]! : 1) / size;
				const points = Float32Array.from(places.list, (n) => n / unit);
				const normals = attributes.find((a) => a.name === 'NORMAL');
				const fewer = normals
					? MeshoptSimplifier.simplifyWithAttributes(corners, points, 3, Float32Array.from(normals.list, (n) => n / 127), 3, [WN * error, WN * error, WN * error], null, 0, error, ['ErrorAbsolute', 'Permissive'])
					: MeshoptSimplifier.simplify(corners, points, 3, 0, error, ['ErrorAbsolute', 'Permissive']);
				// A part that is smaller than that still has to be there: its material keeps its number.
				if (fewer[0].length) corners = Uint32Array.from(fewer[0]);
				for (const { name, list, accessor } of attributes) {
					const most = MOST[accessor.componentType];
					const step = name === 'POSITION' ? error * unit : name === 'NORMAL' && most === 127 ? 4 : name.startsWith('TEXCOORD') ? (most ? most / 2048 : 1 / 2048) : 0;
					if (!step || (most && step < 2)) continue;
					const whole = most ? Math.floor(step) : 2 ** Math.floor(Math.log2(step));
					for (let i = 0; i < list.length; i++) {
						const n = Math.round(list[i]! / whole) * whole;
						list[i] = most && Math.abs(n) > most ? n - Math.sign(n) * whole : n;
					}
				}
			}
			const [order, count] = MeshoptEncoder.reorderMesh(corners, true, true);
			for (const { name, accessor, list, wide } of attributes) {
				const next = new (list.constructor as typeof Float32Array)(count * wide) as typeof list;
				for (const [i, to] of order.entries()) if (to !== 0xffffffff) for (let j = 0; j < wide; j++) next[to * wide + j] = list[i * wide + j]!;
				if (name === 'POSITION') {
					const bound = (which: (...n: number[]) => number) => [0, 1, 2].map((j) => Array.from({ length: count }, (_, i) => next[i * wide + j]!).reduce((a, b) => which(a, b)));
					Object.assign(accessor, { min: bound(Math.min), max: bound(Math.max) });
				}
				primitive.attributes[name] = write({ accessor, list: next, wide }, 34962);
			}
			const isWide = count > 65535;
			primitive.indices = write({ accessor: { bufferView: 0, componentType: isWide ? 5125 : 5123, count: 0, type: 'SCALAR' }, list: isWide ? corners : Uint16Array.from(corners), wide: 1 }, 34963);
		}
	}
	for (const skin of made.skins ?? []) if (skin.inverseBindMatrices !== undefined) skin.inverseBindMatrices = copy(skin.inverseBindMatrices);
	if (made.animations) {
		made.animations = made.animations.filter(({ name }) => clips(name ?? ''));
		for (const { samplers } of made.animations) for (const one of samplers) Object.assign(one, { input: copy(one.input), output: copy(one.output) });
		if (!made.animations.length) delete made.animations;
	}
	if (bare) for (const key of ['images', 'textures', 'samplers', 'materials'] as const) delete (made as Record<string, unknown>)[key];
	if (bare) for (const mesh of made.meshes ?? []) for (const primitive of mesh.primitives) delete (primitive as { material?: number }).material;
	const seen = new Map<number, number>();
	for (const image of made.images ?? []) {
		const { byteOffset = 0, byteLength } = old.bufferViews[image.bufferView]!;
		if (!seen.has(image.bufferView)) seen.set(image.bufferView, put(body.slice(byteOffset, byteOffset + byteLength)));
		image.bufferView = seen.get(image.bufferView)!;
	}
	made.buffers = [{ byteLength: at }];

	const words = new TextEncoder().encode(JSON.stringify(made));
	const long = (words.length + 3) & ~3;
	const whole = new Uint8Array(28 + long + at).fill(32, 20, 20 + long);
	const view = new DataView(whole.buffer);
	for (const [i, n] of [0x46546c67, 2, whole.length, long, 0x4e4f534a].entries()) view.setUint32(4 * i, n, true);
	whole.set(words, 20);
	view.setUint32(20 + long, at, true);
	view.setUint32(24 + long, 0x004e4942, true);
	let place = 28 + long;
	for (const piece of pieces) {
		whole.set(piece, place);
		place += piece.length;
	}
	return whole;
}
