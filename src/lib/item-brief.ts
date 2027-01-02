import type { ClaimState } from './contracts/systems.ts';
import type { ItemKind, Target } from './contracts/web.ts';
import { countSame } from './display.ts';
import { factTitle, holdersOf, type Fact, type FactKey, type ItemFactsPage, type Offer, type Piece } from './item-facts.ts';
import { PLACED, WORN } from './messages-screen.ts';
import type { Messages } from './messages.ts';
import type { ItemPage } from './server/read-model/read.ts';

/** Which facts of an item come first, on its page and on its card on the front page. */
const startsWith = (...starts: string[]) => (f: Fact) => starts.some((s) => f.key.startsWith(s));
const isWay = startsWith('opened-by', 'way-', 'more-sources', 'system-house');
const isUse = startsWith('use-', 'system-building', 'system-offering', 'system-harvestSource');

export const isKnown = (offer: Offer) => offer.via.state === 'resolved' || holdersOf(offer).length > 0 || offer.level !== null || !!offer.costs?.length;
/** What is not known of a way is behind its mark. If nothing else is known of one, that stands there once. */
export const shownOf = ({ short, mark }: Fact) => {
	const any = short.some((p) => p.kind === 'offer' && isKnown(p.offer));
	return short.filter((p, i) => p.kind !== 'offer' || isKnown(p.offer) || (any ? !mark : i === 0));
};
const briefTitle = (key: FactKey, m: Messages) => (key === 'way-none' ? m.acquisition : factTitle(key, m));

/** One of the few lines beside the name. `words`: in place of values. `tab`: where all of it stands. */
export type FirstFact = { key: string; title: string; pieces: Piece[]; words?: string; mark: ClaimState | null; tab: 'get' | 'use' | 'place'; /** The words lead to this list on the page of the thing. */ list?: string };
/** A thing without a record tells nothing here. That there is one stands among all the ways. */
const isShown = (p: Piece) => p.kind !== 'open' && (p.kind !== 'offer' || isKnown(p.offer)) && (p.kind !== 'thing' || p.target.state !== 'unresolved');
/** Only sets that are sold have it. The files do not say for what. */
const isSet = (r: Pick<Offer, 'holders'>) => holdersOf(r).length > 0 && holdersOf(r).every((h) => h.kind === 'bundle');
type Row = NonNullable<Fact['long']['acquisition']>[number]['rows'][number];
/** What the record says of a way: the offers of the thing itself, and those of its recipe, which are no way to the thing. */
const offersOf = (fact: Fact) => {
	const rows = (fact.long.acquisition ?? []).flatMap((g) => g.rows);
	// What only a set holds comes after what the world gives, and what gives something of a group after what surely gives the thing.
	const saysWhere = (r: Row) => (isSet(r) ? 1 : r.via.state === 'resolved' || holdersOf(r).length > 0 ? 0 : 2);
	const known = countSame(rows.filter(isKnown)).map(({ one }) => one).sort((a, b) => saysWhere(a) - saysWhere(b) || Number(a.match === 'tags') - Number(b.match === 'tags'));
	return { own: known.filter((r) => !r.gives), recipe: known.filter((r) => r.gives), hidden: (fact.count ?? rows.length) - rows.length };
};
/** Two ways can be compared at once. Of more there is one here, and the others are counted. */
const few = (offers: Offer[], hidden: number): Piece[] => {
	const shown = offers.length === 2 && hidden === 0 ? offers : offers.slice(0, 1);
	const more = offers.length + hidden - shown.length;
	return [...shown.map((offer): Piece => ({ kind: 'offer', offer })), ...(more > 0 ? [{ kind: 'more', count: more } as const] : [])];
};
const waysOf = (fact: Fact): { recipe: boolean; pieces: Piece[] } => {
	if (!fact.long.acquisition) return { recipe: false, pieces: fact.short.filter(isShown) };
	const { own, recipe, hidden } = offersOf(fact);
	return own.length > 0 ? { recipe: false, pieces: few(own, hidden) } : { recipe: true, pieces: few(recipe, hidden) };
};
/** What a doubt of a missing value would be is said in the tab of the details. */
const markOf = ({ mark }: Fact) => mark?.state ?? null;

