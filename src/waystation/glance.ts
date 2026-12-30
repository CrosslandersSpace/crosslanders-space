import { Vector3 } from 'three';
import type { Resident } from '../lib/waystation/garden.ts';

/** Under a wide hat. From above, nothing of this face is seen as soon as it looks at something near. */
export const UNDER_HAT: Resident = 'clothingbear';
/** The fire, as high as one looks at it, and the height of the heads. */
const FIRE = new Vector3(0, 1.4, 0);
const HEADS = 1.5;

/**
 * What somebody can look at now and then: the fire, and whoever stands near. `visitor`: from where the garden is seen, or
 * null while somebody is spoken to. A head under a wide hat only turns, and stays as high as towards the visitor.
 */
export function glancesOf(name: Resident, stands: Record<Resident, Vector3>, visitor: Vector3 | null): Vector3[] {
	const from = stands[name];
	const flat = (to: Vector3) => Math.hypot(to.x - from.x, to.z - from.z);
	const others = Object.entries(stands).filter(([who]) => who !== name);
	const near = [FIRE, ...others.map(([, stand]) => stand.clone().setY(HEADS))].filter((to) => to.distanceTo(from) > 1 && to.distanceTo(from) < 9);
	if (name !== UNDER_HAT || !visitor) return near;
	return near.map((to) => to.clone().setY(from.y + ((visitor.y - from.y) * flat(to)) / flat(visitor)));
}
