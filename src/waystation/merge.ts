import {
	BatchedMesh, BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, DataTexture, DoubleSide, FrontSide, LinearFilter, LinearMipmapLinearFilter, Matrix3, Matrix4, Mesh, type MeshDepthMaterial, type MeshToonMaterial, NearestFilter, NoBlending, type Object3D, OrthographicCamera, Scene, ShaderMaterial, type Side, Skeleton, SkinnedMesh,
	SRGBColorSpace, type Texture, Vector2, Vector3, Vector4, type WebGLRenderer, WebGLRenderTarget
} from 'three';
import { COPY, SAME } from './shaders.ts';
import type { Tone } from './tone.ts';

/**
 * A graphics card draws one large thing faster than a hundred small ones. A model of the game has a material for each
 * colour, with a strip of a few colours as its picture. Here all strips lie in one picture, so that all that is painted
 * with them is drawn at once. Each point keeps its colour: nothing looks different.
 */

/** Whether this is no picture but a few colours in a row. */
const isStrip = (map: Texture) => {
	const { width, height } = map.image as ImageBitmap;
	return height === 1 && (width === 1 || (width <= STRIP && map.magFilter === NearestFilter));
};
/** The most colours of a strip, and the most strips. */
const STRIP = 32;
const ROWS = 128;

/** All colours of all strips, a strip in each row. */
export class Palette {
	readonly map: DataTexture;
	private readonly rows = new Map<string, number>();
	private readonly pen = new OffscreenCanvas(STRIP, 1).getContext('2d', { willReadFrequently: true })!;
	constructor() {
		this.map = Object.assign(new DataTexture(new Uint8Array(4 * STRIP * ROWS), STRIP, ROWS), { colorSpace: SRGBColorSpace, magFilter: NearestFilter, minFilter: NearestFilter });
	}
	/** Where the row of this material lies in the height of the picture. `colour` is laid over the whole strip. */
	row(strip: Texture | null, colour: Color): number {
		const key = `${strip?.uuid} ${colour.getHexString()}`;
		let row = this.rows.get(key);
		if (row === undefined) {
			row = this.rows.size;
			if (row === ROWS) throw new Error('too many colours');
			this.rows.set(key, row);
			const { pen } = this;
			pen.imageSmoothingEnabled = false;
			pen.fillStyle = '#ffffff';
			pen.fillRect(0, 0, STRIP, 1);
			if (strip) pen.drawImage(strip.image as ImageBitmap, 0, 0, STRIP, 1);
			const { data } = pen.getImageData(0, 0, STRIP, 1);
			const mixed = new Color();
			for (let i = 0; i < data.length; i += 4) {
				mixed.setRGB(data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255, SRGBColorSpace).multiply(colour).convertLinearToSRGB();
				for (const [j, n] of mixed.toArray().entries()) data[i + j] = Math.round(255 * Math.min(1, n));
			}
			(this.map.image.data as Uint8Array).set(data, 4 * STRIP * row);
			this.map.needsUpdate = true;
		}
		return (row + 0.5) / ROWS;
	}
}

/** Where a part of a model gets its colours: a row of the palette, or a place in a picture and a colour over it. */
type Source = { row: number } | { place: Place; colour: Color };
/** In parts of the whole picture. */
type Place = { x: number; y: number; wide: number; high: number };
type Piece = { geometry: BufferGeometry; source: Source; matrix: Matrix4; /** The joints of the piece among those of all. */ joints: number[] | null };
/** What is drawn at once: with one picture, seen from the same sides, in one tone. Without `tone`: as trees are drawn, which were never measured. */
export type Kind = { key: string; map: Texture; hasHoles: boolean; side: Side; isColoured: boolean; tone: Tone | null };
/** The parts of one model that are of one kind. `which`: their numbers among the meshes of the model. */
export type Bundle = { kind: Kind; which: number[]; pieces: Piece[] };

