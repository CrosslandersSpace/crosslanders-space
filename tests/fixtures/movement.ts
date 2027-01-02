import { glb } from '../../src/lib/models/make.ts';
import type { FaceStep } from '../../src/lib/models/acting.ts';

/** One part of an invented movement: the first joint goes from one height to another, in a straight line. */
export type Rise = { name: string; seconds: number; from: number; to: number; face?: Record<string, FaceStep[]> };
export function movement(joints: number, rises: Rise[]): Uint8Array<ArrayBuffer> {
	const data = new Float32Array(rises.flatMap(({ seconds, from, to }) => [0, seconds, 0, from, 0, 0, to, 0]));
	const one = (at: number, count: number) => ({ buffer: 0, byteOffset: at * 4, byteLength: count * 4 });
	return glb(
		{
			asset: { version: '2.0' },
			scene: 0,
			scenes: [{ nodes: Array.from({ length: joints }, (_, i) => i) }],
			nodes: Array.from({ length: joints }, (_, i) => ({ name: `j${i}` })),
			animations: rises.map(({ name, seconds, face }, i) => ({
				name,
				channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }],
				samplers: [{ input: i * 2, output: i * 2 + 1 }],
				extras: { seconds, ...(face && { face }) }
			})),
			accessors: rises.flatMap(({ seconds }, i) => [
				{ bufferView: i * 2, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [seconds] },
				{ bufferView: i * 2 + 1, componentType: 5126, count: 2, type: 'VEC3' }
			]),
			bufferViews: rises.flatMap((_, i) => [one(i * 8, 2), one(i * 8 + 2, 6)]),
			buffers: [{ byteLength: data.byteLength }]
		},
		new Uint8Array(data.buffer)
	);
}
