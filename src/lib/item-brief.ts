import type { ClaimState } from './contracts/systems.ts';
import type { ItemKind } from './contracts/web.ts';
import { factTitle, holdersOf, type Fact, type FactKey, type ItemFactsPage, type Offer, type Piece } from './item-facts.ts';
import { PLACED, WORN } from './messages-screen.ts';
import type { Messages } from './messages.ts';

/** Which facts of an item come first, on its page and on its card on the front page. */
const startsWith = (...starts: string[]) => (f: Fact) => starts.some((s) => f.key.startsWith(s));
export const isWay = startsWith('opened-by', 'way-', 'more-sources', 'system-house');
export const isUse = startsWith('use-', 'system-building', 'system-offering', 'system-harvestSource');

export const isKnown = (offer: Offer) => offer.via.state === 'resolved' || holdersOf(offer).length > 0 || offer.level !== null || !!offer.costs?.length;
/** What is not known of a way is behind its mark. If nothing else is known of one, that stands there once. */
export const shownOf = ({ short, mark }: Fact) => {
	const any = short.some((p) => p.kind === 'offer' && isKnown(p.offer));
	return short.filter((p, i) => p.kind !== 'offer' || isKnown(p.offer) || (any ? !mark : i === 0));
};
export const briefTitle = (key: FactKey, m: Messages) => (key === 'way-none' ? m.acquisition : factTitle(key, m));

/** One of the few lines beside the name. `words`: in place of values. `tab`: where all of it stands. */
export type FirstFact = { key: string; title: string; pieces: Piece[]; words?: string; mark: ClaimState | null; tab: 'get' | 'use' | 'place' };
const isShown = (p: Piece) => p.kind !== 'open' && (p.kind !== 'offer' || isKnown(p.offer));
/** One offer is enough here, the others are counted. */
const oneOffer = (fact: Fact): Piece[] => {
	const known = fact.short.filter(isShown);
	const offers = known.filter((p) => p.kind === 'offer');
	if (offers.length < 2) return known;
	const more = known.reduce((n, p) => n + (p.kind === 'more' ? p.count : 0), offers.length - 1);
	return [offers[0]!, ...known.filter((p) => p.kind !== 'offer' && p.kind !== 'more'), { kind: 'more', count: more }];
};
/** What a doubt of a missing value would be is said in the tab of the details. */
const markOf = ({ mark }: Fact) => mark?.state ?? null;

/** How to get it, what that takes and what it is for: at most three lines. */
export function firstFacts({ first, second }: ItemFactsPage, kind: ItemKind | null | undefined, m: Messages): FirstFact[] {
	const all = [...first, ...second].filter((f) => f.short.length > 0);
	const ways = all.filter(isWay);
	const known = ways.filter((f) => f.short.some(isShown));
	const needs = all.filter((f) => f.key === 'system-building' && f.short.some(isShown));
	const lines = [...known, ...needs].slice(0, 2).map((f): FirstFact => ({ key: f.key, title: briefTitle(f.key, m), pieces: oneOffer(f), mark: markOf(f), tab: 'get' }));
	if (lines.length === 0) {
		const named = ways.filter((f) => f.key !== 'way-none').map((f) => briefTitle(f.key, m));
		lines.push({ key: 'none', title: m.acquisition, pieces: [], words: named.length > 0 ? m.screen.onlyKind([...new Set(named)].join(m.search.between)) : m.screen.noWay, mark: null, tab: 'get' });
	}
	const pick = (keys: string[]) => all.filter((f) => keys.includes(f.key) && f.short.some(isShown));
	const placed = pick(['system-placement', 'system-footprint', 'system-dye']);
	const isPlaced = placed.some((f) => f.key !== 'system-dye');
	const uses = all.filter((f) => isUse(f) && f.key !== 'system-building' && f.short.some(isShown));
	const last = isPlaced && (kind ? PLACED.includes(kind) : uses.length === 0) ? placed : uses.length > 0 ? uses.slice(0, 1) : placed.length > 0 ? placed : pick(['class-food', 'class-resource_family', 'class-clothing_part', 'class-series', 'class-tier']).slice(0, 1);
	if (last.length === 0) return lines;
	const marks = last.map(markOf);
	return [
		...lines,
		last === placed
			? { key: 'place', title: kind && WORN.includes(kind) ? m.screen.tabs.wear : m.screen.tabs.place, pieces: placed.flatMap((f) => f.short.filter(isShown)), mark: marks.find((s) => s === 'conflict') ?? marks.find((s) => s === 'candidate') ?? null, tab: 'place' }
			: { key: last[0]!.key, title: briefTitle(last[0]!.key, m), pieces: last[0]!.short.filter(isShown).filter((p, i) => p.kind === 'more' || i < 3), mark: marks[0]!, tab: 'use' }
	];
}