const WHOLE: Place = { x: 0, y: 0, wide: 1, high: 1 };
const WHITE = new Color('#ffffff');
const JOINED = { position: 3, normal: 3, uv: 2, color: 3, skinIndex: 4, skinWeight: 4 } as const;

/** The parts of a model, sorted by what can be drawn at once. `strong`: how strong the colours of the model are, that is what `painted` has given to all of them. */
export function bundled(root: Object3D, meshes: Mesh[], palette: Palette, strong: number, tone: Tone | null): Bundle[] {
	root.updateMatrixWorld(true);
	const back = root.matrixWorld.clone().invert();
	const found = new Map<string, Bundle>();
	for (const [i, mesh] of meshes.entries()) {
		const { map, color, alphaTest, side } = mesh.material as MeshToonMaterial;
		const colour = color.clone().multiplyScalar(1 / strong);
		const strip = !map || isStrip(map);
		const isColoured = !strip && alphaTest > 0;
		const [picture, hasHoles] = strip ? [palette.map, false] : [map, alphaTest > 0];
		const key = [picture.uuid, hasHoles, side, tone].join();
		if (!found.has(key)) found.set(key, { kind: { key, map: picture, hasHoles, side, isColoured, tone }, which: [], pieces: [] });
		const bundle = found.get(key)!;
		bundle.which.push(i);
		bundle.pieces.push({ geometry: mesh.geometry as BufferGeometry, source: strip ? { row: palette.row(map, colour) } : { place: WHOLE, colour }, matrix: back.clone().multiply(mesh.matrixWorld), joints: null });
	}
	return [...found.values()];
}

/** One shape of all pieces. Instead of `pieces` others of the same kinds can be given, such as finer ones. */
export function joined({ kind, which, pieces }: Bundle, instead?: BufferGeometry[]): BufferGeometry {
	const shapes = pieces.map((piece, i) => instead?.[which[i]!] ?? piece.geometry);
	const count = shapes.reduce((sum, shape) => sum + shape.getAttribute('position').count, 0);
	const corners = shapes.reduce((sum, shape) => sum + shape.getIndex()!.count, 0);
	const [position, normal, uv] = [new Float32Array(3 * count), new Int8Array(4 * count), new Float32Array(2 * count)];
	const colour = kind.isColoured ? new Float32Array(3 * count) : null;
	const isSkinned = pieces[0]!.joints !== null;
	const [skinIndex, skinWeight] = isSkinned ? [new Uint16Array(4 * count), new Float32Array(4 * count)] : [null, null];
	const index = count > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
	const point = new Vector3();
	const four = new Vector4();
	const turned = new Matrix3();
	let [at, corner] = [0, 0];
	for (const [n, shape] of shapes.entries()) {
		const { source, matrix, joints } = pieces[n]!;
		turned.getNormalMatrix(matrix);
		const places = shape.getAttribute('position');
		const normals = shape.getAttribute('normal');
		const uvs = shape.getAttribute('uv');
		for (let i = 0, to = at; i < places.count; i++, to++) {
			point.fromBufferAttribute(places, i);
			if (!joints) point.applyMatrix4(matrix);
			point.toArray(position, 3 * to);
			point.fromBufferAttribute(normals, i);
			if (!joints) point.applyMatrix3(turned).normalize();
			normal.set([Math.round(127 * point.x), Math.round(127 * point.y), Math.round(127 * point.z)], 4 * to);
			if ('row' in source) uv.set([Math.min(1 - 1e-4, Math.max(0, uvs ? uvs.getX(i) : 0.5)), source.row], 2 * to);
			else {
				const { x, y, wide, high } = source.place;
				uv.set([x + wide * uvs!.getX(i), y + high * uvs!.getY(i)], 2 * to);
				if (colour) source.colour.toArray(colour, 3 * to);
			}
			if (joints) {
				four.fromBufferAttribute(shape.getAttribute('skinIndex') as BufferAttribute, i);
				skinIndex!.set([joints[four.x]!, joints[four.y]!, joints[four.z]!, joints[four.w]!], 4 * to);
				four.fromBufferAttribute(shape.getAttribute('skinWeight') as BufferAttribute, i).toArray(skinWeight!, 4 * to);
			}
		}
		const old = shape.getIndex()!;
		// What is mirrored would show its other side.
		const isMirrored = !joints && matrix.determinant() < 0;
		for (let i = 0; i < old.count; i++) index[corner + i] = at + old.getX(isMirrored ? i - (i % 3) + 2 - (i % 3) : i);
		at += places.count;
		corner += old.count;
	}
	const all = new BufferGeometry();
	const lists = { position, uv, color: colour, skinIndex, skinWeight };
	for (const [name, list] of Object.entries(lists)) if (list) all.setAttribute(name, new BufferAttribute(list, JOINED[name as keyof typeof JOINED]));
	all.setAttribute('normal', new BufferAttribute(normal, 4, true));
	return all.setIndex(new BufferAttribute(index, 1));
}

