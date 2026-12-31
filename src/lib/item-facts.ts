import { claimWords, type Sureness } from './claims.ts';
import { LISTED_BY_CLIENT, linkSureness, NAMES_NOTHING, type ItemLink, type LinkKind } from './contracts/item-links.ts';
import { hasNameGap } from './contracts/name-gap.ts';
import type { SeenFact, SeenWhat } from './contracts/seen.ts';
import type { ClaimState, Gained, ItemSystems, Surface, Way } from './contracts/systems.ts';
import type { Acquisition, AcquisitionMethod, Gathering, Holder, ItemKind, LabelRef, Preference, Quantity, Slot, Target, WebItem, WithheldTexts } from './contracts/web.ts';
import { countSame, quantityText, slotText } from './display.ts';
import { aboutField, hasGaps } from './gaps.ts';
import { systemNotes, type Say } from './item-notes.ts';
import type { Messages } from './messages.ts';
import { spoken } from './hints.ts';
import type { PageContext } from './page-context.ts';
import { isOfSystem, seenAt } from './seen.ts';
import type { ItemPage } from './server/read-model/read.ts';

/**
 * The page of an item as data, in the order of what a reader came for, for any look. `first`: seen at once. `second`:
 * open below it. `folded`: behind its title and `count`. How sure all of it is stands once, in `certainty`.
 */
export type ItemFactsPage = { first: Fact[]; second: Fact[]; folded: Fact[]; certainty: Line[]; gathering?: Gathering };
type Place = 'first' | 'second' | 'folded';

export type Shown = ItemPage & WithheldTexts;
export type ClassKind = Shown['classification'][number]['kind'];
type UseKind = ItemPage['uses'][number]['kind'];
export type System = Exclude<keyof ItemSystems, 'seenOn' | 'seenAs'>;
export type FactKey =
	| `class-${ClassKind}`
	| `way-${AcquisitionMethod | 'gained' | 'none'}`
	| `use-${UseKind}`
	| `more-${'sources' | 'uses'}`
	| `system-${System}`
	| 'opened-by'
	| 'classes'
	| 'description'
	| 'how-to-use'
	| 'inspect'
	| 'limit'
	| 'sell'
	| 'trade'
	| 'cooperation'
	| 'named'
	| 'song'
	| 'prefers'
	| 'other';

export type Offer = Pick<Acquisition, 'via' | 'level' | 'quantity' | 'costs' | 'holders' | 'gives'> & Partial<Pick<Acquisition, 'match'>>;
/**
 * A price for any shop that nobody is known to ask: nearly every thing for a quest has one, mostly 1, and so has every
 * thing of a kind that no shop is known to sell. It is no way to get the thing, on no screen. Among the doubts is that
 * the files have it.
 */
export const isStandIn = ({ anyShop, noShopOfKind }: Pick<Acquisition, 'anyShop' | 'noShopOfKind'>, kind: ItemKind | null | undefined): boolean => anyShop === true && (kind === 'quest' || noShopOfKind === true);
/** By these a thing can be had, for the filters and the lists: no price that nobody asks, and none that buys only its recipe. */
export const methodsOf = ({ acquisition, kind }: Pick<WebItem, 'acquisition' | 'kind'>): Acquisition['method'][] => [
	...new Set(acquisition.filter((a) => a.gives !== 'recipe' && !isStandIn(a, kind)).map((a) => a.method))
];
/** Who has the thing in a list of rewards, each once: a quest can have it at several steps. */
export const holdersOf = ({ holders = [] }: Pick<Acquisition, 'holders'>): Holder[] => [
	...new Map(holders.filter((h) => h.target.state === 'resolved').map(({ kind, target }) => [JSON.stringify([kind, target]), { kind, target }])).values()
];
/** What the rows of a way leave open, each once. */
export const openOf = (rows: Pick<Acquisition, 'holders' | 'gives' | 'anyShop' | 'shopReason' | 'countedInClient'>[], m: Messages): string[] => [
	...(rows.some((r) => r.gives === 'recipe') ? [m.item.forRecipeOpen] : []),
	...(rows.some((r) => r.anyShop) ? [m.item.anyShop] : []),
	...(rows.some((r) => r.shopReason === 'shop_without_record') ? [m.item.shopNotFound] : []),
	...[...new Set(rows.flatMap((r) => r.countedInClient ?? []))].map(m.item.countedInClient),
	...(rows.some((r) => holdersOf(r).length > 0) ? [m.item.holderOpen] : [])
];

