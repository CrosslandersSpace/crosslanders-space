import type { Locale } from '../../contracts/locales.ts';
import type { Feature, OpenedPart } from '../../contracts/openings.ts';
import type { EntityRef, Slot, Target } from '../../contracts/web.ts';
import { textsOf, type PageTexts } from './read.ts';
import type { PageSource } from './source.ts';
import { costsOf, type TilePrice } from './tiles.ts';

/** `rewards`: one list for each table, as the quest has them. */
export type PersonQuest = { ref: EntityRef; friend: boolean; rewards: Slot[][] };
/** `from` and `to`: how many, where the quests differ. */
export type AlwaysGiven = { target: Target; from: number; to: number };
/** What comes with one level of a friendship, each kind for itself. Nothing here says that one kind is another. */
export type PersonLevel = {
	level: number;
	/** Given when the level is reached. */
	given: Slot[];
	/** Listed at the level, with what finishing them gives. */
	quests: PersonQuest[];
	/** What can be bought or traded from then on: how much. Which things they are is decided by the server of the game. */
	buys: OpenedPart[];
	/** Recipes, functions and all else that is unlocked. `parts`: without what is in `buys`. */
	unlocks: { target: Target; feature: Pick<Feature, 'name' | 'use'> | null; parts: OpenedPart[] }[];
	/** Things that ask for this level themselves before they can be used, as a badge does. That the level gives them is not said. */
	usable: Target[];
};
/** One offer of the person's own shop. `price`: null as in `costsOf`. */
export type Good = { target: Target; price: TilePrice | null };
export type Person = {
	friendships: { id: string; levels: PersonLevel[] }[];
	/** Friend quests of this person that no level lists. */
	loose: PersonQuest[];
	/** What each friend quest here gives. It is said once, and the quests above only have what is different. */
	always: AlwaysGiven[];
	/** All that the person's shop is known to sell. Empty too where no level opens more of it. */
	goods: Good[];
	/** What the levels unlock without a name and without anything known of it. */
	unnamed: number;
	texts: PageTexts;
};
const itemOf = (s: Slot) => (s.kind === 'target' && !s.conditional && s.target.state === 'resolved' && s.target.ref.type === 'item' && s.quantity.state === 'given' ? { target: s.target, id: s.target.ref.id, number: s.quantity.value } : null);
/** Of one quest nothing can be said to be the same as in the others. */
function alwaysIn(quests: PersonQuest[]): AlwaysGiven[] {
	if (quests.length < 2) return [];
	const each = quests.map(({ rewards }) => rewards.flat().flatMap((s) => itemOf(s) ?? []));
	return [...new Map(each[0]!.map((r) => [r.id, r.target])).entries()].flatMap(([id, target]) => {
		// Twice in one quest would be a sum that nobody states.
		const numbers = each.map((rows) => rows.filter((r) => r.id === id).map((r) => r.number));
		return numbers.every((n) => n.length === 1) ? [{ target, from: Math.min(...numbers.flat()), to: Math.max(...numbers.flat()) }] : [];
	});
}
/** Those with a friendship, in the order of the release. */
export type People = { people: EntityRef[]; texts: PageTexts };

/** More than anybody gives. */
const ALL = 1000;
const isBought = ({ what }: OpenedPart) => what === 'shop_items' || what === 'resource_trades';

/** `beside`: the person whose page has the list too. Its texts are asked for together, and then belong to both. */
export async function readPeopleWithLevels(source: PageSource, locale: Locale, beside?: (people: EntityRef[]) => Promise<Person>): Promise<People & { person: Person | null }> {
	const ids = (await source.progressions()).flatMap(({ progressionKind, character: c }) => (progressionKind === 'character' && c.state === 'resolved' ? [c.ref.id] : []));
	const people = [...new Set(ids)].map((id): EntityRef => ({ type: 'character', id }));
	const person = (await beside?.(people)) ?? null;
	return { people, person, texts: person?.texts ?? (await textsOf(source, people.map((ref) => ({ ref })), [], locale)) };
}