/** So many quests give the same thing that one of them says nothing. */
const MANY = 8;
/** What one does for it in the world. That comes before what it can be made of or bought for. */
const gatheringLine = ({ gathering }: Pick<ItemFactsPage, 'gathering'>, m: Messages): FirstFact[] =>
	gathering ? [{ key: 'gathering', title: m.acquisition, pieces: [], words: m.screen.onlyKind(m.screen.gathering[gathering]), mark: null, tab: 'get' }] : [];

/**
 * The ways on a small card, three at most: first the kind of way that there is most of, sets last. Which ways can be used again
 * is not known: of the quests the files say it only as a guess, and of a few.
 */
export function cardWays(facts: ItemFactsPage, kind: ItemKind | null | undefined, m: Messages): FirstFact[] {
	const all = [...facts.first, ...facts.second].filter((f) => f.short.length > 0 && (isWay(f) || f.key === 'system-building') && f.short.some(isShown));
	const lines = all.map((f) => {
		const rows = (f.long.acquisition ?? []).flatMap((g) => g.rows).filter(isKnown);
		const { recipe, pieces } = waysOf(f);
		const many = f.key === 'way-quest_reward' && (f.count ?? 0) > MANY;
		return {
			rank: recipe ? 2 : rows.length > 0 && rows.every(isSet) ? 3 : f.key === 'opened-by' ? 1 : 0,
			count: f.count ?? 1,
			line: { key: f.key, title: recipe ? m.item.recipe : briefTitle(f.key, m), pieces: many ? [] : pieces, ...(many && { words: m.screen.manyQuests(f.count!), list: f.long.acquisition![0]!.key }), mark: markOf(f), tab: 'get' } satisfies FirstFact
		};
	});
	const gathered = gatheringLine(facts, m);
	if (lines.length > 0) return [...gathered, ...lines.sort((a, b) => a.rank - b.rank || b.count - a.count).map((l) => l.line)].slice(0, 3);
	return firstFacts(facts, kind, m).filter((f) => f.tab === 'get');
}

/** How to get it, what that takes and what it is for: at most three lines. */
export function firstFacts({ first, second, gathering }: ItemFactsPage, kind: ItemKind | null | undefined, m: Messages): FirstFact[] {
	const all = [...first, ...second].filter((f) => f.short.length > 0);
	const ways = all.filter(isWay);
	const known = ways.filter((f) => f.short.some(isShown));
	const needs = all.filter((f) => f.key === 'system-building' && f.short.some(isShown));
	const got = known.map((f) => ({ f, ...waysOf(f) }));
	const gathered = gatheringLine({ gathering }, m);
	const lines = [...got.filter((g) => !g.recipe), ...needs.map((f) => ({ f, recipe: false, pieces: f.short.filter(isShown) })), ...got.filter((g) => g.recipe)]
		.slice(0, 2 - gathered.length)
		.map(({ f, recipe, pieces }): FirstFact => ({ key: f.key, title: recipe ? m.item.recipe : briefTitle(f.key, m), pieces, mark: markOf(f), tab: 'get' }));
	lines.unshift(...gathered);
	// What has to be unlocked first does not say how to get it.
	if (lines.every((l) => l.key === 'opened-by')) {
		const kinds = ways.filter((f) => !['way-none', 'opened-by'].includes(f.key));
		// Of a table of rewards that nothing names, "reward" would tell a player something that nobody knows.
		const named = kinds.filter((f) => f.key !== 'way-reward_table' && f.key !== 'more-sources').map((f) => briefTitle(f.key, m));
		lines.unshift({ key: 'none', title: m.acquisition, pieces: [], words: named.length > 0 ? m.screen.onlyKind([...new Set(named)].join(m.search.between)) : kinds.length > 0 ? m.screen.whereOpen : m.screen.noWay, mark: null, tab: 'get' });
	}
	const pick = (keys: string[]) => all.filter((f) => keys.includes(f.key) && f.short.some(isShown));
	// The tags of a dye itself say nothing of a place.
	const placed = pick(['system-placement', 'system-footprint', 'system-dye']).filter((f) => f.key !== 'system-dye' || f.short.some((p) => p.kind === 'dyed'));
	const isPlaced = placed.some((f) => f.key !== 'system-dye');
	const uses = all.filter((f) => isUse(f) && f.key !== 'system-building' && f.short.some(isShown));
	// What it belongs to is said by the tags below the name, and not here again.
	const last = isPlaced && (kind ? PLACED.includes(kind) : uses.length === 0) ? placed : uses.length > 0 ? uses.slice(0, 1) : placed;
	if (last.length === 0) return lines;
	const marks = last.map(markOf);
	return [
		...lines,
		last === placed
			? { key: 'place', title: kind && WORN.includes(kind) ? m.screen.tabs.wear : m.screen.tabs.place, pieces: placed.flatMap((f) => f.short.filter(isShown)), mark: marks.find((s) => s === 'conflict') ?? marks.find((s) => s === 'candidate') ?? null, tab: 'place' }
			: { key: last[0]!.key, title: briefTitle(last[0]!.key, m), pieces: last[0]!.short.filter(isShown).filter((p, i) => p.kind === 'more' || i < 3), mark: marks[0]!, tab: 'use' }
	];
}

