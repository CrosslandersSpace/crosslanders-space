import { describe, expect, it } from 'vitest';
import { columnsOf, groupsOf, questsOf } from '../../src/lib/contracts/quest-graph.ts';
import {
	connectionsOf,
	edgeOf,
	edgesOf,
	linkedQuest,
	QUEST_RELATION_KINDS,
	statedKind,
	type LinkedQuest,
	type QuestEdge
} from '../../src/lib/contracts/quest-relations.ts';
import type { Target, WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { ALL_QUESTS, questQuery, readMapPlace, readQuestConditions, UNLOCK_CHOICES } from '../../src/lib/quest-address.ts';
import { draw, wrap } from '../../src/lib/quest-drawing.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { readQuestMap, readQuests } from '../../src/lib/server/read-model/quest-list.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { elements, textOf, within, type Element } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const en = MESSAGES.en;
const FREE = { ...ALL_QUESTS, ignored: false, tooLong: false };
const to = (id: string): Target => ({ state: 'resolved', ref: { type: 'quest', id } });
const edge = (from: string, to: string, kind: QuestEdge['kind'] = 'completion_requires'): QuestEdge => ({ kind, from, to, stage: null });
const chain = (...pairs: string[]) => pairs.map((p) => edge(p[0]!, p[1]!));
const linked = (id: string, over: Partial<LinkedQuest>): LinkedQuest => ({ id, completionRequires: [], progressions: [], guide: [], relations: [], days: false, ...over });
const needs = (id: string, ...others: string[]) =>
	linked(id, { completionRequires: others.map((o, stage) => ({ stage, target: to(o), conditional: false, tags: null, quantity: { state: 'given', value: 1 } })) });

describe('the connections of a quest', () => {
	it('are stated once and found at the other end', () => {
		const at = (id: string, over: Partial<WebQuest>): WebQuest => ({ ...(sample.entities.find((e) => e.type === 'quest' && e.id === '82') as WebQuest), id, ...over });
		const { completionRequires } = needs('2', '1', '1');
		const guideSteps = { state: 'candidate' as const, reasons: [], value: [{ stage: 0, quests: [to('1'), to('2')] }, { stage: 1, quests: [to('1')] }] };
		const all = [at('1', {}), at('2', { completionRequires }), at('3', { guideSteps }), at('4', { relations: [{ kind: 'narrative_transition', target: to('1') }, { kind: 'unknown', target: to('2') }] })];
		expect(referencesOf(all).map((r) => [r.kind, r.from.id, r.to.id, r.state])).toEqual([
			['completion', '2', '1', null],
			['guide_step', '3', '1', 'candidate'],
			['guide_step', '3', '2', 'candidate'],
			['narrative_transition', '4', '1', null],
			['unknown_relation', '4', '2', null]
		]);
		const links = referencesOf(all).map((r) => edgeOf({ kind: r.kind as never, from: r.from.id, to: r.to.id }));
		expect(links.map((e) => `${e.from}>${e.to}`)).toEqual(['1>2', '1>3', '2>3', '4>1', '4>2']);
		// The page of the quest that names another one for two stages keeps both.
		expect(connectionsOf(linkedQuest(all[1]!))).toMatchObject([{ kind: 'completion_requires', direction: 'to', rows: [{ stage: 0 }, { stage: 1 }] }]);
		expect(connectionsOf(linkedQuest(all[0]!))).toEqual([]);
	});
	it('of a guidance keep a stage without a quest, and join no steps with each other', () => {
		const guide = linked('9', { guide: [{ stage: 0, quests: [to('1'), to('2')] }, { stage: 1, quests: [] }, { stage: 2, quests: [to('3')] }] });
		expect(connectionsOf(guide)[0]!.rows.map((r) => [r.stage, r.target])).toEqual([[0, to('1')], [0, to('2')], [1, null], [2, to('3')]]);
		const edges = edgesOf([guide]);
		expect(edges.map((e) => [e.from, e.to, e.stage])).toEqual([['1', '9', 0], ['2', '9', 0], ['3', '9', 2]]);
		// It says no order of them and of its own quest.
		expect(columnsOf(edges).columns).toEqual([['1', '9', '2', '3']]);
		// Quests that it also needs for its completion make no circle.
		const both = { ...guide, completionRequires: needs('9', '1', '2').completionRequires };
		expect(columnsOf(edgesOf([both])).circles).toEqual([]);
		expect(edgesOf([both])).toHaveLength(5);
	});
	it('of a kind that this version does not know stay, as one of an unknown kind', () => {
		const later = { id: '1', relations: [{ kind: 'invented_later', target: to('2') }, { kind: 'toString', target: { state: 'not_given' as const } }] };
		const own = linkedQuest(later)!;
		expect(own.relations.map((r) => r.kind)).toEqual(['unknown', 'unknown']);
		expect(connectionsOf(own)[0]).toMatchObject({ kind: 'unknown', direction: 'from', rows: [{ target: to('2') }, { target: { state: 'not_given' } }] });
		expect(edgesOf([own])).toEqual([edge('1', '2', 'unknown')]);
		// These have a field of their own, with more than a target.
		for (const kind of ['completion_requires', 'guide_step', 'calendar_guidance', 'listed_at_level']) expect(statedKind(kind)).toBe('unknown');
	});
	it('are missing without a word about it only if nothing is stated', () => {
		expect(linkedQuest({ id: '1', completionRequires: null, progressions: [] })).toBeNull();
		expect(linkedQuest(needs('1', '2'))).not.toBeNull();
	});
	it('may leave the import, in words of the contract only', () => {
		expect(() => assertPublic({ ...sample, textStates: [] })).not.toThrow();
		const wrong = structuredClone(sample) as WebProjection;
		(wrong.entities.find((e) => e.type === 'quest' && e.id === '85') as WebQuest).relations![0]!.kind = 'int_kind' as never;
		expect(() => assertPublic(wrong)).toThrow('internal_text_in_projection');
	});
	it('have words for every kind and direction in both languages', () => {
		for (const { questMap } of Object.values(MESSAGES))
			for (const kind of QUEST_RELATION_KINDS)
				for (const direction of ['to', 'from'] as const) expect(questMap.relation[kind][direction]).toMatch(/\p{L}/u);
	});
});

describe('the groups and columns', () => {
	it('join what is connected, over any number of steps, the largest first', () => {
		const groups = groupsOf(chain('ab', 'cd', 'de', 'fe', 'gh'));
		expect(groups.map((g) => questsOf(g).sort().join(''))).toEqual(['cdef', 'ab', 'gh']);
		expect(groupsOf([])).toEqual([]);
	});
	it('put quests without a known order side by side', () => {
		expect(columnsOf(chain('ax', 'bx', 'cx', 'xy')).columns).toEqual([['a', 'b', 'c'], ['x'], ['y']]);
		// The longest chain counts.
		expect(columnsOf(chain('ac', 'ab', 'bc')).columns).toEqual([['a'], ['b'], ['c']]);
	});
	it('take no order from a connection of an unknown kind', () => {
		expect(columnsOf([edge('a', 'b', 'unknown'), edge('b', 'c', 'narrative_transition')]).columns).toEqual([['a', 'b'], ['c']]);
	});
	it('take no order and no circle from a guidance', () => {
		const steps = [edge('a', 'c', 'guide_step'), edge('c', 'a', 'guide_step'), edge('b', 'c', 'guide_step')];
		expect(columnsOf(steps)).toEqual({ columns: [['a', 'c', 'b']], circles: [] });
		// Beside a need the need alone counts.
		expect(columnsOf([...steps, edge('b', 'a')]).columns).toEqual([['c', 'b'], ['a']]);
	});
	it('are not broken by circles, and give them no beginning', () => {
		const { columns, circles } = columnsOf(chain('ab', 'bc', 'cb', 'cd', 'ee', 'ed'));
		expect(columns.map((c) => [...c].sort().join(''))).toEqual(['ae', 'bc', 'd']);
		expect(circles.map((c) => [...c].sort().join('')).sort()).toEqual(['bc', 'e']);
	});
	it('take a very long chain', () => {
		const long = Array.from({ length: 20_000 }, (_, i) => edge(String(i), String(i + 1)));
		expect(columnsOf(long).columns).toHaveLength(20_001);
		expect(groupsOf(long)).toHaveLength(1);
	});
});

describe('the drawing', () => {
	it('keeps the whole text, in lines of about one box', () => {
		for (const text of ['A rather long name of a quest for one line', 'とても長い名前のクエストは一行には収まりません', 'Donaudampfschifffahrtsgesellschaftskapitänsmütze', 'Mixed 名前 and words', 'A']) {
			expect(wrap(text).join('')).toBe(text);
			for (const line of wrap(text)) expect(line.trim().length).toBeLessThanOrEqual(24);
		}
		expect(wrap('とても長い名前のクエストは一行には収まりません').every((l) => l.length <= 11)).toBe(true);
	});
	it('has every quest and every connection, and no box on another or outside', () => {
		const edges = [...chain('ax', 'bx', 'cx', 'xy', 'ay', 'yz', 'zy', 'zz'), edge('a', 'x', 'guide_step'), edge('y', 'a', 'unknown'), edge('b', 'c', 'unknown')];
		const { columns } = columnsOf(edges);
		const { boxes, lines, width, height } = draw({ columns }, edges, (id) => (id === 'b' ? 6 : 1));
		expect(boxes.map((b) => b.id).sort()).toEqual(questsOf(edges).sort());
		expect(lines).toHaveLength(edges.length);
		expect(lines.every((l) => (l.head === null) === ['unknown', 'guide_step'].includes(l.kind))).toBe(true);
		expect(lines.every((l) => (l.ring !== null) === (l.kind === 'guide_step'))).toBe(true);
		expect(new Set(lines.map((l) => l.path)).size).toBe(lines.length);
		// The letters of the two lines from a to x are apart.
		const [one, two] = lines.filter((_, i) => edges[i]!.from === 'a' && edges[i]!.to === 'x');
		expect(Math.hypot(one!.middle.x - two!.middle.x, one!.middle.y - two!.middle.y)).toBeGreaterThan(14);
		for (const b of boxes) {
			expect(b.height).toBeGreaterThanOrEqual(44);
			expect(b.lines.every((y) => y > b.y && y < b.y + b.height)).toBe(true);
			expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height).toBe(true);
			for (const o of boxes) if (o !== b && o.x === b.x) expect(o.y >= b.y + b.height || o.y + o.height <= b.y).toBe(true);
		}
		expect(JSON.stringify([boxes, lines])).not.toMatch(/null,null|NaN|undefined/);
	});
});