/** `progressions`: those that the person names. `shops`: the positions of the person's own. `people`: who is named beside it. */
export async function readPerson(source: PageSource, person: string, progressions: Target[], shops: number[], locale: Locale, people: EntityRef[] = []): Promise<Person> {
	const records = (await source.progressionRecords(progressions.flatMap((t) => (t.state === 'resolved' ? [t.ref.id] : [])))).map((r) => r.record).filter((r) => r.progressionKind === 'character');
	const listed = new Set(records.flatMap((r) => r.levels.flatMap((l) => l.quests.flatMap((t) => (t.state === 'resolved' ? [t.ref.id] : [])))));
	const own = await source.names({ type: 'quest', questKind: 'friendship_arc', giver: person }, locale, 0, ALL);
	const quests = new Map(
		(await source.entities([...new Set([...listed, ...own.ids])].map((id) => ({ type: 'quest', id })))).flatMap((e) =>
			e.type === 'quest' ? [[e.id, { ref: { type: 'quest', id: e.id }, friend: e.questKind === 'friendship_arc', rewards: e.rewards } satisfies PersonQuest] as const] : []
		)
	);
	const always = alwaysIn([...quests.values()].filter((q) => q.friend));
	const said = new Set(always.flatMap(({ target }) => (target.state === 'resolved' ? [target.ref.id] : [])));
	for (const [id, q] of quests)
		if (q.friend) quests.set(id, { ...q, rewards: q.rewards.map((slots) => slots.filter((s) => !said.has(itemOf(s)?.id ?? ''))).filter((slots) => slots.length > 0) });
	const questsOf = (ids: string[]) => [...new Set(ids)].flatMap((id) => quests.get(id) ?? []);
	// Only where a level opens more of it: else the tab about the person has it.
	const opensGoods = records.some((r) => r.levels.some((l) => l.unlocks.some((u) => u.feature?.opens?.some(isBought))));
	const offers = (opensGoods ? await source.shops(shops) : []).flatMap(({ stock }) =>
		stock.map(({ target, quantity, costs }): Good => {
			const plain = costsOf(costs);
			return { target, price: plain && { costs: plain, quantity, others: false } };
		})
	);
	// The same thing for the same price is one, in however many places of the shop it stands.
	const goods = [...new Map(offers.map((good) => [JSON.stringify(good), good])).values()];
	/** Only where the level alone is asked for: of several nothing says whether one is enough. */
	const usable = (await source.openings()).things.flatMap(({ ref, gates }) =>
		gates.flatMap(({ gate: { what, needs, by } }) => {
			const [only] = by;
			return ref.type === 'item' && what === 'use' && !needs && by.length === 1 && 'level' in only!.opener && only!.opener.target.state === 'resolved' ? [{ ref, of: only!.opener.target.ref.id, level: only!.opener.level }] : [];
		})
	);
	let unnamed = 0;
	const friendships = records.map(({ id, levels }) => {
		return {
			id,
			levels: levels.map((l): PersonLevel => {
				const features = l.unlocks.map((unlock) => ({ target: unlock, feature: unlock.feature ?? null, parts: unlock.feature?.opens ?? [] }));
				return {
					level: l.level,
					given: l.rewards ?? [],
					quests: questsOf(l.quests.flatMap((t) => (t.state === 'resolved' ? [t.ref.id] : []))),
					buys: features.flatMap((f) => f.parts.filter(isBought)),
					unlocks: features.flatMap(({ target, feature, parts }) => {
						const others = parts.filter((p) => !isBought(p));
						// Its name says no more than what can be bought.
						if (others.length === 0 && parts.length > 0 && !feature?.use) return [];
						// Without a name, a use or a part nobody learns anything from it. How many there are is said once.
						if (feature && !feature.use && parts.length === 0 && feature.name.state !== 'resolved') {
							unnamed++;
							return [];
						}
						return [{ target: feature ? { state: 'not_given' as const } : target, feature: feature && { name: feature.name, use: feature.use }, parts: others }];
					}),
					usable: usable.filter((u) => u.of === id && u.level === l.level).map(({ ref }) => ({ state: 'resolved', ref }))
				};
			})
		};
	});
	const loose = questsOf(own.ids.filter((id) => !listed.has(id)));
	return { friendships, loose, always, goods, unnamed, texts: await textsOf(source, [friendships, loose, always, goods, people.map((ref) => ({ ref }))], [], locale) };
}
