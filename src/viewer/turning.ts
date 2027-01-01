import { BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, Vector3 } from 'three';
import type { Point, Swinging, Turning } from '../lib/contracts/assets.ts';
import type { Loaded } from './files.ts';

/** A part that goes round, as `turnTo` says: so many seconds after it began. */
export type Turner = { turnTo: (seconds: number) => void };

/** The triangles that go round, and those that stay, in the order in which they were. */
export function parted(index: ArrayLike<number>, triangles: Turning['parts'][number]['triangles']): { moving: number[]; still: number[] } {
	const [moving, still]: [number[], number[]] = [[], []];
	for (let t = 0; t * 3 + 2 < index.length; t++) (triangles.some(([from, to]) => t >= from && t < to) ? moving : still).push(index[t * 3]!, index[t * 3 + 1]!, index[t * 3 + 2]!);
	return { moving, still };
}

/** How far something swings at a moment, in parts of a whole turn. It begins in the middle, one of the moments of the game's own clock. */
export function swungAt(seconds: number, { arc, often, uneven = 0 }: Pick<Swinging, 'arc' | 'often' | 'uneven'>): number {
	const wave = seconds * often + Math.PI / 2;
	return arc * Math.cos(wave) + uneven * Math.sin(0.8 * Math.PI * wave);
}
/** A turn about an axis through a point, by parts of a whole turn. */
function about(axis: Point, at: Point, part: number): Matrix4 {
	const turned = new Matrix4().makeRotationAxis(new Vector3(...axis).normalize(), (part % 1) * 2 * Math.PI);
	return new Matrix4().makeTranslation(...at).multiply(turned).multiply(new Matrix4().makeTranslation(-at[0], -at[1], -at[2]));
}

/** Takes the moving parts of a model off its other parts. Once for each model that is loaded. */
export function openTurner({ group, primitives }: Loaded, { axis, at, speed, parts, swing }: Turning): Turner {
	group.updateMatrixWorld(true);
	const holder = () => {
		const own = new Group();
		own.matrixAutoUpdate = false;
		group.add(own);
		return own;
	};
	const [round, toAndFro, both] = [holder(), holder(), holder()];
	for (const primitive of new Set([...parts, ...(swing?.parts ?? [])].map((one) => one.primitive))) {
		const mesh = primitives.get(primitive);
		if (!mesh?.geometry.index) continue;
		const { geometry } = mesh;
		const Kind = geometry.index!.array.constructor as Uint32ArrayConstructor;
		const spansOf = (spans: Turning['parts']) => spans.filter((one) => one.primitive === primitive).flatMap(({ triangles }) => triangles);
		const swinging = swing ? spansOf(swing.parts) : [];
		const turning = spansOf(parts);
		const isIn = (spans: [number, number][], t: number) => spans.some(([from, to]) => t >= from && t < to);
		const shared: [number, number][] = [];
		for (let t = 0; t * 3 < geometry.index!.count; t++) if (isIn(turning, t) && isIn(swinging, t)) shared.push([t, t + 1]);
		const take = (spans: [number, number][], into: Group) => {
			if (spans.length === 0) return;
			const { moving } = parted(geometry.index!.array, spans);
			if (moving.length === 0) return;
			const own = new BufferGeometry();
			for (const [name, one] of Object.entries(geometry.attributes)) own.setAttribute(name, one);
			own.setIndex(new BufferAttribute(new Kind(moving), 1));
			const part = new Mesh(own, mesh.material);
			part.frustumCulled = false;
			mesh.parent!.add(part);
			part.position.copy(mesh.position);
			part.quaternion.copy(mesh.quaternion);
			part.scale.copy(mesh.scale);
			part.updateMatrixWorld(true);
			into.attach(part);
		};
		const without = (spans: [number, number][]) => spans.flatMap(([from, to]) => Array.from({ length: to - from }, (_, i) => from + i).filter((t) => !isIn(shared, t)).map((t): [number, number] => [t, t + 1]));
		take(shared.length > 0 ? without(turning) : turning, round);
		take(shared.length > 0 ? without(swinging) : swinging, toAndFro);
		take(shared, both);
		geometry.setIndex(new BufferAttribute(new Kind(parted(geometry.index!.array, [...turning, ...swinging]).still), 1));
	}
	const place = (into: Group, matrix: Matrix4) => {
		into.matrix.copy(matrix);
		into.matrixWorldNeedsUpdate = true;
	};
	return {
		turnTo(seconds) {
			const turned = about(axis, at, seconds * speed);
			place(round, turned);
			if (!swing) return;
			const swung = about(swing.axis, swing.at, swungAt(seconds, swing));
			place(toAndFro, swung);
			place(both, swing.inside ? turned.clone().multiply(swung) : swung.clone().multiply(turned));
		}
	};
}