describe('the ring of a guidance', () => {
	const ringAt = (edges: QuestEdge[], id: string) => {
		const { boxes, lines } = draw(columnsOf(edges), edges, () => 1);
		const { x, y } = lines.find((l) => l.ring)!.ring!;
		const box = boxes.find((b) => b.id === id)!;
		return y > box.y && y < box.y + box.height && Math.min(Math.abs(x - box.x), Math.abs(x - box.x - box.width)) === 5;
	};
	it('is at the quest that it points to, wherever that stands', () => {
		const step = edge('step', 'guide', 'guide_step');
		expect(ringAt([step], 'step')).toBe(true);
		expect(ringAt([step, edge('step', 'guide')], 'step')).toBe(true);
		expect(ringAt([edge('guide', 'step'), step], 'step')).toBe(true);
		expect(ringAt([edge('guide', 'step'), step], 'guide')).toBe(false);
	});
});

describe('the addresses', () => {
	it('take every choice, and say what they left out', () => {
		const read = (query: string) => readQuestConditions(new URLSearchParams(query));
		expect(read('kind=side_quest&giver=3&linked=level')).toEqual({ ...FREE, kind: 'side_quest', giver: '3', linked: 'level' });
		expect(read('goal=deliver&unlock=recipe&q=+reed&by=goal_condition')).toEqual({ ...FREE, goal: 'deliver', unlock: 'recipe', text: 'reed', way: 'goal_condition' });
		expect(read('kind=&giver=&linked=&goal=&unlock=&q=&by=name')).toEqual(FREE);
		for (const query of ['kind=int_x', 'giver=03', 'giver=a', 'linked=yes', 'goal=int_x', 'unlock=reward', 'by=reward']) expect(read(query)).toEqual({ ...FREE, ignored: true });
		expect(read(`q=${'x'.repeat(101)}`)).toMatchObject({ tooLong: true, ignored: false });
		expect(questQuery({ ...FREE, kind: 'errand', giver: '3', linked: 'quest' }, 2)).toBe('?kind=errand&giver=3&linked=quest&page=2');
		expect(questQuery({ ...FREE, goal: 'talk', unlock: 'completion', text: 'a b', way: 'goal' })).toBe('?goal=talk&unlock=completion&q=a+b&by=goal');
		// A way without a text narrows nothing.
		expect(questQuery({ ...FREE, way: 'unlock' })).toBe('');
	});
	it('ask for the map or not', () => {
		const read = (query: string) => readMapPlace(new URLSearchParams(query));
		expect(read('kind=errand')).toBeUndefined();
		expect(read('map=groups')).toEqual({ quest: null, only: null, ignored: false });
		expect(read('map=83&only=guide_step')).toEqual({ quest: '83', only: 'guide_step', ignored: false });
		expect(read('map=83&only=completion_requires')).toMatchObject({ only: 'completion_requires', ignored: false });
		expect(read('map=83&only=listed_at_level')).toMatchObject({ only: null, ignored: true });
		expect([read('map='), read('map=x'), read('map=083')]).toEqual([null, null, null]);
	});
});

