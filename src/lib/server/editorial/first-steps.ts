import type { GuidePlace, PublishedArticle } from '../../contracts/articles.ts';
import { edgeOf, type CalendarEntry, type CalendarGuidance } from '../../contracts/quest-relations.ts';
import type { StatedPeriod } from '../../contracts/recorded.ts';
import type { QuestOpenings } from '../../contracts/openings.ts';
import type { EntityRef, Objective, Target, WebQuest } from '../../contracts/web.ts';
import { openedBy, type OpenedFeature } from '../read-model/openings.ts';
import type { PageSource } from '../read-model/source.ts';
import type { ShownArticle, ShownBlock } from './show.ts';

/*
 * The path through the first quests. No order is made up here. The game has two lists of its own: the guidance, a quest
 * whose stages point to other quests, and a quest that only asks to finish others, one after the other. Neither
 * says when a quest can be accepted.
 */

export type PathGoal = Pick<Objective, 'position' | 'stage' | 'kind' | 'target' | 'targetTags' | 'hintArgs' | 'quantity' | 'required'> & {
	/** The one published thing that meets the condition, if there is exactly one. */
	only: Target | null;
};
/** An objective of the guidance, whose hint says where to go. */
export type GuideLine = { quest: EntityRef; goal: PathGoal };
export type PathStep = {
	ref: EntityRef;
	giver: Target;
	goals: PathGoal[];
	days: CalendarEntry[];
	periods?: StatedPeriod[] | undefined;
	opens: NonNullable<QuestOpenings['opens']> | null;
	/** What an approved article says about it, and where. */
	told: { place: GuidePlace; lang: ShownArticle['lang']; blocks: ShownBlock[] }[];
};
export type PathEntry = {
	line: GuideLine | null;
	/** null: the guidance names no quest here. */
	step: PathStep | null;
	/** One of several in the same stage of the guidance, which gives them no order. */
	together: boolean;
};
/** `wait`: words of the guidance about days, before anything of this part. `line`: only if no entry has them. */
export type PathPart = { wait: { expression: CalendarEntry['expression']; ends?: CalendarEntry['ends']; line: GuideLine | null } | null; entries: PathEntry[] };
export type FirstSteps = {
	guide: EntityRef;
	/** The quest that asks for all the first ones. */
	list: EntityRef | null;
	parts: PathPart[];
	/** The place in all entries where the reader goes on. */
	next: number;
	/** Of the list, but not in the guidance. */
	beside: PathStep[];
	/** Other quests of which a text speaks of days. */
	waiting: PathStep[];
	/** What somebody can do afterwards that the game names, and what opens it. */
	features: OpenedFeature[];
};

const questRef = (id: string): EntityRef => ({ type: 'quest', id });
const idOf = (target: Target) => (target.state === 'resolved' && target.ref.type === 'quest' ? target.ref.id : null);
const goalOf = ({ position, stage, kind, target, targetTags, targetMatches, hintArgs, quantity, required }: Objective): PathGoal => ({
	position,
	stage,
	kind,
	target,
	targetTags,
	hintArgs,
	quantity,
	...(required && { required }),
	only: targetMatches?.length === 1 ? targetMatches[0]! : null
});
const daysOf = (guidance: CalendarGuidance | null | undefined) => guidance?.value ?? [];
const inOrder = (goals: Objective[]) => [...goals].sort((a, b) => a.stage - b.stage || a.position - b.position);

/** The quests that only ask to finish others, one in each stage, in this order. null: it is no such list. */
function listOf(quest: WebQuest): string[] | null {
	const goals = inOrder(quest.objectives);
	const ids = goals.flatMap((o) => (o.kind === 'finish_quest' && idOf(o.target)) || []);
	const stages = new Set(goals.map((o) => o.stage));
	return goals.length > 1 && ids.length === goals.length && stages.size === goals.length ? ids : null;
}

