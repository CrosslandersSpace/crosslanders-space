import { FESTIVALS, inUpgrade, type BookClass, type BookSource, type TilePicture } from '../contracts/book.ts';
import type { Locale } from '../contracts/locales.ts';
import type { AtLevel, OfferedIn } from '../contracts/offered.ts';
import type { Acquisition, LabelRef, LabelRow, Slot, Target, TextRow, WebCollection, WebEntity, WebItem } from '../contracts/web.ts';
import { withoutGap } from '../contracts/name-gap.ts';
import { isStandIn } from '../item-facts.ts';

/** `any`: something of a sort, of which the thing is one. */
export type BookCost = { id: string; amount: number; any?: true };
/** `others`: other offers ask for something else. */
export type BookPrice = { costs: BookCost[]; others?: true };
/** `shop`, `make`: one can, and the data does not say for what. */
export const OTHER_WAYS = ['quest', 'reward', 'level', 'shop', 'make'] as const;
/** What opens it. `who`: with whom one is friends to that level. */
export type BookOpening = { friend: number; who: string } | { home: number } | 'club' | 'other';
/** A shop where somebody saw it, or a bench that makes it. `who`: a character; `thing`: what has the menu; neither: a machine, or it has no name here. */
export type BookSeller = { who?: string; thing?: string; machine?: true; /** Not always there. */ turns?: true; opening?: BookOpening; /** The quest that brings it there. */ quest?: string; /** One buys it once and no more. */ once?: true };
/** `gives`: one gets it; without it, it is opened. `of`: a festival, by its levels. */
export type BookLevel = { level: number; gives?: true } & ({ who: string } | { of: string } | { home: true });
export type BookRow = Omit<BookClass, 'rank' | 'rarity'> & {
	/** The numbers of labels of this release. */
	set?: number;
	grade?: number;
	/** All other words that the game shows with it. */
	tags?: number[];
	/** As the game draws them: none on what is common. Without this nothing says how rare it is. */
	stars?: number;
	buy?: BookPrice;
	craft?: BookPrice;
	/** It is a tool that got better: what it asks for is the price of that. */
	better?: true;
	/** What its recipe costs. */
	learn?: BookPrice;
	/** The recipe that makes it. */
	recipe?: string;
	/** What it is paid with in its other offers, and what its recipe is. */
	also?: string[];
	learnAlso?: string[];
	/** The quests that ask for it. */
	quests?: string[];
	other?: (typeof OTHER_WAYS)[number][];
	/** Where somebody saw it on sale. Others may have it too. */
	shops?: BookSeller[];
	benches?: BookSeller[];
	levels?: BookLevel[];
	emote?: true;
	/** The library takes it once for each of these. */
	grades?: number[];
};
/** A place in the library of the game: a thing, and its grade if the library asks for one. */
export type LibrarySlot = [item: string, grade?: number];
export type LibrarySet = { id: string; slots: LibrarySlot[]; /** Without an amount none is given. */ gets?: { id: string; amount?: number }[] };
export type LibraryShelf = { id: string; groups: { id: string; sets: LibrarySet[] }[] };
export type BookFile = {
	rows: BookRow[];
	faces: BookSource['faces'];
	tiles: BookSource['tiles'];
	samples?: BookSource['samples'];
	upgrades?: BookSource['upgrades'];
	makings?: BookSource['makings'];
	/** The label of each style and size: the game has its own words for them. */
	styles: Record<string, number>;
	sizes: Record<string, number>;
	/** The labels of how rare things are, the most common first. */
	grades: number[];
	/** The label of the set of each festival. */
	festivals: Record<string, number>;
	/** Only if the classes say what the places ask for. */
	library?: LibraryShelf[];
};
export type Word = [text: string, lang?: Locale];
/** All that the book says in the words of the game. */
export type BookNames = { items: Record<string, Word>; labels: Record<string, Word>; /** Of the library. */ places?: Record<string, Word>; /** Of the characters and the quests. */ people?: Record<string, Word>; quests?: Record<string, Word>; /** Of the festivals whose levels give something. */ levels?: Record<string, Word> };