const source = createMemorySource(sample);
it('groups with one name are told apart on the map, and the others only have their name', async () => {
	const two = changed((copy) => {
		const plain = copy.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === '82')!;
		for (const [first, last] of [['191', '192'], ['193', '194']] as const) {
			copy.entities.push({ ...plain, id: first }, { ...plain, id: last, completionRequires: needs(last, first).completionRequires });
			for (const id of [first, last]) copy.texts.push({ ref: { type: 'quest', id }, part: null, field: 'name', locale: 'en', text: 'Twin' });
		}
	});
	const { body } = await openPage('/en/guide/quests?map=groups', two);
	const names = elements(body, 'a').filter((a) => a.attributes.href?.includes('map=')).map(textOf).filter((t) => t.includes('more'));
	expect(names.filter((n) => n.startsWith('Twin'))).toEqual(['191', '193'].map((id) => `Twin ${en.systems.numberHere(id)} ${en.questMap.andOthers(1)}`));
	expect(new Set(names).size).toBe(names.length);
	expect(names.filter((n) => !n.startsWith('Twin')).join()).not.toContain('number');
});

describe('the list of the quests', () => {
	const ids = async (over: Partial<Parameters<typeof readQuests>[1]>) => (await readQuests(source, { ...FREE, ...over }, 'en', 1))!.rows.map((r) => r.ref.id);
	it('is limited by giver, kind and connections, which all have to apply', async () => {
		expect(await ids({ giver: '3' })).toEqual(['4']);
		expect(await ids({ linked: 'level' })).toEqual(['81']);
		expect(await ids({ linked: 'days' })).toEqual(['84']);
		expect(await ids({ linked: 'quest', kind: 'side_quest' })).toEqual(['81', '82', '83', '84', '85', '86', '87', '88']);
		expect(await ids({ giver: '3', kind: 'side_quest' })).toEqual([]);
	});
	it('keeps quests without a connection, and has those without a name at the end', async () => {
		const alone = { ...sample.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === '82')!, id: '90' };
		const name = { ref: { type: 'quest', id: '90' }, part: null, field: 'name', locale: 'en', text: 'Alone' } as const;
		const more = createMemorySource({ ...sample, entities: [...sample.entities, alone], texts: [...sample.texts, name] });
		const list = (await readQuests(more, FREE, 'en', 1))!;
		expect(list.rows.find((r) => r.ref.id === '90')).toMatchObject({ onMap: false });
		expect([list.unnamed, list.rows.at(-1)!.ref.id]).toEqual([1, '88']);
		const map = await readQuestMap(more, { quest: '90', only: null, ignored: false }, 'en');
		expect(map).toMatchObject({ group: null, chosen: { ref: { id: '90' } } });
		expect(map!.groups.flat().some((q) => q.ref.id === '90')).toBe(false);
		expect(await readQuestMap(more, { quest: '91', only: null, ignored: false }, 'en')).toBeNull();
	});
	it('is limited by the kind of an objective and by what the quest unlocks', async () => {
		expect(await ids({ goal: 'harvest' })).toEqual(['4']);
		expect(await ids({ goal: 'deliver' })).toEqual(['5']);
		expect(await ids({ goal: 'deliver', giver: '3' })).toEqual([]);
		expect(await ids({ unlock: 'recipe' })).toEqual(['4']);
		// Those that another quest names for its completion.
		expect((await ids({ unlock: 'completion' })).sort()).toEqual(['5', '81', '82', '86', '87']);
		const list = (await readQuests(source, { ...FREE, goal: 'talk' }, 'en', 1))!;
		// No quest has such an objective, so it is no choice.
		expect(list).toMatchObject({ ignored: true, conditions: { goal: null }, total: 10 });
		for (const { goal, quests } of list.goals) expect(await ids({ goal }), goal).toHaveLength(quests);
		for (const { unlock, quests } of list.unlocks) expect(await ids({ unlock }), unlock).toHaveLength(quests);
		expect(list.unlocks.map((u) => u.unlock)).toEqual([...UNLOCK_CHOICES]);
	});
	it('finds what an objective names, and apart from it what only meets a condition', async () => {
		const at = (state: { target?: Target; targetMatches?: Target[] }) => ({ ...sample.entities.find((e): e is WebQuest => e.id === '5')!.objectives[1]!, target: { state: 'not_given' } as Target, targetMatches: null, ...state });
		const item = (id: string): Target => ({ state: 'resolved', ref: { type: 'item', id } });
		const own = (id: string, objectives: WebQuest['objectives']) => ({ ...(sample.entities.find((e) => e.id === '82') as WebQuest), id, objectives });
		const more = createMemorySource({
			...sample,
			entities: [
				...sample.entities,
				own('90', [at({ targetMatches: [item('1'), item('2')] })]),
				own('91', [at({ target: item('1') }), at({ targetMatches: [item('1')] })]),
				own('92', [at({ target: { state: 'resolved', ref: { type: 'progression', id: '8' } } })])
			]
		});
		const find = async (over: Partial<typeof FREE>) => {
			const { rows, other } = (await readQuests(more, { ...FREE, ...over }, 'en', 1))!;
			return [rows.map((r) => r.ref.id).sort(), other];
		};
		// Named itself wins over the condition of the same quest.
		expect(await find({ text: 'Sample Reed', way: 'goal' })).toEqual([['4', '5', '91'], { way: 'goal_condition', found: 1 }]);
		expect(await find({ text: 'Sample Reed', way: 'goal_condition' })).toEqual([['90'], { way: 'goal', found: 3 }]);
		// The other half has all the other conditions too.
		expect(await find({ text: 'Sample Reed', way: 'goal', goal: 'harvest' })).toEqual([['4'], null]);
		// Nothing names it, and that stays so.
		expect(await find({ text: 'Sample Lantern', way: 'goal' })).toEqual([[], { way: 'goal_condition', found: 1 }]);
		// A person, also by the levels.
		expect(await find({ text: 'Sample Neighbour', way: 'goal' })).toEqual([['5', '92'], null]);
		expect(await find({ text: 'Invented Seeds', way: 'name' })).toEqual([['81'], null]);
	});
	it('suggests names written nearly like the text, if they find a quest in the same way', async () => {
		const near = async (query: string) => {
			const { body } = await openPage(`/en/guide/quests?${query}`);
			const list = elements(body, 'ul').find((u) => u.attributes['aria-labelledby'] === 'near');
			return list ? elements(list, 'a').map((a) => a.attributes.href) : [];
		};
		const here = '/en/guide/quests';
		expect(await near('q=sample+errnad&giver=3')).toEqual([`${here}?q=Sample+Errand#found`]);
		expect(await near('q=sample+rede&by=goal')).toEqual([`${here}?q=Sample+Reed&by=goal#found`]);
		// It is one of the names, and no objective names it.
		expect(await near('q=sample+lantren&by=goal')).toEqual([]);
		// A person, by an objective about them.
		expect(await near('q=sample+nieghbour&by=goal')).toEqual([`${here}?q=Sample+Neighbour&by=goal#found`]);
		expect(await near('q=sample+lantren&by=unlock')).toEqual([`${here}?q=Sample+Lantern&by=unlock#found`]);
		// The text is right, and the person gives no such quest.
		expect(await near('q=sample+visit&giver=3')).toEqual([]);
	});
	it('keeps what a recipe makes apart from what is a reward', async () => {
		const { entities } = structuredClone(sample);
		const quest = entities.find((e): e is WebQuest => e.id === '4')!;
		quest.recipeUnlocks!.value![0]!.item = { state: 'resolved', ref: { type: 'item', id: '1' } };
		const other = createMemorySource({ ...sample, entities });
		const find = async (text: string) => (await readQuests(other, { ...FREE, text, way: 'unlock' }, 'en', 1))!.rows.map((r) => r.ref.id);
		// Its reward is the lantern.
		expect([await find('Sample Reed'), await find('Sample Lantern')]).toEqual([['4'], []]);
	});
	it('offers no search for recipes if the release has none, and says that it left it out', async () => {
		const older = changed((copy) => {
			for (const e of copy.entities) if (e.type === 'quest') delete e.recipeUnlocks;
		});
		const { body } = await openPage('/en/guide/quests?q=reed&by=unlock', older);
		expect(textOf(body)).toContain(en.search.ignored);
		expect(elements(body, 'option').map((o) => o.attributes.value)).not.toContain('unlock');
		expect(elements(body, 'option').map((o) => o.attributes.value)).not.toContain('recipe');
	});
	it('does not look for a text that is too long, and says so', async () => {
		const { body } = await openPage(`/en/guide/quests?q=${'x'.repeat(101)}`);
		expect(textOf(body)).toContain(en.search.tooLong(100));
		expect(textOf(body)).not.toContain(en.search.nothing);
	});
	it.each(['en', 'ja'] as const)('says in words what was looked for, and calls a recipe a candidate (%s)', async (locale) => {
		const { questMap, systems, search } = MESSAGES[locale];
		const { body } = await openPage(`/${locale}/guide/quests?goal=harvest&unlock=recipe&q=reed&by=goal`);
		const text = textOf(body);
		for (const said of [questMap.recipeNote, questMap.apartNote, questMap.peopleNote, `${questMap.unlocks.recipe} (${systems.mark.candidate})`]) expect(text).toContain(said);
		expect(text).not.toContain(questMap.completionNote);
		const remove = elements(body, 'a').filter((a) => textOf(a).trim().startsWith(search.remove)).map((a) => a.attributes.href);
		const here = `/${locale}/guide/quests`;
		expect(remove).toEqual([`${here}?unlock=recipe&q=reed&by=goal`, `${here}?goal=harvest&q=reed&by=goal`, `${here}?goal=harvest&unlock=recipe`]);
		const chosen = elements(body, 'option').filter((o) => 'selected' in o.attributes);
		expect(chosen.map((o) => o.attributes.value)).toEqual(['harvest', 'recipe', 'goal']);
		expect(elements(body, 'input').find((i) => i.attributes.id === 'quest-text')!.attributes.value).toBe('reed');
	});
	it('is a plain form that keeps what was chosen', async () => {
		const { body } = await openPage('/en/guide/quests?kind=errand&giver=3');
		const form = elements(body, 'form').find((f) => f.attributes['aria-label'] === en.questMap.filter)!;
		expect(form.attributes).toMatchObject({ method: 'get', action: '/en/guide/quests#found' });
		const chosen = elements(form, 'option').filter((o) => 'selected' in o.attributes);
		expect(chosen.map((o) => o.attributes.value)).toEqual(['errand', '3', 'name']);
		const links = elements(body, 'a').map((a) => a.attributes.href);
		expect(links).toContain('/en/guide/quests?giver=3');
		expect(links).toContain('/en/guide/quests?kind=errand');
	});
	it('says that nothing matches, and not that there is nothing', async () => {
		const { body, status } = await openPage('/en/guide/quests?kind=errand&linked=level');
		expect(status).toBe(200);
		expect(textOf(body)).toContain(en.search.nothing);
	});
});

