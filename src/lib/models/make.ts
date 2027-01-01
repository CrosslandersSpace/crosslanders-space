import type { Point } from '../contracts/assets.ts';

/** Small invented files made in code: for the sample data and the tests. Nothing of the game is in them. */
const join = (parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
	const all = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
	let at = 0;
	for (const part of parts) {
		all.set(part, at);
		at += part.length;
	}
	return all;
};
const number = (value: number, little = false) => {
	const bytes = new Uint8Array(4);
	new DataView(bytes.buffer).setUint32(0, value, little);
	return bytes;
};
const letters = (text: string) => new TextEncoder().encode(text);

function crc(bytes: Uint8Array): number {
	let c = ~0;
	for (const byte of bytes) {
		c ^= byte;
		for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
	}
	return ~c >>> 0;
}
/** A PNG with one row of colours, not compressed. All of them have an alpha or none. */
export function strip(colours: [red: number, green: number, blue: number, alpha?: number][]): Uint8Array<ArrayBuffer> {
	const row = Uint8Array.from([0, ...colours.flatMap((c) => c.map((n) => n ?? 255))]);
	let [a, b] = [1, 0];
	for (const byte of row) {
		a = (a + byte) % 65521;
		b = (b + a) % 65521;
	}
	const packed = join([Uint8Array.from([0x78, 1, 1, row.length & 255, row.length >> 8, ~row.length & 255, (~row.length >> 8) & 255]), row, number(((b << 16) | a) >>> 0)]);
	const chunk = (name: string, data: Uint8Array) => {
		const named = join([letters(name), data]);
		return join([number(data.length), named, number(crc(named))]);
	};
	return join([
		Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]),
		chunk('IHDR', join([number(colours.length), number(1), Uint8Array.from([8, colours[0]!.length === 4 ? 6 : 2, 0, 0, 0])])),
		chunk('IDAT', packed),
		chunk('IEND', new Uint8Array())
	]);
}

export function glb(document: object, data: Uint8Array): Uint8Array<ArrayBuffer> {
	const text = letters(JSON.stringify(document));
	const json = join([text, new Uint8Array(-text.length & 3).fill(32)]);
	return join([letters('glTF'), number(2, true), number(28 + json.length + data.length, true), number(json.length, true), letters('JSON'), json, number(data.length, true), letters('BIN\0'), data]);
}
/** The joints of a figure, each on the one before it. `turn`: degrees around the front. */
export const pose = (joints: { up: number; turn?: number }[]): Uint8Array<ArrayBuffer> =>
	glb(
		{
			asset: { version: '2.0' },
			scene: 0,
			scenes: [{ nodes: [0] }],
			nodes: joints.map(({ up, turn = 0 }, i) => ({
				name: `j${i}`,
				translation: [0, up, 0],
				rotation: [0, 0, Math.sin((turn * Math.PI) / 360), Math.cos((turn * Math.PI) / 360)],
				...(i + 1 < joints.length && { children: [i + 1] })
			}))
		},
		new Uint8Array()
	);