const costOf = (slot: Slot): BookCost | null => {
	if (slot.quantity.state !== 'given') return null;
	const amount = slot.quantity.value;
	if (slot.kind === 'target') return slot.target.state === 'resolved' ? { id: slot.target.ref.id, amount } : null;
	if (slot.kind !== 'condition') return null;
	const fitting = (slot.matches ?? []).flatMap((t) => (t.state === 'resolved' ? [t.ref.id] : []));
	return fitting[0] === undefined ? null : { id: fitting[0], amount, ...(fitting.length > 1 && { any: true as const }) };
};
/** The first offer that can be said in full. */
function priceOf(offers: Acquisition[]): BookPrice | undefined {
	const said = offers.flatMap(({ costs }) => {
		const all = (costs ?? []).map(costOf);
		return all.length > 0 && all.every((c) => c !== null) ? [all] : [];
	});
	const [first] = said;
	return first && { costs: first, ...(new Set(said.map((s) => JSON.stringify(s))).size > 1 && { others: true as const }) };
}
/** What these offers ask for beside the prices that are said. How much of it does not matter here. */
const alsoIn = (offers: Acquisition[], said: (BookPrice | undefined)[]): string[] => {
	const ids = offers.flatMap(({ costs }) => (costs ?? []).flatMap((s) => (s.kind === 'target' ? [s.target] : s.kind === 'condition' ? (s.matches ?? []).slice(0, 1) : [])).flatMap((t) => (t.state === 'resolved' ? [t.ref.id] : [])));
	return [...new Set(ids)].filter((id) => !said.some((p) => p?.costs.some((c) => c.id === id)));
};
const refOf = (t: Target, type: string) => (t.state === 'resolved' && t.ref.type === type ? t.ref.id : undefined);
function openingOf({ opening: o }: OfferedIn): BookOpening | undefined {
	if (!o) return undefined;
	if (o.by === 'home') return { home: o.level };
	if (o.by !== 'friend') return o.by;
	const who = refOf(o.with, 'character');
	return who === undefined ? 'other' : { friend: o.level, who };
}
const needs = ({ opening: o }: BookSeller) => (o === undefined ? 0 : typeof o === 'string' ? 1000 : 'friend' in o ? o.friend : o.home);
export const sellersOf = (item: Pick<WebItem, 'offeredIn' | 'seenInGame'>, kind: OfferedIn['kind']): BookSeller[] => {
	const all = (item.offeredIn ?? []).filter((o) => o.kind === kind).map((o): BookSeller => {
		const [who, thing, opening, quest] = [refOf(o.at, 'character'), refOf(o.at, 'item'), openingOf(o), o.quest && refOf(o.quest, 'quest')];
		return { ...(who !== undefined && { who }), ...(thing !== undefined && { thing }), ...(o.machine && { machine: true as const }), ...(o.turns && { turns: true as const }), ...(opening && { opening }), ...(quest !== undefined && { quest }), ...(o.once && { once: true as const }) };
	});
	// Seen on a picture: that it is sold there, and nothing else.
	const pictured = kind === 'bench' ? [] : (item.seenInGame ?? []).flatMap((f): BookSeller[] => {
		const who = f.what === 'sold_here' && f.of && f.answers.every((a) => a.value === true) ? refOf(f.of, 'character') : undefined;
		return who === undefined || all.some((s) => s.who === who) ? [] : [{ who }];
	});
	const by = Map.groupBy([...all, ...pictured], (s) => JSON.stringify([s.who, s.thing, s.machine]));
	// One line for each seller, with what is the least that one needs there.
	return [...by.values()].map((same) => same.reduce((a, b) => (needs(b) < needs(a) ? b : a)));
};
export const levelsOf = (item: Pick<WebItem, 'atLevels'>): BookLevel[] => (item.atLevels ?? []).flatMap((l: AtLevel): BookLevel[] => {
	const [who, of] = [l.with && refOf(l.with, 'character'), refOf(l.of, 'progression')];
	const whose = l.home ? { home: true as const } : who !== undefined ? { who } : of !== undefined ? { of } : null;
	return whose ? [{ level: l.level, ...(l.how === 'given' && { gives: true as const }), ...whose }] : [];
}).sort((a, b) => a.level - b.level);
/** The words of the game that have no place of their own in the book. */
const TAGS = ['shown_term', 'decor_utility', 'season', 'food'] as const;
const numberOf = (label: LabelRef | undefined) => (label && 'label' in label ? label.label : undefined);
const OTHER = { quest_reward: 'quest', reward_table: 'reward', recipe_bundle: 'reward', level_reward: 'level', level_unlock: 'level' } as const;