/** What stands still: everything of one kind, whatever model it belongs to, is one thing for the graphics card. */
export class Standing {
	private readonly batches = new Map<string, { kind: Kind; parts: { bundle: Bundle; matrices: Matrix4[]; tints: (Color | null)[] }[] }>();
	/** For each thing where its parts are. */
	private readonly things: { batch: BatchedMesh; id: number }[][] = [];
	private readonly shapes = new Map<Bundle, { batch: BatchedMesh; id: number; users: number[] }>();
	private readonly waiting: { key: string; part: number; from: number; things: number[] }[] = [];

	/** Puts a model wherever it stands. Returns the number of each of these things, for `show`. */
	add(bundles: Bundle[], matrices: Matrix4[], tint: Color | null): number[] {
		const things = matrices.map(() => this.things.push([]) - 1);
		for (const bundle of bundles) {
			const { key } = bundle.kind;
			if (!this.batches.has(key)) this.batches.set(key, { kind: bundle.kind, parts: [] });
			const { parts } = this.batches.get(key)!;
			let part = parts.findIndex((p) => p.bundle === bundle);
			if (part < 0) part = parts.push({ bundle, matrices: [], tints: [] }) - 1;
			this.waiting.push({ key, part, from: parts[part]!.matrices.length, things });
			parts[part]!.matrices.push(...matrices);
			parts[part]!.tints.push(...matrices.map(() => tint));
		}
		return things;
	}
	/** After the last `add`. */
	build(paint: (kind: Kind) => MeshToonMaterial): BatchedMesh[] {
		const made: BatchedMesh[] = [];
		for (const [key, { kind, parts }] of this.batches) {
			const shapes = parts.map(({ bundle }) => joined(bundle));
			const sum = (of: (shape: BufferGeometry) => number) => shapes.reduce((n, shape) => n + of(shape), 0);
			const batch = new BatchedMesh(
				parts.reduce((n, { matrices }) => n + matrices.length, 0),
				sum((s) => s.getAttribute('position').count),
				sum((s) => s.getIndex()!.count),
				paint(kind)
			);
			// In the order of the shapes: the same ones one after another are drawn together.
			batch.sortObjects = false;
			batch.castShadow = batch.receiveShadow = true;
			for (const [p, { bundle, matrices, tints }] of parts.entries()) {
				const id = batch.addGeometry(shapes[p]!);
				const users = matrices.map((matrix, i) => {
					const user = batch.addInstance(id);
					batch.setMatrixAt(user, matrix);
					batch.setColorAt(user, tints[i] ?? WHITE);
					return user;
				});
				this.shapes.set(bundle, { batch, id, users });
				for (const { from, things } of this.waiting.filter((w) => w.key === key && w.part === p)) for (const [i, thing] of things.entries()) this.things[thing]!.push({ batch, id: users[from + i]! });
			}
			made.push(batch);
		}
		return made;
	}
	show(thing: number, isSeen: boolean): void {
		for (const { batch, id } of this.things[thing]!) batch.setVisibleAt(id, isSeen);
	}
	/** Puts a finer shape in the place of this one. */
	refine(bundle: Bundle, shape: BufferGeometry): void {
		const one = this.shapes.get(bundle)!;
		const { batch } = one;
		const [points, corners] = [shape.getAttribute('position').count, shape.getIndex()!.count];
		// Room for this one and for some of the next ones.
		if (batch.unusedVertexCount < points || batch.unusedIndexCount < corners) {
			const [all, index] = [batch.geometry.getAttribute('position').count, batch.geometry.getIndex()!.count];
			batch.setGeometrySize(Math.max(2 * all, all + points), Math.max(2 * index, index + corners));
		}
		const id = batch.addGeometry(shape);
		for (const user of one.users) batch.setGeometryIdAt(user, id);
		batch.deleteGeometry(one.id);
		one.id = id;
	}
}