/** What the screen shows of a fact: things with pictures, numbers and signs, and no sentence. */
export type Piece =
	/** One way to get it, with all that the record says of it. `costs` null: none are stated. */
	| { kind: 'offer'; offer: Offer }
	| { kind: 'slot'; slot: Slot }
	| { kind: 'thing'; target: Target; quantity: Quantity | null; preference: Preference | null }
	| { kind: 'label'; label: LabelRef }
	| { kind: 'cells'; depth: number; width: number; height: number }
	| { kind: 'surface'; surface: Surface }
	| { kind: 'level'; level: number }
	| { kind: 'number'; value: number }
	/** Another way or use, of which only the kind can be shown. */
	| { kind: 'link'; link: LinkKind; level?: number; list?: ItemLink['list'] }
	/** It takes dyes. */
	| { kind: 'dyed' }
	| { kind: 'trade'; allowed: boolean }
	/** So many entries more than those before it. */
	| { kind: 'more'; count: number }
	/** The value is not known, and nothing else stands in its place. */
	| { kind: 'open' };

export type Fact = {
	key: FactKey;
	/** Empty: only its long form says anything, such as a text. */
	short: Piece[];
	/** All that the record says about it: the same fields as in the record, so that the parts of a page can show it. */
	long: Partial<Shown>;
	/** Of all entries, also those on other pages of a list. */
	count: number | null;
	/** Beside the short form, if that is not proven: it leads to the line that says why. */
	mark: { state: ClaimState; line: string } | null;
};
/** `about`: the facts that it is about. None: all of the page. `seen`: what somebody saw in the game, which has links in it. */
export type Line = { id: string; about: FactKey[]; state: ClaimState | null } & ({ words: string } | { seen: SeenFact });

/** What a page shows of a list before "more". */
const SHOWN = 3;
const SHOWN_THINGS = 6;
/** The states that a reader must not miss, the most important one first. */
const MARKED: readonly ClaimState[] = ['conflict', 'unknown', 'not_observed', 'candidate'];
/** These tell what a thing is; the others only sort it. */
const FIRST_CLASSES: readonly ClassKind[] = ['clothing_part', 'decor_category', 'resource_family', 'food', 'series', 'rarity', 'clothing_style', 'decor_style'];
const SECOND_CLASSES: readonly ClassKind[] = ['decor_size'];
const SEEN_ABOUT: Partial<Record<SeenWhat, FactKey>> = {
	works_as_text_says: 'how-to-use',
	one_player_can_harvest: 'cooperation',
	more_with_two_players: 'cooperation',
	can_be_gifted: 'trade',
	can_be_sold: 'trade'
};
/** These have a place of their own here, or none on the page. */
const NOT_LEFT = ['kind', 'gathering', 'testWays', 'standInPrice', 'type', 'id', 'withheld', 'seenInGame', 'systems', 'needs', 'said', 'plant', 'likedBy', 'stands', 'offeredIn', 'atLevels'];

const isThere = (value: unknown) => value !== undefined && value !== null && !(Array.isArray(value) && value.length === 0);
const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const thing = (target: Target, preference: Preference | null = null, quantity: Quantity | null = null): Piece => ({ kind: 'thing', target, quantity, preference });
const slotPieces = (slots: Slot[]) => slots.map((slot): Piece => ({ kind: 'slot', slot }));
const labelPieces = (labels: LabelRef[]) => labels.map((label): Piece => ({ kind: 'label', label }));
const more = (count: number): Piece[] => (count > 0 ? [{ kind: 'more', count }] : []);
/** Something always stands there, if only that it is not known. */
const orOpen = (pieces: Piece[]): Piece[] => (pieces.length > 0 ? pieces : [{ kind: 'open' }]);
/** The first of several options: which one holds is not said, so the others are counted. */
const firstOption = (options: Slot[][]) => orOpen(options.length > 0 ? [...slotPieces(options[0]!), ...more(options.length - 1)] : []);