/** The library as the game has it. A set that does not fit the grades of the classes is an error of who made them. */
function libraryOf(entities: WebEntity[], { shelves, grades }: NonNullable<BookSource['library']>, there: ReadonlySet<string>): LibraryShelf[] {
	const all = new Map(entities.flatMap((e) => (e.type === 'collection' ? [[e.id, e] as const] : [])));
	const membersOf = (c: WebCollection) => (c.members ?? []).flatMap((m) => (m.state === 'resolved' ? (all.get(m.ref.id) ?? []) : []));
	const idOf = (t: Target) => (t.state === 'resolved' ? t.ref.id : null);
	const setOf = (c: WebCollection): LibrarySet[] => {
		const asked = grades[c.id];
		if (!asked || asked.length !== c.items?.length) throw new Error(`The library set ${c.id} has other places than its grades.`);
		const slots = c.items.flatMap((t, i): LibrarySlot[] => {
			const id = idOf(t);
			return id === null || !there.has(id) ? [] : [asked[i] == null ? [id] : [id, asked[i]]];
		});
		const gets = (c.rewards ?? []).flatMap(({ target, quantity }) => {
			const id = idOf(target);
			return id === null ? [] : [{ id, ...(quantity.state === 'given' && { amount: quantity.value }) }];
		});
		return slots.length > 0 ? [{ id: c.id, slots, ...(gets.length > 0 && { gets }) }] : [];
	};
	return shelves.flatMap((id) => {
		const shelf = all.get(id);
		const groups = shelf ? membersOf(shelf).flatMap((g) => { const sets = membersOf(g).flatMap(setOf); return sets.length > 0 ? [{ id: g.id, sets }] : []; }) : [];
		return groups.length > 0 ? [{ id, groups }] : [];
	});
}
export const slotsOf = (library: LibraryShelf[] | undefined): LibrarySlot[] => (library ?? []).flatMap((s) => s.groups.flatMap((g) => g.sets.flatMap((set) => set.slots)));