const regionOf = (body: Element) => elements(body, 'div').find((d) => d.attributes.class === 'drawing')!;
describe('the map', () => {
	it('shows one group, and the same quests and links in the drawing and the list', async () => {
		for (const [id, quests] of [['83', ['81', '82', '83', '84', '85']], ['86', ['86', '87', '88']]] as const) {
			const { body, title } = await openPage(`/en/guide/quests?map=${id}`);
			expect(title).toContain(en.questMap.map);
			// Also 88, which has no name.
			const paths = quests.map((q) => `/en/guide/quests/${q}`);
			const pathOf = (a: Element) => a.attributes.href!.split('?')[0]!;
			const drawn = elements(regionOf(body), 'a').map(pathOf);
			expect([...drawn].sort()).toEqual(paths);
			expect(elements(regionOf(body), 'rect')).toHaveLength(quests.length);
			const entries = elements(body, 'ul').filter((u) => u.attributes.class === 'results').flatMap((u) => elements(u, 'li').filter((l) => l.parent === u));
			expect(entries).toHaveLength(quests.length);
			const listed = new Set(entries.flatMap((e) => elements(e, 'a').map(pathOf)));
			expect([...listed].sort()).toEqual(paths);
		}
	});
	it('says each connection of the drawing in words at both of its ends', async () => {
		const { body } = await openPage('/en/guide/quests?map=83');
		const entry = (name: string) =>
			textOf(elements(body, 'li').find((l) => within(l, 'article') && textOf(l).startsWith(name) && elements(l, 'ul').length > 0)!);
		const { relation } = en.questMap;
		expect(entry('Invented Seeds')).toContain(`${relation.completion_requires.from} Invented Garden`);
		expect(entry('Invented Seeds')).toContain(`${relation.guide_step.from} Invented Garden with a rather long name for a small box (Stage 1)`);
		expect(entry('Invented Garden')).toContain(`${relation.guide_step.to} Invented Seeds (Stage 1)Invented Water (Stage 1)`);
		expect(entry('Invented Garden')).toContain(en.questMap.stagesWithoutQuest('2'));
		expect(entry('Invented Seeds')).toContain(`${relation.unknown.to} Invented Tale`);
		expect(entry('Invented Garden')).toContain(`${relation.completion_requires.to} Invented Seeds Invented Water`);
		expect(entry('Invented Garden')).toContain(`(${en.questMap.chosen})`);
		expect(entry('Invented Garden')).toContain(en.questMap.moreOnPage(2));
		expect(entry('Invented Tale')).toContain(`${relation.narrative_transition.to} Invented Harvest`);
		// One line in the drawing for each: 3 needed, 2 steps, 1 of the story, 1 unknown. A step has no arrow.
		expect(elements(regionOf(body), 'path').filter((p) => p.attributes.class === 'line')).toHaveLength(7);
		expect(elements(regionOf(body), 'path').filter((p) => p.attributes.class === 'head')).toHaveLength(4);
		expect(elements(regionOf(body), 'circle').filter((c) => c.attributes.class === 'ring')).toHaveLength(2);
	});
	it('tells kinds apart by a letter and by words, not by a colour', async () => {
		const { body } = await openPage('/ja/guide/quests?map=83');
		const letters = elements(regionOf(body), 'text').filter((t) => t.attributes.class === 'letter').map(textOf);
		expect([...letters].sort()).toEqual(['?', 'A', 'A', 'A', 'B1', 'B1', 'C']);
		const legend = elements(body, 'ul').find((u) => u.attributes.class === 'legend')!;
		expect(elements(legend, 'li').map(textOf)).toEqual(
			(['completion_requires', 'guide_step', 'narrative_transition', 'unknown'] as const).map(
				(kind, i) => `${'ABC?'[i]} ${MESSAGES.ja.questMap.line[kind]}`
			)
		);
	});
	it('gives a guidance no arrow, and says that levels and days are not drawn', async () => {
		const { body } = await openPage('/en/guide/quests?map=83&only=guide_step');
		expect(elements(body, 'path').filter((p) => p.attributes.class === 'head')).toEqual([]);
		// Two in the drawing and one in the legend.
		expect(elements(body, 'circle')).toHaveLength(3);
		expect(textOf(body)).toContain(en.questMap.notDrawn);
	});
	it('can be limited to one kind of connection', async () => {
		const { body } = await openPage('/en/guide/quests?map=83&only=guide_step');
		expect(elements(regionOf(body), 'rect')).toHaveLength(3);
		const none = await openPage('/en/guide/quests?map=86&only=guide_step');
		expect(textOf(none.body)).toContain(en.questMap.aloneInKind);
		expect(regionOf(none.body)).toBeUndefined();
	});
	it('says of a circle that it has no beginning, and tells equal names apart', async () => {
		const text = textOf((await openPage('/en/guide/quests?map=86')).body);
		expect(text).toContain(en.questMap.circle);
		for (const id of ['86', '87', '88']) expect(text).toContain(en.systems.numberHere(id));
	});
	it('can be moved with the keyboard and is reached from the page of a quest', async () => {
		const region = regionOf((await openPage('/en/guide/quests?map=83')).body);
		expect(region.attributes).toMatchObject({ tabindex: '0', role: 'region', 'aria-label': en.questMap.drawing });
		const { body } = await openPage('/en/guide/quests/83');
		expect(elements(body, 'a').map((a) => a.attributes.href)).toContain('/en/guide/quests?map=83');
	});
	it('needs no style in the page, which the headers would refuse', async () => {
		const { body } = await openPage('/en/guide/quests?map=83');
		expect(elements(body).filter((e) => 'style' in e.attributes || e.name === 'style')).toEqual([]);
	});
	it.each(['?map=999', '?map=x', '?map=83&page=2'])('has no page for %s', async (query) => {
		expect((await openPage(`/en/guide/quests${query}`)).status).toBe(404);
	});
});