export function itemFacts(item: Shown, page: PageContext): ItemFactsPage {
	const { m } = page;
	const { systems = {} } = item;
	const result: ItemFactsPage = { first: [], second: [], folded: [], certainty: [], ...(item.gathering && { gathering: item.gathering }) };
	const all = new Map<FactKey, Fact>();
	/** What no fact has taken yet. In the end it gets one of its own, so that a new field of the record is never lost. */
	const left = new Map(Object.entries(item).filter(([key, value]) => !NOT_LEFT.includes(key) && isThere(value)));
	const systemsLeft = new Map(Object.entries(systems).filter(([, value]) => isThere(value)));

	const add = (place: Place, key: FactKey, long: Fact['long'], short: Piece[], count: number | null = null) => {
		for (const field of Object.keys(long)) left.delete(field);
		for (const system of Object.keys(long.systems ?? {})) systemsLeft.delete(system);
		const fact: Fact = { key, short, long, count, mark: null };
		all.set(key, fact);
		result[place].push(fact);
	};
	const newId = () => `sure-${result.certainty.length + 1}`;
	/** A sentence that is there already is about one more fact. */
	const lineOf = (words: string, state: ClaimState | null, about: FactKey[]): Line => {
		const said = result.certainty.find((l) => 'words' in l && l.words === words);
		if (said) {
			// What holds for the whole page stays so.
			if (said.about.length > 0) said.about = [...new Set([...said.about, ...about])];
			return said;
		}
		const line = { id: newId(), about, state, words };
		result.certainty.push(line);
		return line;
	};
	const mark = (key: FactKey, state: ClaimState, line: string) => {
		const fact = all.get(key);
		const rank = MARKED.indexOf(state);
		if (!fact || rank < 0 || (fact.mark && MARKED.indexOf(fact.mark.state) <= rank)) return;
		fact.mark = { state, line };
	};
	const say: Say = (key, words, state = null, marks = false) => {
		if (words === '') return;
		const line = lineOf(words, state, all.has(key) ? [key] : []);
		if (marks && state) mark(key, state, line.id);
	};
	const claim = (key: FactKey, sure: Sureness, marks: boolean, title = '') => {
		const words = claimWords(sure, m);
		say(key, words && title ? `${title}: ${words}` : words, sure.state, marks);
	};
	/** What the slots of a price or a list of materials leave open. */
	const slotsSay = (key: FactKey, slots: Slot[]) => {
		if (slots.some((s) => s.kind === 'target' && s.conditional)) say(key, m.conditional, 'candidate', true);
		if (slots.some((s) => s.quantity.state === 'not_given')) say(key, m.quantityUnknown, 'unknown', true);
	};
	/** What does not apply to the thing is not unknown: it is no fact to show, and only its line says so. */
	const system = (place: Place, name: System, pieces: Piece[], seen: 'seenOn' | 'seenAs' | null = null) => {
		const states = ({ footprint: [systems.footprint], placement: [systems.placement], dye: systems.dye?.map((d) => d.dyeing) } as Partial<Record<System, (Sureness | undefined)[]>>)[name] ?? [];
		const applies = states.length === 0 || states.some((c) => c?.state !== 'not_applicable');
		const short = applies ? pieces : [];
		add(applies ? place : 'folded', `system-${name}`, { systems: { [name]: systems[name], ...(seen && systems[seen] && { [seen]: systems[seen] }) } }, short);
		systemNotes(systems, name, say, claim, m);
	};

	if (systemsLeft.size > 0) lineOf(m.systems.basis, null, []);
	if (page.wordOf(item)?.gap) lineOf(m.systems.template, null, []);

	// What it is.
	const isNamed = (label: LabelRef) => {
		const word = page.labelOf(label);
		return 'text' in word && !word.nameless;
	};
	const wordOf = (label: LabelRef) => pieceText({ kind: 'label', label }, page);
	const classes = Map.groupBy(item.classification, (c) => c.kind);
	/** A thing with nothing but a tier is told from the others by it. */
	const byTier = classes.size === 1 && classes.has('tier');
	const classesAt = (place: Place, kinds: readonly ClassKind[]) => {
		for (const kind of kinds) {
			const own = classes.get(kind) ?? [];
			// Two with one word are one here; below they are counted.
			const named = [...new Map(own.map((c) => c.label).filter(isNamed).map((l) => [wordOf(l), l])).values()];
			if (named.length === 0) continue;
			add(place, `class-${kind}`, { classification: own }, labelPieces(named));
			classes.delete(kind);
		}
	};
	classesAt('first', byTier ? ['tier'] : FIRST_CLASSES);

	// How to get it.
	const offersOf = (rows: Offer[], total: number): Piece[] => {
		// Those that say where come first, of these the sure ones, and what buys only the recipe comes last.
		const named = (o: Offer) => (o.match === 'tags' ? 1 : 0) + (o.via.state === 'resolved' || holdersOf(o).length > 0 ? 0 : 2) + (o.gives ? 4 : 0);
		const offers = countSame(rows).sort((a, b) => named(a.one) - named(b.one));
		const shown = offers.slice(0, SHOWN);
		return orOpen([...shown.map(({ one }): Piece => ({ kind: 'offer', offer: one })), ...more(total - shown.reduce((n, o) => n + o.count, 0))]);
	};
	const { openedBy, purchaseCondition, acquisition, uses, makes } = item;
	if (openedBy?.length) {
		const by = openedBy.flatMap((c) => c.value?.by ?? []);
		const openers = by.slice(0, SHOWN).flatMap(({ opener }): Piece[] => [thing(opener.target), ...('level' in opener ? [{ kind: 'level', level: opener.level } as const] : [])]);
		add('first', 'opened-by', { openedBy }, orOpen([...openers, ...more(by.length - SHOWN)]));
		for (const c of openedBy) claim('opened-by', c, true);
		for (const { state } of by) claim('opened-by', { state, reasons: [] }, true);
	}
	for (const group of acquisition) {
		const key = `way-${group.kind}` as const;
		const condition = group.kind === 'buy' ? (purchaseCondition ?? []) : [];
		add('first', key, { acquisition: [group], ...(condition.length > 0 && { purchaseCondition: condition }) }, offersOf(group.rows, group.total), group.total);
		if (group.rows.some((r) => r.match === 'tags')) say(key, m.meetsCondition, 'candidate', true);
		if (group.rows.some((r) => r.quantity.state === 'not_given')) say(key, m.quantityUnknown, 'unknown', true);
		slotsSay(key, group.rows.flatMap((r) => r.costs ?? []));
		for (const words of openOf(group.rows, m)) say(key, words, 'candidate');
		for (const c of condition) claim(key, c, false, m.recorded.purchase);
	}
	if (item.standInPrice) {
		say('way-buy', m.item.standIn, 'candidate');
		// What is open about buying it is said with that.
		if (!acquisition.some((g) => g.kind === 'buy') && purchaseCondition?.every((c) => c.value === null)) {
			for (const c of purchaseCondition) claim('way-buy', c, false, m.recorded.purchase);
			left.delete('purchaseCondition');
		}
	}
	const gained: Gained[] = [...(systems.mount ?? []), ...(systems.emote ?? [])];
	/** Ways that the list above has too are said once. */
	const gainedWays = gained
		.flatMap((g) => g.acquisition?.value ?? [])
		.filter((w) => !acquisition.some((g) => g.kind === w.method && g.rows.some((a) => isSame(a.via, w.via) && a.level === w.level)));
	const isStart = (w: Way) => w.method === 'available_from_the_start';
	if (gainedWays.length > 0) {
		const { mount, emote } = systems;
		add('first', 'way-gained', { systems: { ...(mount && { mount }), ...(emote && { emote }) } }, [
			...(gainedWays.some(isStart) ? [{ kind: 'link', link: 'available_from_the_start' } as const] : []),
			...(gainedWays.every(isStart) ? [] : offersOf(gainedWays.filter((w) => !isStart(w)).map(({ via, level, quantity }) => ({ via, level, quantity, costs: null })), gainedWays.filter((w) => !isStart(w)).length))
		]);
		for (const g of gained) if (g.acquisition?.value) claim('way-gained', g.acquisition, true);
	}
	/** The name of the quest alone would look like a way to get the item. */
	const saysByKind = (l: ItemLink) => l.level !== undefined || l.kind === 'quest_of_its_gate' || NAMES_NOTHING.includes(l.kind);
	const linksAt = (place: Place, side: 'sources' | 'uses') => {
		const field = side === 'sources' ? 'moreSources' : 'moreUses';
		const claims = item[field] ?? [];
		if (claims.length === 0) return;
		const key = `more-${side}` as const;
		const links = claims.flatMap((c) => c.value ?? []);
		// Of what has a level or a list the kind says what that is.
		const bare = [...new Map(links.filter(saysByKind).map(({ kind, level, list, target: named }) => ({ kind, level, list, target: kind === 'quest_of_its_gate' ? undefined : named })).map(({ kind, level, list, target }) => [JSON.stringify([kind, level, list, target]), { kind, level, list, target }])).values()];
		const own = bare.flatMap(({ kind, level, list, target }): Piece[] => (target ? [{ kind: 'offer', offer: { via: target, level: level ?? null, quantity: { state: 'not_given' }, costs: null } }] : [{ kind: 'link', link: kind, ...(level !== undefined && { level }), ...(list && { list }) }]));
		const things = countSame(
			links.filter((l) => !saysByKind(l)).flatMap(({ target, choice, quantity }: ItemLink) =>
				[...(target ? [target] : []), ...(choice ?? [])].map((t) => thing(t, null, quantity === undefined ? null : { state: 'given', value: quantity }))
			)
		).map(({ one }) => one);
		// Only why there is nothing: that is no fact to show, and its reason is below.
		if (links.length === 0) add('folded', key, { [field]: claims }, []);
		else add(place, key, { [field]: claims }, things.length + own.length > 0 ? [...own, ...things.slice(0, SHOWN), ...more(things.length - SHOWN)] : [...new Set(links.map((l) => l.kind))].map((link) => ({ kind: 'link', link })), links.length);
		for (const c of claims) {
			if (!c.value) {
				if (c.reasons.length > 0) claim(key, c, false);
				continue;
			}
			for (const kind of new Set(c.value.map((l) => l.kind))) claim(key, linkSureness(c, kind), true, m.itemLinks.kind[kind]);
		}
		if (links.some((l) => l.byCondition)) say(key, m.meetsCondition, 'candidate', true);
		if (links.some((l) => l.published !== undefined)) say(key, m.itemLinks.oneKindNote);
		if (links.some((l) => l.kind === 'song_for')) say(key, m.itemLinks.songNote);
		if (links.some((l) => LISTED_BY_CLIENT.includes(l.kind))) say(key, m.itemLinks.listNote);
		if (links.some((l) => l.entries !== undefined)) say(key, m.itemLinks.entriesNote);
		if (claims.filter((c) => c.state === 'confirmed_source' && c.value).length > 1) say(key, m.itemLinks.severalSettings);
	};
	linksAt('first', 'sources');
	const { house, footprint, placement, building, resource, harvestSource, offering, dye, mount, emote } = systems;
	const hasWay = !!house?.length || result.first.some((f) => f.key.startsWith('way-') || f.key === 'more-sources');
	if (!hasWay) add('first', 'way-none', {}, orOpen([]));
	if (item.testWays) say(hasWay ? result.first.find((f) => f.key.startsWith('way-') || f.key === 'more-sources')?.key ?? 'other' : 'way-none', m.item.testWays(item.testWays), 'candidate');

	// The price of a house and the size of a thing are seen at once too.
	if (house?.length) {
		const prices = house.flatMap((h) => h.value?.purchase ?? []);
		system('first', 'house', firstOption(prices));
		slotsSay('system-house', prices.flat());
	}
	if (footprint) system('first', 'footprint', orOpen((footprint.value?.sizes ?? []).map(({ depth, width, height }) => ({ kind: 'cells', depth, width, height }))), 'seenAs');

	const usesAt = (place: Place, kinds: readonly UseKind[]) => {
		for (const group of uses.filter((u) => kinds.includes(u.kind))) {
			const key = `use-${group.kind}` as const;
			const things = countSame(group.rows.map(({ target, preference }) => ({ target, preference })));
			const shown = things.slice(0, SHOWN_THINGS);
			add(
				place,
				key,
				{ uses: [group], ...(group.kind === 'craft' && isThere(makes) && { makes }) },
				orOpen([...shown.map(({ one }) => thing(one.target, one.preference === 'not_given' ? null : one.preference)), ...more(group.total - shown.reduce((n, t) => n + t.count, 0))]),
				group.total
			);
			if (group.rows.some((r) => r.match === 'tags')) say(key, m.meetsCondition, 'candidate', true);
			if (group.kind !== 'gift' && group.rows.some((r) => r.quantity.state === 'not_given')) say(key, m.quantityUnknown, 'unknown');
			if (group.kind !== 'craft' || !makes) continue;
			say(key, m.item.makes(makes.recipes, makes.buildings));
			for (const { state, condition } of makes.rows) {
				if (state) claim(key, { state, reasons: [] }, true);
				if (condition?.kind === 'target') say(key, m.conditional, 'candidate', true);
			}
		}
	};
	/** Then what it is for is the next thing to know. */
	const isForUse = !!resource || !!offering || classes.has('food') || item.classification.some((c) => c.kind === 'food') || byTier;
	if (isForUse) usesAt('second', ['craft', 'gift']);

	if (building?.length) {
		const options = building.flatMap((b) => b.materials?.value ?? []);
		system('second', 'building', firstOption(options));
		slotsSay('system-building', options.flat());
	}
	if (placement) {
		const surfaces = new Set((placement.value ?? []).flatMap((p) => (p.surface ? [p.surface] : p.surfaceByTag)));
		system('second', 'placement', orOpen([...surfaces].map((surface) => ({ kind: 'surface', surface }))), 'seenOn');
	}
	classesAt('second', SECOND_CLASSES);
	if (dye?.length) {
		const values = dye.flatMap((d) => d.dyeing.value ?? []);
		const takes = values.some((v) => v.accepts.length + v.accent.length + v.parts.length > 0);
		const tags = countSame(values.flatMap((v) => v.dye ?? []).filter(isNamed)).map(({ one }) => one);
		system('second', 'dye', takes ? [{ kind: 'dyed' }] : orOpen([...labelPieces(tags.slice(0, SHOWN)), ...more(tags.length - SHOWN)]));
	}
	if (resource?.length) {
		const seasons = countSame(resource.flatMap((r) => r.season?.value ?? [])).map(({ one }) => one);
		system('second', 'resource', orOpen(labelPieces(seasons)));
		// The class is made of the same tags, so it is said once.
		const sorted = classes.get('season');
		if (sorted) all.get('system-resource')!.long.classification = sorted;
		classes.delete('season');
		if (item.respawn?.length) {
			all.get('system-resource')!.long.respawn = item.respawn;
			left.delete('respawn');
			for (const c of item.respawn) claim('system-resource', c, false, m.recorded.respawn);
		}
	}
	if (harvestSource?.length) {
		const tools = countSame(harvestSource.flatMap((h) => (h.steps?.length ? h.steps.map((s) => s.step) : h.tool.value ? [h.tool.value] : [])));
		system('second', 'harvestSource', orOpen(tools.map(({ one }) => thing(one))));
	}
	if (offering?.length) {
		const people = countSame(
			offering.flatMap((o) => {
				const stated = (o.suitability?.value?.preferences ?? []).flatMap(({ recipient, preferences }) => preferences.map((p) => thing(recipient, p)));
				return stated.length > 0 ? stated : (o.recipients.value?.recipients ?? []).map((r) => thing(r));
			})
		).map(({ one }) => one);
		const amounts = new Set(offering.flatMap((o) => o.contribution?.value?.amount ?? []));
		system('second', 'offering', orOpen([...[...amounts].map((value): Piece => ({ kind: 'number', value })), ...people.slice(0, SHOWN_THINGS), ...more(people.length - SHOWN_THINGS)]));
	}
	if (mount?.length) system('second', 'mount', []);
	if (emote?.length) system('second', 'emote', [...new Set(emote.flatMap((e) => e.motion?.persons ?? []))].map((value) => ({ kind: 'number', value })));
	if (!isForUse) usesAt('second', ['craft', 'gift']);

	const about = aboutField(item, page);
	const withheld = !about && !!item.withheld?.some((field) => field === 'description' || field === 'bio');
	if (about || withheld) add('second', 'description', {}, []);
	if (about && hasGaps(page, [[item, about]])) say('description', m.systems.template);
	/** A text of the game with a gap that nobody can fill here. */
	const hasGap = (label: LabelRef | null) => {
		const word = label && page.labelOf(label);
		return !!word && 'text' in word && hasNameGap(word.text);
	};
	if (withheld) say('description', `${m.description}: ${m.unknown}`, 'unknown', true);
	const { howToUse, inspectTexts, tradeMarks, cooperation } = item;
	if (howToUse?.length) {
		add('second', 'how-to-use', { howToUse }, []);
		// If a use is sure for one setting, the text needs no doubt beside it.
		const sure = howToUse.filter((c) => c.state === 'confirmed_source').map((c) => JSON.stringify(c.value));
		for (const c of howToUse) if (c.state === 'confirmed_source' || !sure.includes(JSON.stringify(c.value))) claim('how-to-use', c, true);
		if (howToUse.some((c) => hasGap(c.value))) say('how-to-use', m.systems.template);
	}
	const { maxStack, checkedLimit } = item;
	const { inferredFromGame } = item;
	add('second', 'limit', { maxStack, ...(checkedLimit && { checkedLimit }), ...(inferredFromGame && { inferredFromGame }) }, orOpen(maxStack.state === 'given' ? [{ kind: 'number', value: maxStack.value }] : []));
	systemNotes(item, 'limit', say, claim, m);
	for (const { what, value, seenOf } of inferredFromGame ?? []) {
		const { listed: l, seen: s } = m;
		const title = what === 'holding_limit' || what === 'one_stack' ? l.limits[what] : s.ask[what];
		const answer = typeof value === 'number' ? String(value) : value ? s.yes : s.no;
		say('limit', [`${l.inferred}: ${title}: ${answer}${s.end}`, ...(seenOf ? [`${l.inferredFrom} ${pieceText(thing(seenOf), page)}${s.end}`] : []), l.inferredBasis].join(m.systems.space), 'candidate');
	}

	// The player shows a song, and what an instrument plays.
	const { song, instrument } = item;
	if (song) {
		add('folded', 'song', { song }, []);
		claim('song', song, true);
		// The same price without a seller says nothing more where a seller is named with it.
		const bought = acquisition.filter((g) => g.kind === 'buy').flatMap((g) => g.rows);
		const withSeller = bought.filter((r) => r.via.state === 'resolved').map((r) => JSON.stringify(r.costs));
		if (bought.some((r) => r.via.state !== 'resolved' && !withSeller.includes(JSON.stringify(r.costs)))) say('way-buy', m.songs.sellerUnknown);
		if (acquisition.length > 0) {
			if (bought.length === 0 && !item.standInPrice) say('song', m.songs.noPrice);
			say('song', m.songs.season);
		}
	}
	if (instrument) {
		add('folded', 'prefers', { instrument }, []);
		claim('prefers', instrument, true);
		if (instrument.value) say('prefers', m.songs.prefersNote);
	}

	// Rarely needed.
	usesAt('folded', ['quest', 'buy']);
	linksAt('folded', 'uses');
	const { sellMenu } = item;
	if (item.sell.length > 0 || sellMenu) {
		add('folded', 'sell', { sell: item.sell, ...(sellMenu && { sellMenu }) }, firstOption(countSame(item.sell).map(({ one }) => one)), item.sell.length || null);
		slotsSay('sell', item.sell.flat());
		// Being in the menu is no price: the claims about it are lines only.
		const t = m.recorded.sellMenu;
		for (const { claim: listed } of sellMenu ?? []) {
			const { value } = listed;
			const words = !value ? '' : !value.listed ? t.notListed : value.unlock ? t.after[value.unlock.of ?? 'other'] : t.listed;
			say('sell', words, listed.state);
			if (value?.unlock?.item.state === 'resolved') say('sell', `${t.by}: ${pieceText(thing(value.unlock.item), page)}`, listed.state);
			claim('sell', listed, false);
		}
		if (new Set((sellMenu ?? []).map((s) => JSON.stringify(s.claim))).size > 1) say('sell', t.differs, 'conflict');
		if (sellMenu) say('sell', t.open);
	}
	if (tradeMarks?.length) {
		const marks = new Set(tradeMarks.flatMap((t) => t.claim.value ?? []));
		add('folded', 'trade', { tradeMarks }, orOpen([...marks].map((value) => ({ kind: 'trade', allowed: value === 'tradable' }))));
		systemNotes(item, 'trade', say, claim, m);
	}
	if (cooperation?.length) {
		add('folded', 'cooperation', { cooperation }, []);
		for (const c of cooperation) claim('cooperation', c.claim, true);
	}
	if (inspectTexts?.length) {
		add('folded', 'inspect', { inspectTexts }, [], inspectTexts.length);
		say('inspect', inspectTexts.length > 1 ? m.recorded.inspectOpen : m.recorded.inspectWhen);
		if (inspectTexts.some(hasGap)) say('inspect', m.systems.template);
	}
	const otherClasses = [...classes.values()].flat();
	if (otherClasses.length > 0) add('folded', 'classes', { classification: otherClasses }, labelPieces(otherClasses.map((c) => c.label).filter(isNamed)));
	const named = item.backlinks.reduce((n, b) => n + b.total, 0) + item.shops.length;
	if (named > 0) {
		add('folded', 'named', { backlinks: item.backlinks, shops: item.shops }, [], named);
		for (const { state } of item.backlinks.flatMap((b) => b.rows)) if (state) claim('named', { state, reasons: [] }, false);
	}
	if (left.size + systemsLeft.size > 0) add('folded', 'other', { ...Object.fromEntries(left), ...(systemsLeft.size > 0 && { systems: Object.fromEntries(systemsLeft) }) }, []);

	// What somebody saw in the game. Where that is not what the files say, the fact shows it.
	for (const seen of item.seenInGame ?? []) {
		const at = seenAt(seen.what, item.systems);
		const key = at ? (`system-${at}` as const) : isOfSystem(seen.what) ? null : (SEEN_ABOUT[seen.what] ?? null);
		const state = seen.answers.some((a) => a.state === 'conflict') ? 'conflict' : 'confirmed_observation';
		const line: Line = { id: newId(), about: key && all.has(key) ? [key] : [], state, seen };
		result.certainty.push(line);
		if (key) mark(key, state, line.id);
	}
	if (item.seenInGame?.some((f) => f.answers.some((a) => a.state === 'confirmed_observation'))) lineOf(m.seen.exception, null, []);

	// What nothing is known about, and what this release has no field for: two different sentences.
	const { between } = m.search;
	/** Why there is no way, where the files say it. */
	const whyNoWay = [
		...result.certainty.filter((l) => l.about.includes('more-sources')),
		...gained.flatMap((g) => (g.acquisition && !g.acquisition.value ? [claimWords(g.acquisition, m)] : [])).flatMap((words) => result.certainty.filter((l) => 'words' in l && l.words === words))
	];
	const usesSaid = uses.length > 0 || !!item.moreUses?.some((c) => c.value || c.reasons.length > 0) || !!howToUse?.some((c) => c.value);
	const tradeSeen = !!item.seenInGame?.some((f) => f.what === 'can_be_gifted' || f.what === 'can_be_sold');
	const silentWay = !hasWay && whyNoWay.length === 0;
	const silent = [
		...(!about && !withheld ? [m.description] : []),
		...(silentWay ? [m.acquisition] : []),
		...(usesSaid ? [] : [m.uses]),
		...(item.sell.length === 0 ? [m.sell] : []),
		...(tradeMarks === null && !tradeSeen ? [m.recorded.trade] : [])
	];
	if (silent.length > 0) whyNoWay.push(lineOf(m.nothingAbout(silent.join(between)), 'not_observed', silentWay ? ['way-none'] : []));
	if (!hasWay) {
		const [why] = whyNoWay as [Line];
		if (!why.about.includes('way-none')) why.about.push('way-none');
		mark('way-none', why.state ?? 'not_observed', why.id);
	}
	const noField = [
		...(howToUse === undefined ? [m.recorded.howToUse] : []),
		...(inspectTexts === undefined ? [m.recorded.inspect] : []),
		...(tradeMarks === undefined ? [m.recorded.trade] : []),
		...(cooperation === undefined ? [m.recorded.cooperation] : []),
		...(purchaseCondition === undefined && acquisition.some((g) => g.kind === 'buy') ? [m.recorded.purchase] : []),
		...(item.moreSources === undefined || item.moreUses === undefined ? [m.itemLinks.field] : []),
		...(item.respawn === undefined && resource ? [m.recorded.respawn] : [])
	];
	if (noField.length > 0) lineOf(m.questMap.notInRelease(noField.join(between)), 'unknown', []);
	// What stands there as not known leads to a line too, whatever the reason is.
	for (const fact of all.values())
		if (!fact.mark && fact.short.some((p) => p.kind === 'open')) {
			const why = result.certainty.find((l) => l.about.includes(fact.key) && l.state !== null) ?? lineOf(`${factTitle(fact.key, m)}: ${m.unknown}`, 'unknown', [fact.key]);
			fact.mark = { state: 'unknown', line: why.id };
		}
	return result;
}