export function bookOf(entities: WebEntity[], source: BookSource): BookFile {
	const items = new Map(entities.flatMap((e) => (e.type === 'item' ? [[e.id, e] as const] : [])));
	const makes = new Map<string, string>();
	for (const e of entities) {
		if (e.type !== 'recipe' || e.output.state !== 'resolved') continue;
		const { id } = e.output.ref;
		if (Number(e.id) < Number(makes.get(id) ?? Infinity)) makes.set(id, e.id);
	}
	const labelOf = (item: WebItem, kind: WebItem['classification'][number]['kind']) => numberOf(item.classification.find((c) => c.kind === kind)?.label);
	const [styles, sizes, festivals]: Record<string, number>[] = [{}, {}, {}];
	const grades = new Map<number, number>();
	const there = source.items.filter((c) => items.has(c.id));
	const first = new Map<string, string>();
	const library = source.library && libraryOf(entities, source.library, new Set(there.map((c) => c.id)));
	const asked = new Map<string, number[]>();
	for (const [id, grade] of slotsOf(library)) if (grade !== undefined) asked.set(id, [...(asked.get(id) ?? []), grade].sort((a, b) => a - b));
	const better = new Set((source.upgrades ?? []).flatMap((u) => inUpgrade(u).filter((id) => id !== u.tool)));
	const rows = there
		.map((c, at) => ({ c, at }))
		.sort((a, b) => (a.c.rank ?? 0) - (b.c.rank ?? 0) || a.at - b.at)
		.map(({ c: { of, ...all } }): BookRow => {
			const c = { ...all };
			// It has done its work.
			delete c.rank;
			delete c.rarity;
			const making = source.makings?.[c.id];
			const whole = items.get(c.id)!;
			const item = making === 'never' ? { ...whole, acquisition: whole.acquisition.filter((a) => a.method !== 'craft') } : whole;
			const [style, size, set, grade] = ([c.kind === 'fashion' ? 'clothing_style' : 'decor_style', 'decor_size', 'series', 'rarity'] as const).map((kind) => labelOf(item, kind));
			if (c.style && style !== undefined) styles![c.style] ??= style;
			if (c.size && size !== undefined) sizes![c.size] ??= size;
			if (set !== undefined && FESTIVALS.some((f) => f === c.limit)) festivals![c.limit!] ??= set;
			const tags = [...new Set(item.classification.flatMap((one) => ((TAGS as readonly string[]).includes(one.kind) ? (numberOf(one.label) ?? []) : [])))];
			if (all.rarity !== undefined && grade !== undefined) grades.set(grade, all.rarity);
			const offers = item.acquisition.filter((a) => a.method === 'buy');
			const buy = priceOf(offers.filter((a) => a.gives !== 'recipe' && !isStandIn(a, item.kind)));
			const learn = priceOf(offers.filter((a) => a.gives === 'recipe'));
			const craft = making === 'each' ? undefined : priceOf(item.acquisition.filter((a) => a.method === 'craft'));
			const things = item.acquisition.filter((a) => a.gives !== 'recipe' && !isStandIn(a, item.kind));
			const other: NonNullable<BookRow['other']> = [...new Set(item.acquisition.flatMap((a) => (a.method in OTHER ? [OTHER[a.method as keyof typeof OTHER]] : [])))];
			if (!buy && things.some((a) => a.method === 'buy')) other.push('shop');
			if (!craft && !better.has(c.id) && things.some((a) => a.method === 'craft')) other.push('make');
			const [shops, benches, levels] = [sellersOf(item, 'shop'), sellersOf(item, 'bench'), levelsOf(item)];
			const also = alsoIn(things.filter((a) => making !== 'each' || a.method !== 'craft'), [buy, craft]);
			const learnAlso = alsoIn(item.acquisition.filter((a) => a.gives === 'recipe'), [learn]);
			const quests = c.kind === 'quests' || c.kind === 'currencies' ? [...new Set(item.uses.flatMap(({ use, target }) => (use === 'quest' && target.state === 'resolved' && target.ref.type === 'quest' ? [target.ref.id] : [])))] : [];
			if (of !== undefined && !first.has(of)) first.set(of, c.id);
			return {
				...c,
				...(of !== undefined && { of: first.get(of)! }),
				...(set !== undefined && { set }),
				...(tags.length > 0 && { tags }),
				// What comes in every grade has none of its own.
				...(asked.has(c.id) ? { grades: asked.get(c.id)! } : { ...(grade !== undefined && { grade }), ...(all.rarity !== undefined && { stars: all.rarity - 1 }) }),
				...(buy && { buy }),
				...(craft && { craft }),
				...(better.has(c.id) && { better: true as const }),
				...(learn && { learn }),
				...(makes.has(c.id) && { recipe: makes.get(c.id)! }),
				...(also.length > 0 && { also }),
				...(learnAlso.length > 0 && { learnAlso }),
				...(quests.length > 0 && { quests }),
				...(other.length > 0 && { other }),
				...(shops.length > 0 && { shops }),
				...(benches.length > 0 && { benches }),
				...(levels.length > 0 && { levels }),
				...(item.systems?.emote !== undefined && { emote: true as const })
			};
		});
	const faces = Object.fromEntries(Object.entries(source.faces).filter(([, id]) => items.has(id)));
	return { rows, faces, tiles: source.tiles, ...(source.samples && { samples: source.samples }), ...(source.upgrades && { upgrades: source.upgrades }), ...(source.makings && { makings: source.makings }), styles: styles!, sizes: sizes!, festivals: festivals!, grades: [...grades].sort(([, a], [, b]) => a - b).map(([label]) => label), ...(library && library.length > 0 && { library }) };
}
/** Every thing that the book shows: those of the lists, and what they are paid with. */
export const thingsIn = ({ rows, library }: Pick<BookFile, 'rows' | 'library'>): Set<string> =>
	new Set([...rows.flatMap((r) => [r.id, ...[r.buy, r.craft, r.learn].flatMap((p) => (p?.costs ?? []).map((c) => c.id)), ...(r.also ?? []), ...(r.learnAlso ?? [])]), ...(library ?? []).flatMap((s) => s.groups.flatMap((g) => g.sets.flatMap((set) => (set.gets ?? []).map((r) => r.id))))]);

