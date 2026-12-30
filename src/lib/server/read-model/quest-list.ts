import type { Locale } from '../../contracts/locales.ts';
import { edgeOf } from '../../contracts/quest-relations.ts';
import { OBJECTIVE_KINDS, type EntityRef, type Objective, type Quantity, type Target, type WebQuest } from '../../contracts/web.ts';
import { UNLOCK_CHOICES, type QuestConditions, type QuestWay, type ReadQuestConditions, type UnlockChoice } from '../../quest-address.ts';
import { MAX_RESULTS } from '../../search-address.ts';
import { entityKey, kindLists } from './lists.ts';
import { namesPage, textsOf, type KindList, type PageTexts, type Paging } from './read.ts';
import type { NearName } from './near.ts';
import type { NameHit } from './search.ts';
import type { Holder } from './outline.ts';
import type { PageSource, ProgressionOutline } from './source.ts';

const GOALS = [...OBJECTIVE_KINDS, 'unknown', 'not_given'] as const;
type Quest = { ref: EntityRef };

export type QuestListContent = {
	kind: 'quests';
	/** What was applied. */
	conditions: QuestConditions;
	ignored: boolean;
	/** What there is to choose from. */
	kinds: KindList[];
	givers: { ref: EntityRef; quests: number }[];
	goals: { goal: Objective['kind']; quests: number }[];
	/** Only what some quest opens up. */
	unlocks: { unlock: UnlockChoice; quests: number }[];
	/** What the text finds by the other half of the objectives: named, or only meeting a condition. With all other conditions. */
	other: { way: QuestWay; found: number } | null;
	/** If no name has the text in it: names written nearly like it that find a quest in the same way, without the other conditions. */
	near: NearName[];
	tooLong: boolean;
	rows: (Quest & { questKind: WebQuest['questKind']; giver: Target; match: NameHit['match'] } & Brings)[];
	total: number;
	/** Of these, without a name in any language: they come last. */
	unnamed: number;
	/** Without a name because it is withdrawn: also last. */
	notShown: number;
	/** Not among them, because their names are not for readers. */
	withheld: number;
	paging: Paging;
	texts: PageTexts;
};

/** What its tile shows besides the name. */
type Brings = {
	/** Things that it gives, each once. */
	gives: { target: Target; quantity: Quantity }[];
	/** How many more there are: also what is one of several things, or only meets a condition. */
	more: number;
	/** The level that lists it. `friend`: a friendship with the one who gives it. That of anyone else is not there, because the tile would not say whose. */
	level: { level: number; friend: boolean } | null;
};
/** On one tile. The rest is a number: the quest itself says all. */
const MOST = 4;
function bringsOf(quest: WebQuest | undefined, characterOf: Map<string, ProgressionOutline['character']>): Brings {
	const slots = quest?.rewards.flat() ?? [];
	const things = slots.flatMap((s) => (s.kind === 'target' && s.target.state === 'resolved' && !s.conditional ? [{ target: s.target, quantity: s.quantity }] : []));
	const once = [...new Map(things.map((t) => [`${entityKey(t.target.ref)}|${JSON.stringify(t.quantity)}`, t])).values()];
	const gives = once.slice(0, MOST);
	const giver = quest?.giver.state === 'resolved' ? quest.giver.ref.id : null;
	const levels = (quest?.progressions ?? []).flatMap(({ target, level }) => {
		const whose = target.state === 'resolved' ? characterOf.get(target.ref.id) : undefined;
		if (!whose) return [];
		if (whose.state !== 'resolved') return [{ level, friend: false }];
		return whose.ref.id === giver ? [{ level, friend: true }] : [];
	});
	return { gives, more: once.length - gives.length + slots.length - things.length, level: levels.length === 1 ? levels[0]! : null };
}

type FoundQuests = { ids: string[]; other: string[] | null; near: NearName[]; matches?: Map<string, NameHit['match']> };
/**
 * The quests that the text finds. `other`: by the other half of what objectives ask for. The levels of a person are
 * found by the name of the person, because an objective about them names nothing else.
 */