/** The name of a fact, for those who do not see its sign, and above its long form. */
export function factTitle(key: FactKey, m: Messages): string {
	const name = key.slice(key.indexOf('-') + 1);
	const isIn = <T extends object>(words: T, k: string): k is Extract<keyof T, string> => Object.hasOwn(words, k);
	if (key.startsWith('class-') && isIn(m.search.kinds, name)) return m.search.kinds[name];
	if (key.startsWith('system-') && isIn(m.systems.titles, name)) return m.systems.titles[name];
	if (key.startsWith('use-') && isIn(m.use, name)) return m.use[name];
	if (key.startsWith('way-') || key === 'more-sources') return isIn(m.method, name) ? m.method[name] : m.acquisition;
	const titles: Partial<Record<FactKey, string>> = {
		'more-uses': m.uses,
		'opened-by': m.openings.openedBy,
		description: m.description,
		'how-to-use': m.recorded.howToUse,
		inspect: m.recorded.inspect,
		limit: m.item.limitTitle,
		sell: m.sell,
		trade: m.recorded.trade,
		cooperation: m.recorded.cooperation,
		classes: m.search.categories,
		named: m.backlinksTitle,
		song: m.songs.title,
		prefers: m.songs.prefers
	};
	return titles[key] ?? m.unknown;
}