/** Without words: what the articles say is added by `tellSteps`. null: the release has no guidance. */
export async function readFirstSteps(source: PageSource, after: string | null): Promise<FirstSteps | null> {
	const { links, days } = await source.questOutline();
	const edges = links.map(edgeOf);
	const countOf = (kind: string) => {
		const found = new Map<string, Set<string>>();
		for (const e of edges) if (e.kind === kind) found.set(e.to, (found.get(e.to) ?? new Set()).add(e.from));
		return found;
	};
	const guides = [...countOf('guide_step')].sort(([a, x], [b, y]) => y.size - x.size || Number(a) - Number(b));
	const [chosen] = guides;
	if (!chosen) return null;
	const guided = chosen[1];
	const lists = [...countOf('completion_requires')].filter(([id, all]) => id !== chosen[0] && all.size > 1 && all.intersection(guided).size > 1).map(([id]) => id);
	const read = async (ids: string[]) =>
		new Map((await source.entities([...new Set(ids)].map(questRef))).flatMap((e) => (e.type === 'quest' ? [[e.id, e] as const] : [])));
	const heads = await read([chosen[0], ...lists]);
	const guide = heads.get(chosen[0]);
	if (!guide) return null;
	const listed = lists
		.flatMap((id) => {
			const quest = heads.get(id);
			const ids = quest && listOf(quest);
			return ids ? [{ id, ids }] : [];
		})
		.sort((a, b) => b.ids.length - a.ids.length || Number(a.id) - Number(b.id))[0];

	const inGuide = new Set(guided);
	const start = listed ? listed.ids.findIndex((id) => inGuide.has(id)) : 0;
	const before = listed?.ids.slice(0, start) ?? [];
	const beside = (listed?.ids.slice(start) ?? []).filter((id) => !inGuide.has(id));
	const onPath = new Set([...before, ...beside, ...inGuide, guide.id]);
	const waiting = days.filter((id) => !onPath.has(id));
	const quests = await read([...before, ...inGuide, ...beside, ...waiting]);
	const stepOf = (id: string): PathStep[] => {
		const quest = quests.get(id);
		if (!quest) return [];
		return [
			{ ref: questRef(id), giver: quest.giver, goals: inOrder(quest.objectives).map(goalOf), days: daysOf(quest.calendarGuidance), ...(quest.statedPeriods && { periods: quest.statedPeriods }), opens: quest.opens ?? null, told: [] }
		];
	};

	const lines = inOrder(guide.objectives).map((o): GuideLine => ({ quest: questRef(guide.id), goal: goalOf(o) }));
	const waits = new Map(
		daysOf(guide.calendarGuidance).flatMap(({ part, target, expression, ends }) =>
			part?.kind === 'objective' && idOf(target) === guide.id ? [[part.position, { expression, ...(ends && { ends }) }] as const] : []
		)
	);
	const parts: PathPart[] = [{ wait: null, entries: before.flatMap(stepOf).map((step) => ({ line: null, step, together: false })) }];
	const stages = guide.guideSteps?.value ?? [];
	const all = [...new Set([...stages.map((s) => s.stage), ...lines.map((l) => l.goal.stage)])].sort((a, b) => a - b);
	for (const stage of all) {
		const own = lines.filter((l) => l.goal.stage === stage);
		const ids = (stages.find((s) => s.stage === stage)?.quests ?? []).flatMap((t) => idOf(t) ?? []);
		const free = own.filter((l) => !ids.includes(idOf(l.goal.target) ?? ''));
		const wait = own.map((l) => waits.get(l.goal.position)).find((e) => e !== undefined);
		if (wait) {
			const said = free.find((l) => waits.has(l.goal.position)) ?? null;
			if (said) free.splice(free.indexOf(said), 1);
			parts.push({ wait: { ...wait, line: said }, entries: [] });
		}
		const entries = [
			...ids.flatMap(stepOf).map((step) => ({ line: own.find((l) => idOf(l.goal.target) === step.ref.id) ?? null, step })),
			...free.map((line) => ({ line, step: null }))
		];
		parts.at(-1)!.entries.push(...entries.map((e) => ({ ...e, together: entries.length > 1 })));
	}
	const entries = parts.flatMap((p) => p.entries);
	const { features } = openedBy(await source.openings());
	const steps = new Set([...entries.flatMap((e) => e.step?.ref.id ?? []), ...beside]);
	return {
		guide: questRef(guide.id),
		list: listed ? questRef(listed.id) : null,
		parts,
		next: after === null ? 0 : entries.findIndex((e) => e.step?.ref.id === after) + 1,
		beside: beside.flatMap(stepOf),
		waiting: waiting.flatMap(stepOf),
		features: features.filter(
			({ feature, by }) =>
				feature.use !== null ||
				(feature.name.state === 'resolved' && by.some(({ opener: o }) => o.target.state === 'resolved' && o.target.ref.type === 'quest' && steps.has(o.target.ref.id)))
		)
	};
}
export const stepsOf = ({ parts, beside, waiting }: FirstSteps): PathStep[] => [
	...parts.flatMap((p) => p.entries.flatMap((e) => e.step ?? [])),
	...beside,
	...waiting
];

/** The quest that a text of an article is about: the one it begins with. */
function subjectOf(article: PublishedArticle, block: string): string | null {
	const first = article.words.find((w) => w.texts[block])?.texts[block]?.find((p) => typeof p !== 'string' || p.trim() !== '');
	return first && typeof first !== 'string' && first.term.type === 'quest' ? first.term.id : null;
}
/** Of an article only the sections and blocks that are about one of these quests. */
export const aboutSteps = <A extends PublishedArticle>(article: A, steps: PathStep[]): A['sections'] => {
	const ids = new Set(steps.map((s) => s.ref.id));
	return article.sections.flatMap((s) => {
		const blocks = s.blocks.filter((b) => b.kind === 'text' && ids.has(subjectOf(article, b.id) ?? ''));
		return blocks.length > 0 ? [{ ...s, blocks }] : [];
	});
};
export function tellSteps(steps: PathStep[], articles: { article: PublishedArticle; place: GuidePlace; shown: ShownArticle }[]) {
	for (const step of steps)
		for (const { article, place, shown } of articles) {
			const blocks = (shown.sections ?? []).flatMap((s) => s.blocks).filter((b) => subjectOf(article, b.id) === step.ref.id);
			if (blocks.length > 0) step.told.push({ place, lang: shown.lang, blocks });
		}
}
