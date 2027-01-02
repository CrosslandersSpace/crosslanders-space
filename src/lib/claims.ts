import { ITEM_SYSTEMS, type Claim, type ClaimReason, type ClaimState, type Gained, type ItemSystems, type Resource } from './contracts/systems.ts';

import type { Messages } from './messages.ts';

export type Sureness = { state: ClaimState; reasons: ClaimReason[] };

/** Its reasons in words. Several of them can say the same. */
export const reasonWords = ({ reasons }: Pick<Sureness, 'reasons'>, m: Messages['systems']): string[] => [...new Set(reasons.map((r) => m.reason[r]))];

/** How sure a value is, as sentences. What was simply read from the game files has none: a page says that once. */
export function claimWords(claim: Sureness, { systems: m }: Pick<Messages, 'systems'>, inline = false): string {
	if (claim.state === 'confirmed_source' && claim.reasons.length === 0) return '';
	const reasons = reasonWords(claim, m);
	// The reason tells what is missing, so the general sentence would say it twice.
	if (claim.state === 'not_observed' && reasons.length > 0) return [...reasons, m.notNone].join(m.space);
	const state = inline && claim.state === 'not_observed' ? m.notStated : m.state[claim.state];
	return [...new Set([state, ...reasons])].filter((w) => w !== '').join(m.space);
}

/** The one word beside a value that is not proven. Of what has no value nothing is said there. */
export const doubtMark = (state: ClaimState, { about }: Pick<Messages, 'about'>): string => (state === 'candidate' ? about.perhaps : state === 'conflict' ? about.differs : '');

export const sameSureness = (a: Sureness, b: Sureness) =>
	a.state === b.state && a.reasons.join() === b.reasons.join();

/**
 * What a list says once above its rows, which then need only a short mark. A mark names the state
 * alone, so a state that has several explanations in the list is not said once: those rows say it all.
 */
export function legendOf(claims: (Sureness | null | undefined)[]): Sureness[] {
	const byState = new Map<ClaimState, Sureness[]>();
	for (const claim of claims)
		if (claim && claim.state !== 'confirmed_source') byState.set(claim.state, [...(byState.get(claim.state) ?? []), claim]);
	return [...byState.values()]
		.filter((all) => all.length > 1 && all.every((c) => sameSureness(c, all[0]!)))
		.map((all) => ({ state: all[0]!.state, reasons: all[0]!.reasons }));
}

/**
 * One resource that the game files have once for each rarity, as one with several rarities. Anything
 * else that differs, or a rarity that is not simply read, keeps the variants apart.
 */
export function mergeRarities(resource: Resource): { resource: Resource; merged: boolean } {
	const [first] = resource;
	const rest = (r: Resource[number]) => JSON.stringify([r.classes, r.season]);
	if (
		resource.length < 2 ||
		!resource.every((r) => r.rarity?.state === 'confirmed_source' && r.rarity.reasons.length === 0 && rest(r) === rest(first!))
	)
		return { resource, merged: false };
	const rarity: Claim<NonNullable<NonNullable<Resource[number]['rarity']>['value']>> = {
		state: 'confirmed_source',
		value: resource.flatMap((r) => r.rarity!.value ?? []),
		reasons: []
	};
	return { resource: [{ ...first!, settings: 1, rarity }], merged: true };
}

type System = (typeof ITEM_SYSTEMS)[number];
/** The parts of a page about the systems of an item. Placement and cells without a value for one reason are said together. */
export function systemParts(systems: ItemSystems): { system: System; titles: System[] }[] {
	const { placement, footprint } = systems;
	const together = !!placement && !!footprint && !placement.value && !footprint.value && sameSureness(placement, footprint);
	return ITEM_SYSTEMS.filter((s) => systems[s] !== undefined && !(together && s === 'footprint')).map((system) => ({
		system,
		titles: together && system === 'placement' ? [system, 'footprint'] : [system]
	}));
}

/** A list of emotes leaves out the line about how to get one if `said` has told all of it. */
export const saysNoWay = ({ acquisition }: Gained, said: Sureness[]) =>
	!!acquisition && !acquisition.value && acquisition.state === 'not_observed' && said.some((s) => sameSureness(s, acquisition));