/** Room around each picture, filled with its edge, so that far away nothing of the neighbour shines in. */
const EDGE = 16;
/** Pictures side by side in one. All begin at a multiple of 32, as the small sizes of a picture are made. */
function sheetOf(pictures: Texture[], renderer: WebGLRenderer): { target: WebGLRenderTarget; places: Map<Texture, Place> } {
	const cell = (n: number) => Math.ceil((n + 2 * EDGE) / 32) * 32;
	const sorted = pictures
		.map((picture) => {
			const { width, height } = picture.image as ImageBitmap;
			return { picture, wide: width, high: height };
		})
		.sort((a, b) => b.high - a.high);
	const area = sorted.reduce((sum, { wide, high }) => sum + cell(wide) * cell(high), 0);
	const across = Math.max(Math.ceil(Math.sqrt(area) / 64) * 64, ...sorted.map(({ wide }) => cell(wide)));
	// Rows: the next picture goes into the first row with enough room.
	const rows: { y: number; high: number; filled: number }[] = [];
	const spots = sorted.map(({ picture, wide, high }) => {
		let row = rows.find((r) => r.high >= cell(high) && r.filled + cell(wide) <= across);
		if (!row) rows.push((row = { y: rows.reduce((sum, r) => sum + r.high, 0), high: cell(high), filled: 0 }));
		const at = new Vector2(row.filled + EDGE, row.y + EDGE);
		row.filled += cell(wide);
		return { picture, wide, high, at };
	});
	const down = rows.reduce((sum, r) => sum + r.high, 0);
	const target = new WebGLRenderTarget(across, down, { colorSpace: SRGBColorSpace, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false });
	const places = new Map<Texture, Place>();
	const table = new Scene();
	for (const { picture, wide, high, at } of spots) {
		places.set(picture, { x: at.x / across, y: at.y / down, wide: wide / across, high: high / down });
		// A little more than the picture: beyond it lies its edge again.
		const [w, h] = [cell(wide), cell(high)];
		const [left, low, right, top] = [at.x - EDGE, at.y - EDGE, at.x - EDGE + w, at.y - EDGE + h];
		const card = new BufferGeometry().setIndex([0, 1, 2, 2, 1, 3]);
		card.setAttribute('position', new BufferAttribute(new Float32Array([[left, low], [right, low], [left, top], [right, top]].flatMap(([x, y]) => [(2 * x!) / across - 1, (2 * y!) / down - 1, 0])), 3));
		card.setAttribute('uv', new BufferAttribute(new Float32Array([[left, low], [right, low], [left, top], [right, top]].flatMap(([x, y]) => [(x! - at.x) / wide, (y! - at.y) / high])), 2));
		Object.assign(picture, { wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, minFilter: LinearFilter, generateMipmaps: false, needsUpdate: true });
		table.add(Object.assign(new Mesh(card, new ShaderMaterial({ depthTest: false, depthWrite: false, side: DoubleSide, blending: NoBlending, uniforms: { picture: { value: picture } }, vertexShader: COPY, fragmentShader: SAME })), { frustumCulled: false }));
	}
	renderer.setRenderTarget(target);
	renderer.render(table, new OrthographicCamera());
	renderer.setRenderTarget(null);
	for (const { geometry, material } of table.children as Mesh<BufferGeometry, ShaderMaterial>[]) {
		geometry.dispose();
		material.dispose();
	}
	for (const picture of pictures) picture.dispose();
	return { target, places };
}