/** The words of a piece, for those who do not see its picture or its sign. */
export function pieceText(piece: Piece, page: PageContext): string {
	const { m } = page;
	const nameOf = (target: Target) => (target.state === 'resolved' ? (page.spokenOf(target.ref) ?? m.unknown) : m.gap[target.state]);
	const slotOf = (slot: Slot) => `${slot.kind === 'target' ? nameOf(slot.target) : slotText(slot, m)} ${quantityText(slot.quantity, m)}`;
	switch (piece.kind) {
		case 'offer': {
			const { via, level, quantity, costs, gives } = piece.offer;
			const holders = holdersOf(piece.offer);
			return [
				...(holders.length > 0 ? holders.map((h) => `${m.item.holder[h.kind]}: ${nameOf(h.target)}`) : [nameOf(via)]),
				...(gives ? [m.item.forRecipe] : []),
				...(level === null ? [] : [`${m.level} ${level}`]),
				quantityText(quantity, m),
				...(costs ? [`${m.costs}: ${costs.map(slotOf).join(' + ')}`] : [])
			].join(m.search.between);
		}
		case 'slot':
			return slotOf(piece.slot);
		case 'thing':
			return [...(piece.preference ? [`${m.preference[piece.preference]}:`] : []), nameOf(piece.target), ...(piece.quantity ? [quantityText(piece.quantity, m)] : [])].join(' ');
		case 'label': {
			const word = page.labelOf(piece.label);
			return 'text' in word ? spoken(word) : m.gap[word.gap];
		}
		case 'cells':
			return m.systems.cells(piece.depth, piece.width, piece.height);
		case 'surface':
			return m.systems.surface[piece.surface];
		case 'level':
			return `${m.level} ${piece.level}`;
		case 'number':
			return String(piece.value);
		case 'link':
			return piece.list ? m.itemLinks.list[piece.list] : m.itemLinks.kind[piece.link] + (piece.level === undefined ? '' : `: ${m.level} ${piece.level}`);
		case 'dyed':
			return m.systems.titles.dye;
		case 'trade':
			return m.recorded.tradeMark[piece.allowed ? 'tradable' : 'not_tradable'];
		case 'more':
			return m.more(piece.count);
		case 'open':
			return m.unknown;
	}
}