async function findQuests(source: PageSource, { text, way }: QuestConditions, locale: Locale): Promise<FoundQuests> {
	const types = way === 'name' ? (['quest'] as const) : way === 'unlock' ? (['item'] as const) : (['item', 'character', 'quest', 'landmark'] as const);
	const { hits } = await source.search.find({ text, types, categories: [], method: null, locale, offset: 0, limit: MAX_RESULTS, bare: way !== 'name' });
	const relation = way === 'unlock' ? 'quest_unlock' : 'quest_goal';
	/** What only meets a condition is said to do so, and is found in another way. */
	const inWay = (h: Holder) => way === 'unlock' || h.named === (way === 'goal');
	const levelsOf = async (people: Set<string>) =>
		way === 'unlock' || people.size === 0
			? new Map<string, string>()
			: new Map((await source.progressions()).flatMap(({ id, character: c }) => (c.state === 'resolved' && people.has(c.ref.id) ? [[id, c.ref.id]] : [])));
	const ids = hits.map((h) => h.ref.id);
	if (ids.length === 0) {
		const fits = async (things: string[]) => {
			const levels = await levelsOf(new Set(things));
			return new Set((await source.held(relation, [...things, ...levels.keys()])).filter(inWay).map((h) => levels.get(h.thing) ?? h.thing));
		};
		return { ids, other: null, near: await source.search.near({ text, types, locale, ...(way !== 'name' && { fits }) }) };
	}
	if (way === 'name') return { ids, other: null, near: [], matches: new Map(hits.map((h) => [h.ref.id, h.match])) };
	const levels = await levelsOf(new Set(hits.flatMap((h) => (h.ref.type === 'character' ? h.ref.id : []))));
	const holders = await source.holders(relation, [...ids, ...levels.keys()]);
	const of = (which: boolean) => holders.filter((h) => inWay(h) === which).map((h) => h.id);
	return { ids: of(true), other: way === 'unlock' ? null : of(false), near: [] };
}

/** null: there is no such page. */
export async function readQuests(
	source: PageSource,
	{ ignored, tooLong, ...read }: ReadQuestConditions,
	locale: Locale,
	page: number
): Promise<QuestListContent | null> {
	const { kinds: counts, givers, links, levels, days, goals: byGoal, recipes } = await source.questOutline();
	const kinds = kindLists(counts);
	const goals = GOALS.map((goal) => ({ goal, quests: byGoal[goal]?.length ?? 0 })).filter((g) => g.quests > 0);
	const opening = { recipe: recipes, completion: [...new Set(links.flatMap((l) => (l.kind === 'completion' ? l.to : [])))] };
	const unlocks = UNLOCK_CHOICES.map((unlock) => ({ unlock, quests: opening[unlock].length })).filter((u) => u.quests > 0);
	// Without a recipe among the rewards, such a search could only say that nothing was found.
	const canFind = read.way !== 'unlock' || opening.recipe.length > 0;
	const conditions: QuestConditions = {
		kind: kinds.some((k) => k.questKind === read.kind) ? read.kind : null,
		giver: givers.some((g) => g.id === read.giver) ? read.giver : null,
		linked: read.linked,
		goal: goals.some((g) => g.goal === read.goal) ? read.goal : null,
		unlock: unlocks.some((u) => u.unlock === read.unlock) ? read.unlock : null,
		text: canFind ? read.text : '',
		way: canFind ? read.way : 'name'
	};
	const connected = new Set(links.map(edgeOf).flatMap((e) => [e.from, e.to]));
	const idsWith = { quest: [...connected], level: levels, days };
	const byText = conditions.text === '' ? null : tooLong ? { ids: [], other: null, near: [], matches: undefined } : await findQuests(source, conditions, locale);
	const limits = [
		conditions.linked && idsWith[conditions.linked],
		conditions.goal && byGoal[conditions.goal]!,
		conditions.unlock && opening[conditions.unlock]
	].filter((ids) => ids !== null);
	const filterBy = (text: string[] | null | undefined) => {
		const [first, ...rest] = [...limits, ...(text ? [text] : [])].map((ids) => new Set(ids));
		return {
			type: 'quest' as const,
			...(conditions.kind && { questKind: conditions.kind }),
			...(conditions.giver && { giver: conditions.giver }),
			...(first && { ids: [...rest.reduce((left, ids) => left.intersection(ids), first)] })
		};
	};
	const found = await namesPage(source, filterBy(byText?.ids), locale, page);
	if (!found) return null;
	const other = byText?.other?.length ? (await source.names(filterBy(byText.other), locale, 0, 0)).total : 0;
	const facts = new Map((await source.resultFacts(found.refs)).map((f) => [entityKey(f.ref), f.quest!]));
	const whole = new Map((await source.entities(found.refs)).flatMap((e) => (e.type === 'quest' ? [[e.id, e] as const] : [])));
	const characterOf = new Map((await source.progressions()).map((p) => [p.id, p.character]));
	const rows = found.refs.map((ref) => ({ ref, ...facts.get(entityKey(ref))!, ...bringsOf(whole.get(ref.id), characterOf), match: byText?.matches?.get(ref.id) ?? null }));
	const people = givers.map(({ id, quests }) => ({ ref: { type: 'character' as const, id }, quests }));
	return {
		kind: 'quests',
		conditions,
		ignored:
			ignored ||
			!canFind ||
			conditions.kind !== read.kind ||
			conditions.giver !== read.giver ||
			conditions.goal !== read.goal ||
			conditions.unlock !== read.unlock,
		tooLong,
		kinds,
		givers: people,
		goals,
		unlocks,
		other: other > 0 ? { way: conditions.way === 'goal' ? 'goal_condition' : 'goal', found: other } : null,
		near: byText?.near ?? [],
		rows,
		total: found.total,
		unnamed: found.unnamed,
		notShown: found.notShown,
		withheld: found.withheld,
		paging: found.paging,
		texts: await textsOf(source, [rows, kinds, people], [], locale)
	};
}
