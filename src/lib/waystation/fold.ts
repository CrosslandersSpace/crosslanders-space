/** The words of a model file (glTF) that are needed to find its numbers. */
type Accessor = { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string; sparse?: unknown };
export type ModelWords = {
	bufferViews?: { byteOffset?: number; byteLength: number; byteStride?: number }[];
	accessors?: Accessor[];
	meshes?: { primitives: { indices?: number }[] }[];
};

const GLB = 0x46546c67;
/** A binary model in its parts, which share its bytes: `head` is all until the numbers, `body` the numbers. Null: something else, or one without numbers. */
export function partsOf(file: Uint8Array): { head: Uint8Array; body: Uint8Array; model: ModelWords } | null {
	const words = new DataView(file.buffer, file.byteOffset, file.byteLength);
	if (file.length < 28 || words.getUint32(0, true) !== GLB) return null;
	const long = words.getUint32(12, true);
	const start = 28 + long;
	if (file.length < start) return null;
	return { head: file.subarray(0, start), body: file.subarray(start), model: JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + long))) as ModelWords };
}

const WIDTHS: Record<number, 1 | 2 | 4> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const COUNTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const LISTS = { 1: Int8Array, 2: Int16Array, 4: Int32Array };

/** The lists of numbers in it that nothing else lies between or over. */
function* listsOf({ accessors = [], bufferViews = [], meshes = [] }: ModelWords) {
	const corners = new Set(meshes.flatMap((m) => m.primitives.map((p) => p.indices)));
	const uses = new Map<number, number>();
	for (const { bufferView } of accessors) if (bufferView !== undefined) uses.set(bufferView, (uses.get(bufferView) ?? 0) + 1);
	for (const [i, { bufferView, byteOffset = 0, componentType, count, type, sparse }] of accessors.entries()) {
		const view = bufferView === undefined ? undefined : bufferViews[bufferView];
		const width = WIDTHS[componentType];
		if (!view || !width || uses.get(bufferView!) !== 1 || byteOffset || sparse) continue;
		const stride = view.byteStride ?? width * COUNTS[type]!;
		if (stride % width || count * stride > view.byteLength) continue;
		yield { view: bufferView!, at: view.byteOffset ?? 0, width, count, wide: stride / width, isCorners: corners.has(i) && stride === width };
	}
}
type List = ReturnType<typeof listsOf> extends Generator<infer T> ? T : never;

/** As numbers with a sign. They are a copy, since the bytes can start anywhere. */
const read = (body: Uint8Array, { at, width, count, wide }: List) => new LISTS[width](body.slice(at, at + width * count * wide).buffer);

const divisor = (a: number, b: number): number => (b ? divisor(b, a % b) : a);
/** All that such a number can hold is used, so that a difference that is too large comes back too. */
const cutTo = { 1: (n: number) => (n << 24) >> 24, 2: (n: number) => (n << 16) >> 16, 4: (n: number) => n | 0 };

/**
 * In its place: each number becomes the difference to the one before it, divided by the step that all the differences of
 * its list share, and their lower and higher bytes stand apart. The corners of triangles become how far each point lies
 * behind the newest one. Gives the steps that are not 1, by the list.
 */
export function fold(model: ModelWords, body: Uint8Array): Record<string, number> {
	const steps: Record<string, number> = {};
	for (const list of listsOf(model)) {
		const { view, width, count, wide, isCorners } = list;
		const numbers = read(body, list);
		const cut = cutTo[width];
		const folded = new Int32Array(numbers.length);
		if (isCorners) {
			let next = 0;
			for (let i = 0; i < count; i++) {
				const n = numbers[i]!;
				folded[i] = cut(next - n);
				if (n === cut(next)) next++;
			}
		} else {
			let step = 0;
			for (let j = 0; j < wide; j++)
				for (let i = 0; i < count; i++) {
					const change = cut(numbers[i * wide + j]! - (i ? numbers[(i - 1) * wide + j]! : 0));
					folded[j * count + i] = change;
					if (step !== 1) step = divisor(step, Math.abs(change));
				}
			if (step > 1) steps[view] = step;
			else step = 1;
			for (let i = 0; i < folded.length; i++) {
				const change = folded[i]! / step;
				folded[i] = (change << 1) ^ (change >> 31);
			}
		}
		const [first, all] = [list.at, folded.length];
		for (let k = 0; k < width; k++) for (let i = 0; i < all; i++) body[first + k * all + i] = folded[i]! >> (8 * k);
	}
	return steps;
}

export function unfold(model: ModelWords, body: Uint8Array, steps: Record<string, number>): void {
	for (const list of listsOf(model)) {
		const { view, at, width, count, wide, isCorners } = list;
		const all = count * wide;
		const numbers = new LISTS[width](all);
		const folded = new Int32Array(all);
		for (let k = 0, from = at; k < width; k++) for (let i = 0; i < all; i++) folded[i]! |= body[from++]! << (8 * k);
		if (isCorners) {
			const most = width === 4 ? -1 : 2 ** (8 * width) - 1;
			let next = 0;
			for (let i = 0; i < all; i++) {
				const n = (next - folded[i]!) & most;
				numbers[i] = n;
				if (n === next) next++;
			}
		} else {
			const step = steps[view] ?? 1;
			let from = 0;
			for (let j = 0; j < wide; j++) {
				let last = 0;
				for (let i = j; i < all; i += wide) {
					const n = folded[from++]!;
					last = (last + ((n >>> 1) ^ -(n & 1)) * step) | 0;
					numbers[i] = last;
				}
			}
		}
		body.set(new Uint8Array(numbers.buffer), at);
	}
}