/** What it costs: to buy it, and otherwise to make it. It has a place of its own at the foot of the card. */
export const priceIn = (lines: FirstFact[], m: Messages): FirstFact | null => lines.find((l) => l.key === 'way-buy' && l.title !== m.item.recipe && l.pieces.length > 0) ?? lines.find((l) => l.key === 'way-craft' && l.pieces.length > 0) ?? null;

/** What it takes to make it is known, and nothing that says where one learns that: no recipe, and nothing that opens it. A shop that sells it is a way without that. */
export const isMadeOnly = ({ acquisition, openedBy, moreSources }: Pick<ItemPage, 'acquisition' | 'openedBy' | 'moreSources'>): boolean => {
	const rows = acquisition.flatMap((g) => g.rows.filter(isKnown).map((row) => ({ kind: g.kind, row })));
	return rows.length > 0 && rows.every(({ kind, row }) => kind === 'craft' && !row.gives && row.via.state !== 'resolved' && holdersOf(row).length === 0) && !openedBy?.length && !moreSources?.some((c) => c.value);
};

/** Whether the lines beside the name say all of an offer already. What fits a condition, and where the recipe is, stands only in the tab. */
export const saidFirst = (lines: FirstFact[]) => {
	const said = new Set(lines.flatMap((l) => l.pieces.flatMap((p) => (p.kind === 'offer' ? [JSON.stringify(p.offer)] : []))));
	return (offer: Offer) =>
		said.has(JSON.stringify(offer)) && offer.match !== 'tags' && !(offer.via.state === 'resolved' && offer.via.ref.type === 'recipe') && (offer.costs ?? []).every((c) => c.kind === 'target' && !c.conditional && !c.tags?.length);
};

const isSame = (a: Target, b: Target) => JSON.stringify(a) === JSON.stringify(b);
/** The ways of a mount or an emote are all in the list of ways too. */
export const hasAllWays = ({ systems, acquisition }: Pick<ItemPage, 'systems' | 'acquisition'>): boolean =>
	[...(systems?.mount ?? []), ...(systems?.emote ?? [])]
		.flatMap((g) => g.acquisition ?? [])
		.every(({ value }) => (value ? value.every((w) => acquisition.some((g) => g.kind === w.method && g.rows.some((a) => isSame(a.via, w.via) && a.level === w.level))) : acquisition.length === 0));
/** An offering has the preferences that the list of gifts has: they are said once, there. The address of that list on the page. */
export function giftsWith({ systems, uses }: Pick<ItemPage, 'systems' | 'uses'>): string | null {
	if (systems?.offering?.length !== 1) return null;
	const { suitability } = systems.offering[0]!;
	const gifts = uses.find((g) => g.kind === 'gift');
	if (suitability?.state !== 'confirmed_source' || suitability.reasons.length > 0 || !gifts || gifts.total > gifts.rows.length) return null;
	if (gifts.rows.some((u) => u.match === 'tags')) return null;
	const keysOf = (rows: { of: Target; preference: string }[]) => [...new Set(rows.map((r) => JSON.stringify([r.of, r.preference])))].sort().join();
	const offered = suitability.value.preferences.flatMap((p) => p.preferences.map((preference) => ({ of: p.recipient, preference })));
	return keysOf(offered) === keysOf(gifts.rows.map((u) => ({ of: u.target, preference: u.preference }))) ? `#${gifts.key}` : null;
}