/** `colour`: the column of the strip of its material. */
export type Block = { least: Point; most: Point; material: number; colour: number; /** It moves with this joint. */ joint?: number; /** Of its six sides only this one, as the parts of a wall are. */ only?: 'front' | 'back'; /** The column of the sheet of marks that lies on it. */ mark?: number };
/** A GLB of blocks. Each material has a strip of colours of its own. `extras`: what the file tells of all its materials besides. `marks`: a sheet of marks with so many columns, over all of them; `told`: only what `extras` say of it. */
export function model(blocks: Block[], strips: Uint8Array[], width = 16, extras?: object, marks?: { sheet: Uint8Array; width: number; told?: true }): { bytes: Uint8Array<ArrayBuffer>; triangles: number; box: [Point, Point] } {
	const views: Uint8Array[] = [];
	const add = (bytes: Uint8Array) => views.push(join([bytes, new Uint8Array(-bytes.length & 3)])) - 1;
	const accessors: object[] = [];
	const edge = (points: Point[], of: (...n: number[]) => number) => [0, 1, 2].map((i) => of(...points.map((p) => p[i]!))) as Point;
	const primitives = strips.flatMap((_, material) => {
		const points: Point[] = [];
		const normals: Point[] = [];
		const places: [number, number][] = [];
		const marked: [number, number][] = [];
		const order: number[] = [];
		const joints: number[] = [];
		for (const { least, most, colour, joint, only, mark = 0 } of blocks.filter((b) => b.material === material))
			for (const axis of [0, 1, 2])
				for (const side of [least, most]) {
					if (only && (axis !== 2 || side !== (only === 'front' ? most : least))) continue;
					const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
					const first = points.length;
					for (const [a, b] of [[least, least], [most, least], [most, most], [least, most]] as const) {
						const point: Point = [0, 0, 0];
						point[axis] = side[axis]!;
						point[u] = a[u]!;
						point[v] = b[v]!;
						points.push(point);
						const normal: Point = [0, 0, 0];
						normal[axis] = side === most ? 1 : -1;
						normals.push(normal);
						places.push([(colour + 0.5) / width, 0.5]);
						if (marks) marked.push([(mark + 0.5) / marks.width, 0.5]);
						if (joint !== undefined) joints.push(joint, 0, 0, 0);
					}
					order.push(...(side === most ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => first + i));
				}
		if (points.length === 0) return [];
		const floats = (rows: number[][], type: string, more = {}) =>
			accessors.push({ bufferView: add(new Uint8Array(Float32Array.from(rows.flat()).buffer)), componentType: 5126, count: rows.length, type, ...more }) - 1;
		return {
			attributes: { POSITION: floats(points, 'VEC3', { min: edge(points, Math.min), max: edge(points, Math.max) }), NORMAL: floats(normals, 'VEC3'), TEXCOORD_0: floats(places, 'VEC2'), ...(marks && { TEXCOORD_1: floats(marked, 'VEC2') }), ...(joints.length > 0 && {
				JOINTS_0: accessors.push({ bufferView: add(Uint8Array.from(joints)), componentType: 5121, count: points.length, type: 'VEC4' }) - 1,
				WEIGHTS_0: floats(points.map(() => [1, 0, 0, 0]), 'VEC4')
			}) },
			indices: accessors.push({ bufferView: add(new Uint8Array(Uint16Array.from(order).buffer)), componentType: 5123, count: order.length, type: 'SCALAR' }) - 1,
			material
		};
	});
	const images = [...strips, ...(marks ? [marks.sheet] : [])].map((bytes) => ({ bufferView: add(bytes), mimeType: 'image/png' }));
	let at = 0;
	const document = {
		asset: { version: '2.0' },
		scene: 0,
		scenes: [{ nodes: [0] }],
		nodes: [{ mesh: 0 }],
		meshes: [{ primitives }],
		accessors,
		images,
		samplers: [{ magFilter: 9728, minFilter: 9728 }],
		textures: images.map((_, source) => ({ source, sampler: 0 })),
		materials: strips.map((_, index) => ({ pbrMetallicRoughness: { baseColorTexture: { index }, metallicFactor: 0, roughnessFactor: 0.9 }, ...(marks && !marks.told && { occlusionTexture: { index: strips.length, texCoord: 1 } }), ...(extras && { extras }) })),
		bufferViews: views.map((bytes) => ({ buffer: 0, byteOffset: (at += bytes.length) - bytes.length, byteLength: bytes.length })),
		buffers: [{ byteLength: at }]
	};
	document.buffers[0]!.byteLength = at;
	const bytes = glb(document, join(views));
	const corners = blocks.flatMap((b) => [b.least, b.most]);
	return { bytes, triangles: blocks.length * 12, box: [edge(corners, Math.min), edge(corners, Math.max)] };
}