const sellersIn = (rows: BookRow[]) => rows.flatMap((r) => [...(r.shops ?? []), ...(r.benches ?? [])]);
/** The characters that the rows name: whose quest it is for, who sells it, whose friendship opens it. */
export const peopleIn = (rows: BookRow[]): Set<string> =>
	new Set([...rows.flatMap((r) => [r.who ?? [], (r.levels ?? []).flatMap((l) => ('who' in l ? l.who : []))].flat()), ...sellersIn(rows).flatMap((s) => [s.who ?? [], typeof s.opening === 'object' && 'who' in s.opening ? s.opening.who : []].flat())]);
export const menusIn = (rows: BookRow[]): Set<string> => new Set(sellersIn(rows).flatMap((s) => s.thing ?? []));
export const levelsIn = (rows: BookRow[]): Set<string> => new Set(rows.flatMap((r) => (r.levels ?? []).flatMap((l) => ('of' in l ? l.of : []))));

/** `first`: of each thing the row in the first language that has one, for a reader of this language. */
export function namesOf(book: BookFile, locale: Locale, first: { texts: TextRow[]; labels: LabelRow[] }): BookNames {
	const wanted = new Set([...thingsIn(book), ...menusIn(book.rows)]);
	const labels = new Set<number>([...Object.values(book.styles), ...Object.values(book.sizes), ...Object.values(book.festivals), ...book.rows.flatMap((r) => [r.set, r.grade, ...(r.tags ?? [])].filter((l) => l !== undefined))]);
	const places = new Set((book.library ?? []).flatMap((s) => [s.id, ...s.groups.flatMap((g) => [g.id, ...g.sets.map((set) => set.id)])]));
	const word = (text: string, lang: Locale): Word => (lang === locale ? [text] : [text, lang]);
	const named = (type: 'character' | 'quest' | 'progression', ids: Set<string>) => Object.fromEntries(first.texts.flatMap((t) => (t.ref.type === type && t.field === 'name' && t.part === null && ids.has(t.ref.id) ? [[t.ref.id, word(t.text, t.locale)]] : [])));
	const people = peopleIn(book.rows);
	const levels = levelsIn(book.rows);
	const quests = new Set([...book.rows.flatMap((r) => r.quests ?? []), ...sellersIn(book.rows).flatMap((s) => s.quest ?? [])]);
	return {
		...(people.size > 0 && { people: named('character', people) }),
		...(quests.size > 0 && { quests: named('quest', quests) }),
		...(levels.size > 0 && { levels: named('progression', levels) }),
		items: Object.fromEntries(first.texts.flatMap((t) => (t.ref.type === 'item' && t.field === 'name' && t.part === null && wanted.has(t.ref.id) ? [[t.ref.id, word(withoutGap(t.text), t.locale)]] : []))),
		labels: Object.fromEntries(first.labels.flatMap((l) => (labels.has(l.label) ? [[l.label, word(l.text, l.locale)]] : []))),
		...(places.size > 0 && { places: Object.fromEntries(first.texts.flatMap((t) => (t.ref.type === 'collection' && t.field === 'name' && t.part === null && places.has(t.ref.id) ? [[t.ref.id, word(t.text, t.locale)]] : []))) })
	};
}
export type { TilePicture };
