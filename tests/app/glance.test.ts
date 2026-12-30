import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { heightIn, HOST, inGarden, LAID, type PlanId, PLANS, type Resident } from '../../src/lib/waystation/garden.ts';
import type { HostedId } from '../../src/lib/waystation/places.ts';
import { SHAPE, standFor, viewOf } from '../../src/lib/waystation/views.ts';
import { glancesOf, UNDER_HAT } from '../../src/waystation/glance.ts';

const PLACE = Object.fromEntries(Object.entries(HOST).map(([id, name]) => [name, id])) as Record<Resident, HostedId>;
const standsIn = (plan: PlanId) =>
	Object.fromEntries(
		Object.entries(PLACE).map(([name, id]) => {
			const { x, z, up = 0 } = inGarden(plan, id, LAID[id].host);
			return [name, new Vector3(x, heightIn(plan)(x, z) + up, z)];
		})
	) as Record<Resident, Vector3>;
/** In degrees above the horizon, from the eyes of somebody. */
const upTo = (plan: PlanId, name: Resident, stands: Record<Resident, Vector3>, to: Vector3) => {
	const id = PLACE[name];
	const eyes = stands[name].clone();
	eyes.y += LAID[id].eyes * PLANS[plan].places[id].size;
	return (Math.atan2(to.y - eyes.y, Math.hypot(to.x - eyes.x, to.z - eyes.z)) * 180) / Math.PI;
};

describe.each(['wide', 'high'] as const)('what the residents look at in the %s garden', (plan) => {
	const stands = standsIn(plan);
	const visitor = new Vector3(...standFor(viewOf(plan, 'home'), SHAPE[plan]));

	it('keeps the face under the wide hat as high as towards the visitor, who looks from above', () => {
		const glances = glancesOf(UNDER_HAT, stands, visitor);
		expect(glances.length).toBeGreaterThan(0);
		const wanted = upTo(plan, UNDER_HAT, stands, visitor);
		for (const to of glances) expect(Math.abs(upTo(plan, UNDER_HAT, stands, to) - wanted)).toBeLessThan(10);
		// What is really there is far lower: with that the hat was all one saw.
		for (const to of glancesOf(UNDER_HAT, stands, null)) expect(upTo(plan, UNDER_HAT, stands, to)).toBeLessThan(wanted - 25);
	});

	it('lets nobody look at their own feet', () => {
		for (const [name, stand] of Object.entries(stands) as [Resident, Vector3][]) for (const to of glancesOf(name, stands, null)) expect(Math.hypot(to.x - stand.x, to.z - stand.z), name).toBeGreaterThan(1);
	});

	it('only turns that head: it looks in the direction of the same things', () => {
		const from = stands[UNDER_HAT];
		const way = (to: Vector3) => Math.atan2(to.x - from.x, to.z - from.z);
		const seen = glancesOf(UNDER_HAT, stands, visitor).map(way);
		for (const [i, to] of glancesOf(UNDER_HAT, stands, null).entries()) expect(seen[i]).toBeCloseTo(way(to), 6);
	});

	it('lets everybody else look at what is there', () => {
		for (const name of Object.keys(stands) as Resident[]) if (name !== UNDER_HAT) expect(glancesOf(name, stands, visitor)).toEqual(glancesOf(name, stands, null));
	});
});