describe('the page of a quest', () => {
	it('says its connections in both directions, and that they are no conditions to accept it', async () => {
		const at = async (id: string) => textOf((await openPage(`/en/guide/quests/${id}`)).body);
		const { relation } = en.questMap;
		const seeds = await at('81');
		for (const words of [relation.completion_requires.from, relation.guide_step.from, relation.listed_at_level.to, relation.unknown.to]) expect(seeds).toContain(words);
		expect(seeds).toContain(`Sample Friendship (${en.level} 2)`);
		expect(seeds).toContain(en.questMap.connectionsNote);
		expect(seeds).toContain(en.questMap.levelNote);
		const harvest = await at('84');
		expect(harvest).toContain(`Invented Water (${en.stage} 1)`);
		expect(harvest).toContain(`${en.questMap.days} ${en.questMap.daysNote} ${en.questMap.day.tomorrow}`);
		expect(harvest).toContain(`(${en.questMap.objective(1)})`);
		expect(harvest).toContain(`${en.questMap.day.overnight}: ${en.questMap.textOf} ${en.gap.unavailable}`);
		const garden = await at('83');
		expect(garden).toContain(`${en.questMap.noQuest} (${en.stage} 2)`);
		// Quest 4 comes from a release without these fields, which is not the same as having none.
		const older = en.questMap.notInRelease([en.questMap.guidance, en.questMap.days].join(en.search.between));
		expect(textOf((await openPage('/en/guide/tasks/4')).body)).toContain(older);
		expect(garden).not.toContain(en.questMap.notInRelease('').slice(0, 30));
		expect(await at('85')).toContain(`${relation.unknown.from} Invented Seeds`);
	});
	it.each(['en', 'ja'] as const)('tells what the files do not have from what this release does not say (%s)', async (locale) => {
		const { questMap, people, details, objectives, completion, rewards, errandGroup, search, gap } = MESSAGES[locale];
		const list = (...titles: string[]) => titles.join(search.between);
		// 83: read, and nobody speaks in it. 82 comes from a release without that field.
		const read = textOf((await openPage(`/${locale}/guide/quests/83`)).body);
		expect(read).toContain(questMap.noneInFiles(list(objectives, rewards, people.speakers)));
		expect(read).not.toContain(questMap.notInRelease('').slice(0, 12));
		const silent = textOf((await openPage(`/${locale}/guide/quests/82`)).body);
		expect(silent).toContain(questMap.noneInFiles(list(objectives, completion, rewards)));
		expect(silent).toContain(questMap.notInRelease(list(people.speakers, details.recipes)));
		const older = changed((copy) => {
			for (const e of copy.entities) if (e.id === '82' && e.type === 'quest') Object.assign(e, { questKind: 'not_given', errandGroup: { state: 'not_given' } });
		});
		const text = textOf((await openPage(`/${locale}/guide/quests/82`, older)).body);
		expect(text).toContain(errandGroup);
		// "Not stated" would say that the files were read.
		expect(text).not.toContain(`${errandGroup}: ${gap.not_given}`);
	});
	it('is named by the level that lists it, as a list and no condition', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const { questMap } = MESSAGES[locale];
			const { body } = await openPage(`/${locale}/guide/people/3`);
			expect(textOf(body)).toContain(questMap.levelNote);
			const level = elements(body, 'li').find((l) => textOf(l).includes(`${questMap.atLevel}:`))!;
			expect(elements(level, 'a').map((a) => a.attributes.href)).toContain(`/${locale}/guide/tasks/4`);
		}
		// Levels that list no quest need no word about it.
		expect(textOf((await openPage('/en/guide/guild')).body)).not.toContain(en.questMap.levelNote);
	});
	it('leads back to the list or the map as it was left, also after another quest', async () => {
		const hrefs = (body: Element) => elements(body, 'a').map((a) => a.attributes.href!);
		for (const list of ['/guide/quests?kind=side_quest&linked=quest', '/guide/quests?map=83&only=guide_step', '/guide/quests?giver=3']) {
			const from = `?${new URLSearchParams({ from: list.slice(1) })}`;
			const first = hrefs((await openPage(`/en${list}`)).body).find((h) => /(quests|tasks)\/\d+\?/.test(h))!;
			expect(first.slice(first.indexOf('?'))).toBe(from);
			const links = hrefs((await openPage(`/en/guide/quests/83${from}`)).body);
			expect(links).toContain(`/en${list}`);
			expect(links).toContain(`/en/guide/quests/81${from}`);
		}
		const plain = hrefs((await openPage('/en/guide/quests/83')).body);
		expect(plain).toContain('/en/guide/quests/81');
		expect(plain).toContain('/en/guide/quests');
	});
	it('never promises an order or a number of days', () => {
		const words = JSON.stringify(Object.values(MESSAGES).map((m) => m.questMap), (_, v: unknown) => (typeof v === 'function' ? (v as (n: number) => string)(2) : v));
		expect(words).not.toMatch(/shortest|at least \d|next quest|最短|次のクエストは「/i);
	});
});