/** Somebody with bones in as few pieces as possible: what is painted with strips, and what has pictures. */
export function bodyOf(meshes: SkinnedMesh[], palette: Palette, strong: number, renderer: WebGLRenderer, paint: (kind: Kind) => MeshToonMaterial): { bodies: { mesh: SkinnedMesh; bundle: Bundle }[] } {
	const pictures = [...new Set(meshes.map(({ material }) => (material as MeshToonMaterial).map).filter((map): map is Texture => map !== null && !isStrip(map)))];
	const { target, places } = sheetOf(pictures, renderer);
	const bones: Skeleton['bones'] = [];
	const inverses: Matrix4[] = [];
	const jointsOf = new Map<Skeleton, number[]>();
	for (const { skeleton } of meshes)
		if (!jointsOf.has(skeleton))
			jointsOf.set(
				skeleton,
				skeleton.bones.map((bone, i) => {
					const inverse = skeleton.boneInverses[i]!;
					const known = bones.findIndex((b, j) => b === bone && inverses[j]!.equals(inverse));
					return known >= 0 ? known : (inverses.push(inverse), bones.push(bone) - 1);
				})
			);
	const isHoly = meshes.some(({ material }) => (material as MeshToonMaterial).alphaTest > 0);
	const kinds: Record<'strips' | 'pictures', Bundle> = {
		strips: { kind: { key: 'strips', map: palette.map, hasHoles: false, side: FrontSide, isColoured: false, tone: 'resident' }, which: [], pieces: [] },
		pictures: { kind: { key: 'pictures', map: target.texture, hasHoles: isHoly, side: FrontSide, isColoured: false, tone: 'resident' }, which: [], pieces: [] }
	};
	for (const [i, { geometry, material, skeleton }] of meshes.entries()) {
		const { map, color, side } = material as MeshToonMaterial;
		const colour = color.clone().multiplyScalar(1 / strong);
		const place = map && places.get(map);
		const bundle = place ? kinds.pictures : kinds.strips;
		if (side === DoubleSide) bundle.kind.side = DoubleSide;
		if (place && colour.getHex() !== 0xffffff) bundle.kind.isColoured = true;
		bundle.which.push(i);
		bundle.pieces.push({ geometry, source: place ? { place, colour } : { row: palette.row(map, colour) }, matrix: new Matrix4(), joints: jointsOf.get(skeleton)! });
	}
	const skeleton = new Skeleton(bones, inverses);
	const bodies = Object.values(kinds)
		.filter(({ which }) => which.length > 0)
		.map((bundle) => {
			const mesh = new SkinnedMesh(joined(bundle), paint(bundle.kind));
			mesh.bind(skeleton, new Matrix4());
			mesh.frustumCulled = false;
			return { mesh, bundle };
		});
	return { bodies };
}

/** As small as possible, and for the graphics card of the same kind as `batch`: to prepare its programs. */
export function likeBatch(batch: BatchedMesh, material: MeshDepthMaterial): BatchedMesh {
	const one = new BatchedMesh(1, 3, 3, material);
	const shape = new BufferGeometry().setIndex([0, 1, 2]);
	for (const [name, { itemSize, normalized, array }] of Object.entries(batch.geometry.attributes)) shape.setAttribute(name, new BufferAttribute(new (array.constructor as Float32ArrayConstructor)(3 * itemSize), itemSize, normalized));
	one.addInstance(one.addGeometry(shape));
	one.setColorAt(0, WHITE);
	return one;
}
