import { describe, expect, it } from 'vitest';
import type { Article } from '../../src/lib/contracts/articles.ts';
import type { EntityRef, Objective, Target, TextRow, WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { neededFor, peopleOf } from '../../src/lib/path-needs.ts';
import type { GuideContent } from '../../src/lib/server/editorial/guide.ts';
import { sampleArticles } from '../../src/lib/server/editorial/sample.ts';
import { createArticleSource } from '../../src/lib/server/editorial/source.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import type { Reader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const quest = (id: string): EntityRef => ({ type: 'quest', id });
const to = (ref: EntityRef): Target => ({ state: 'resolved', ref });
const goal = (position: number, stage: number, over: Partial<Objective> = {}): Objective => ({
	position,
	stage,
	order: position,
	kind: 'finish_quest',
	target: { state: 'not_given' },
	targetTags: [],
	targetMatches: null,
	hintArgs: null,
	things: [],
	numbers: [],
	level: null,
	quantity: { state: 'given', value: 1 },
	...over
});
const finish = (position: number, stage: number, id: string) => goal(position, stage, { target: to(quest(id)) });
const needs = (goals: Objective[]): WebQuest['completionRequires'] =>
	goals.flatMap(({ kind, stage, target, quantity }) => (kind === 'finish_quest' ? [{ stage, target, conditional: false, tags: [], quantity }] : []));
const make = (id: string, objectives: Objective[] = [], over: Partial<WebQuest> = {}): WebQuest => ({
	type: 'quest',
	id,
	questKind: 'campaign',
	giver: { state: 'not_given' },
	acceptCondition: 'unknown',
	repeatRule: 'unknown',
	errandGroup: null,
	objectives,
	completionRequires: needs(objectives),
	progressions: [],
	rewards: [],
	...over
});
const days = (id: string, position: number): WebQuest['calendarGuidance'] => ({
	state: 'confirmed_source',
	reasons: [],
	value: [{ expression: 'next_calendar_day', target: to(quest(id)), part: { kind: 'objective', position }, field: 'hint' }]
});
/** The guidance: 903 and 904 in any order, then a day, then 905, then a line without a quest. */
const guidance = [finish(0, 0, '903'), finish(1, 0, '904'), goal(2, 1, { kind: 'own_item' }), finish(3, 2, '905'), goal(4, 3, { kind: 'special_condition' })];
const item: Target = to({ type: 'item', id: '1' });
const person: Target = to({ type: 'character', id: '3' });
const quests: WebQuest[] = [
	make('901', [
		goal(0, 0, { kind: 'talk', target: person }),
		goal(1, 1, { kind: 'own_item', target: item, quantity: { state: 'given', value: 2 } }),
		goal(2, 2, { kind: 'deliver', target: item, quantity: { state: 'given', value: 5 } }),
		goal(3, 3, { kind: 'interact' }),
		goal(4, 4, { kind: 'interact' })
	], {
		opens: { state: 'candidate', reasons: [], value: [{ as: 'step', stage: 1, unlock: { state: 'not_given', feature: { name: { state: 'resolved', label: 3 }, opens: null, use: null } } }] }
	}),
	make('902'),
	make('903'),
	make('904'),
	make('905'),
	make('906'),
	make('907', [goal(0, 0, { kind: 'interact' })], { calendarGuidance: days('907', 0) }),
	make('910', guidance, {
		questKind: 'side_quest',
		guideSteps: {
			state: 'confirmed_source',
			reasons: [],
			value: [
				{ stage: 0, quests: [to(quest('903')), to(quest('904'))] },
				{ stage: 1, quests: [] },
				{ stage: 2, quests: [to(quest('905'))] },
				{ stage: 3, quests: [] }
			]
		},
		calendarGuidance: days('910', 2)
	}),
	make('911', ['901', '902', '904', '906', '903', '905'].map((id, i) => finish(i, i, id)))
];
const row = (id: string, field: TextRow['field'], text: string, position: number | null = null): TextRow => ({
	ref: quest(id),
	part: position === null ? null : { kind: 'objective', position },
	field,
	locale: 'en',
	text
});
const texts = [
	...quests.map(({ id }) => row(id, 'name', `Path ${id}`)),
	row('901', 'description', 'Begin at the well.'),
	row('901', 'hint', 'Talk at the well.', 0),
	row('901', 'hint', 'Follow the road.', 3),
	row('901', 'hint', 'Follow the road.', 4),
	row('907', 'hint', 'Come back tomorrow.', 0),
	row('910', 'hint', 'Help at the mill.', 0),
	row('910', 'hint', 'Once a day has passed, go on.', 2),
	row('910', 'hint', 'Rise in the house.', 4)
];
const withPath = (over: (q: WebQuest) => WebQuest | null = (q) => q): WebProjection => ({
	...sample,
	entities: [...sample.entities, ...quests.flatMap((q) => over(q) ?? [])],
	texts: [...sample.texts, ...texts]
});
const readerOf = (projection: WebProjection): Reader => ({ read: (use) => use(createMemorySource(projection)), close: async () => {} });
const reader = readerOf(withPath());
const guide = async (query = '', from = reader, articles?: Article[]) => {
	const page = await openPage(`/en/guide/start${query}`, from, ...(articles ? [createArticleSource(articles, true)] : []));
	return { ...page, path: (page.data?.content as GuideContent | undefined)?.path };
};
const m = MESSAGES.en.firstSteps;
const summaries = (body: Element) => elements(body, 'summary').map(textOf).filter((t) => t.includes('Path 9'));

describe('the path through the first quests', () => {
	it('begins with the list of the game, goes on with its guidance, and keeps the rest apart', async () => {
		const { path } = await guide();
		expect(path!.parts.map((p) => p.entries.map((e) => e.step?.ref.id ?? null))).toEqual([['901', '902', '903', '904'], ['905', null]]);
		expect(path!.parts.flatMap((p) => p.entries.map((e) => e.together))).toEqual([false, false, true, true, false, false]);
		expect(path!.beside.map((s) => s.ref.id)).toEqual(['906']);
		// Those of the sample are among them.
		expect(path!.waiting.map((s) => s.ref.id)).toContain('907');
		expect([path!.guide.id, path!.list?.id]).toEqual(['910', '911']);
	});
	it('waits only where the guidance of the game does, in its words, and says no number of days', async () => {
		const { body, path } = await guide();
		expect(path!.parts.map((p) => p.wait?.expression ?? null)).toEqual([null, 'next_calendar_day']);
		const text = textOf(body);
		expect(text).toContain(m.waits(1));
		expect(text.indexOf('Once a day has passed, go on.')).toBeGreaterThan(text.indexOf('Path 904'));
		expect(text.indexOf('Once a day has passed, go on.')).toBeLessThan(text.indexOf('Path 905'));
		const without = await guide('', readerOf(withPath((q) => ({ ...q, calendarGuidance: null }))));
		expect(textOf(without.body)).not.toContain(m.wait);
		expect(textOf(without.body)).toContain('Once a day has passed, go on.');
	});
	it('opens the next step alone, with what it needs, whom, where, and what it may open', async () => {
		const { body } = await guide();
		const open = elements(body, 'details').filter((d) => 'open' in d.attributes);
		expect(open).toHaveLength(1);
		const text = textOf(open[0]!);
		for (const words of ['1. Path 901', 'Begin at the well.', m.needs, m.people, 'Talk at the well.', m.opens]) expect(text).toContain(words);
		// A line that the game repeats is said once.
		expect(text.split('Follow the road.')).toHaveLength(2);
		const links = elements(open[0]!, 'a').map((a) => a.attributes.href);
		expect(links).toEqual(expect.arrayContaining(['/en/items/1', '/en/guide/quests/901', '/en/guide/start?after=901#next']));
		expect(text).toContain(MESSAGES.en.systems.mark.candidate);
	});
	it('goes on after the quest in the address, and folds away what is done', async () => {
		const { body } = await guide('?after=903');
		const open = elements(body, 'details').filter((d) => 'open' in d.attributes);
		expect(textOf(open[0]!)).toContain('4. Path 904');
		expect(summaries(body).some((s) => s.includes('Path 901'))).toBe(false);
		expect(textOf(body)).toContain(m.done(3));
		expect(elements(body, 'ol').map((o) => o.attributes.start)).toContain('4');
		const end = await guide('?after=905');
		expect(textOf(end.body)).toContain('Rise in the house.');
	});
	it('begins anew for a quest that is not on the path, and has no page for what is no number', async () => {
		expect((await guide('?after=1')).path!.next).toBe(0);
		for (const query of ['?after=', '?after=x', '?after=901&place=village']) expect((await guide(query)).status, query).toBe(404);
	});
	it('takes its words from the approved article that begins with the quest, and from no other part of it', async () => {
		const article = structuredClone(sampleArticles[0]!);
		const { id } = article.sections[0]!.blocks.find((b) => b.kind === 'text')!;
		for (const w of article.words) w.texts[id] = [{ term: quest('901') }, ' asks for five seeds.'];
		const { body, data } = await guide('', reader, [article]);
		const open = elements(body, 'details').find((d) => 'open' in d.attributes)!;
		expect(textOf(open)).toContain('Path 901 asks for five seeds.');
		expect(elements(open, 'a').map((a) => a.attributes.href)).toContain('/en/guide/start?place=village');
		for (const w of article.words) w.texts[id] = ['Before ', { term: quest('901') }, ' asks for five seeds.'];
		expect(JSON.stringify((await guide('', reader, [article])).data)).not.toContain('asks for five seeds');
		expect(JSON.stringify(data)).toContain('asks for five seeds');
	});
	it('does without the list, and shows no path without a guidance', async () => {
		const alone = await guide('', readerOf(withPath((q) => (q.id === '911' ? null : q))));
		expect(alone.path!.list).toBeNull();
		expect(alone.path!.parts[0]!.entries.map((e) => e.step?.ref.id)).toEqual(['903', '904']);
		const none = await guide('', readerOf({ ...sample, entities: sample.entities.map((e) => (e.type === 'quest' ? { ...e, guideSteps: null } : e)) }));
		expect(none.path).toBeNull();
		expect(textOf(none.body)).not.toContain(m.title);
	});
	it('says what is not confirmed, in both languages of the interface', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const text = textOf((await openPage(`/${locale}/guide/start`, reader)).body);
			for (const words of [MESSAGES[locale].firstSteps.sureAccept, MESSAGES[locale].firstSteps.sureOpens, MESSAGES[locale].firstSteps.waitNote]) expect(text).toContain(words);
		}
	});
});

describe('what a step needs', () => {
	const path = (over: Partial<Objective>, only: Target | null = null) => ({ ...goal(0, 0, over), only });
	it('names a thing once, with the highest number', () => {
		const all = [path({ kind: 'own_item', target: item, quantity: { state: 'given', value: 2 } }), path({ kind: 'deliver', target: item, quantity: { state: 'given', value: 5 } })];
		expect(neededFor({ goals: all }).map((g) => g.quantity)).toEqual([{ state: 'given', value: 5 }]);
	});
	it('takes the one thing that meets a condition, and leaves out what is not known', () => {
		expect(neededFor({ goals: [path({ kind: 'own_item' }, item)] }).map((g) => g.target)).toEqual([item]);
		expect(neededFor({ goals: [path({ kind: 'own_item' }), path({ kind: 'harvest', target: item })] })).toEqual([]);
	});
	it('names everybody once', () => {
		expect(peopleOf({ giver: person, goals: [path({ kind: 'talk', target: person }), path({ kind: 'talk' })] })).toEqual([person]);
	});
});
