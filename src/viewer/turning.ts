import { BufferAttribute, BufferGeometry, Group, Mesh, Quaternion, Vector3 } from 'three';
import type { Turning } from '../lib/contracts/assets.ts';
import type { Loaded } from './files.ts';

/** A part that goes round, as `turnTo` says: so many seconds after it began. */
export type Turner = { turnTo: (seconds: number) => void };

/** The triangles that go round, and those that stay, in the order in which they were. */
export function parted(index: ArrayLike<number>, triangles: Turning['parts'][number]['triangles']): { moving: number[]; still: number[] } {
	const [moving, still]: [number[], number[]] = [[], []];
	for (let t = 0; t * 3 + 2 < index.length; t++) (triangles.some(([from, to]) => t >= from && t < to) ? moving : still).push(index[t * 3]!, index[t * 3 + 1]!, index[t * 3 + 2]!);
	return { moving, still };
}

/** Takes the turning parts of a model off its other parts. Once for each model that is loaded. */
export function openTurner({ group, primitives }: Loaded, { axis, at, speed, parts }: Turning): Turner {
	const pivot = new Group();
	pivot.position.set(...at);
	group.add(pivot);
	group.updateMatrixWorld(true);
	for (const { primitive, triangles } of parts) {
		const mesh = primitives.get(primitive);
		if (!mesh?.geometry.index) continue;
		const { geometry } = mesh;
		const { moving, still } = parted(geometry.index!.array, triangles);
		const Kind = geometry.index!.array.constructor as Uint32ArrayConstructor;
		const own = new BufferGeometry();
		for (const [name, one] of Object.entries(geometry.attributes)) own.setAttribute(name, one);
		own.setIndex(new BufferAttribute(new Kind(moving), 1));
		geometry.setIndex(new BufferAttribute(new Kind(still), 1));
		const part = new Mesh(own, mesh.material);
		mesh.parent!.add(part);
		part.position.copy(mesh.position);
		part.quaternion.copy(mesh.quaternion);
		part.scale.copy(mesh.scale);
		part.updateMatrixWorld(true);
		pivot.attach(part);
	}
	const around = new Vector3(...axis).normalize();
	return { turnTo: (seconds) => void pivot.quaternion.copy(new Quaternion().setFromAxisAngle(around, ((seconds * speed) % 1) * 2 * Math.PI)) };
}
