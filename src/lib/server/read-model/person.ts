import type { Locale } from '../../contracts/locales.ts';
import type { Feature, OpenedPart } from '../../contracts/openings.ts';
import type { EntityRef, Quantity, Slot, Target } from '../../contracts/web.ts';
import { pointsUpTo } from '../../progressions.ts';
import { textsOf, type PageTexts } from './read.ts';
import type { PageSource } from './source.ts';

/** `rewards`: one list for each table, as the quest has them. */
export type PersonQuest = { ref: EntityRef; friend: boolean; rewards: Slot[][] };
/** What comes with one level of a friendship, each kind for itself. Nothing here says that one kind is another. */
export type PersonLevel = {
	level: number;
	points: Quantity;
	/** Together with all levels before. null: one of them is not stated. */
	sum: number | null;
	/** Given when the level is reached. */
	given: Slot[];
	/** Listed at the level, with what finishing them gives. */
	quests: PersonQuest[];
	/** What can be bought or traded from then on: how much, and which things if the release says it. */
	buys: OpenedPart[];
	/** Recipes, functions and all else that is unlocked. `parts`: without what is in `buys`. */
	unlocks: { target: Target; feature: Pick<Feature, 'name' | 'use'> | null; parts: OpenedPart[] }[];
};
export type Person = {
	friendships: { id: string; levels: PersonLevel[] }[];
	/** Friend quests of this person that no level lists. */
	loose: PersonQuest[];
	texts: PageTexts;
};
/** Those with a friendship, in the order of the release. */
export type People = { people: EntityRef[]; texts: PageTexts };

/** More than anybody gives. */
const ALL = 1000;
const isBought = ({ what }: OpenedPart) => what === 'shop_items' || what === 'resource_trades';

export async function readPeopleWithLevels(source: PageSource, locale: Locale): Promise<People> {
	const ids = (await source.progressions()).flatMap(({ progressionKind, character: c }) => (progressionKind === 'character' && c.state === 'resolved' ? [c.ref.id] : []));
	const people = [...new Set(ids)].map((id): EntityRef => ({ type: 'character', id }));
	return { people, texts: await textsOf(source, people.map((ref) => ({ ref })), [], locale) };
}

/** `progressions`: those that the person names. */
export async function readPerson(source: PageSource, person: string, progressions: Target[], locale: Locale): Promise<Person> {
	const records = (await source.progressionRecords(progressions.flatMap((t) => (t.state === 'resolved' ? [t.ref.id] : [])))).map((r) => r.record).filter((r) => r.progressionKind === 'character');
	const listed = new Set(records.flatMap((r) => r.levels.flatMap((l) => l.quests.flatMap((t) => (t.state === 'resolved' ? [t.ref.id] : [])))));
	const own = await source.names({ type: 'quest', questKind: 'friendship_arc', giver: person }, locale, 0, ALL);
	const quests = new Map(
		(await source.entities([...new Set([...listed, ...own.ids])].map((id) => ({ type: 'quest', id })))).flatMap((e) =>
			e.type === 'quest' ? [[e.id, { ref: { type: 'quest', id: e.id }, friend: e.questKind === 'friendship_arc', rewards: e.rewards } satisfies PersonQuest] as const] : []
		)
	);
	const questsOf = (ids: string[]) => [...new Set(ids)].flatMap((id) => quests.get(id) ?? []);
	const friendships = records.map(({ id, levels }) => {
		const sums = pointsUpTo(levels);
		return {
			id,
			levels: levels.map((l, i): PersonLevel => {
				const features = l.unlocks.map((unlock) => ({ target: unlock, feature: unlock.feature ?? null, parts: unlock.feature?.opens ?? [] }));
				return {
					level: l.level,
					points: l.points,
					sum: sums[i]!,
					given: l.rewards ?? [],
					quests: questsOf(l.quests.flatMap((t) => (t.state === 'resolved' ? [t.ref.id] : []))),
					buys: features.flatMap((f) => f.parts.filter(isBought)),
					unlocks: features.flatMap(({ target, feature, parts }) => {
						const others = parts.filter((p) => !isBought(p));
						// Its name says no more than what can be bought.
						if (others.length === 0 && parts.length > 0 && !feature?.use) return [];
						return [{ target: feature ? { state: 'not_given' as const } : target, feature: feature && { name: feature.name, use: feature.use }, parts: others }];
					})
				};
			})
		};
	});
	const loose = questsOf(own.ids.filter((id) => !listed.has(id)));
	return { friendships, loose, texts: await textsOf(source, [friendships, loose], [], locale) };
}
