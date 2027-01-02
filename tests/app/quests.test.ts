import { describe, expect, it } from 'vitest';
import {
	connectionsOf,
	edgeOf,
	linkedQuest,
	statedKind,
	type LinkedQuest
} from '../../src/lib/contracts/quest-relations.ts';
import type { Target, WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { ALL_QUESTS, questQuery, readQuestConditions, UNLOCK_CHOICES } from '../../src/lib/quest-address.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { readQuests } from '../../src/lib/server/read-model/quest-list.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';
import { changed, leadsTo, openPage } from '../fixtures/pages.ts';

const en = MESSAGES.en;
const FREE = { ...ALL_QUESTS, ignored: false, tooLong: false };
const to = (id: string): Target => ({ state: 'resolved', ref: { type: 'quest', id } });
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
	it('of a guidance keep a stage without a quest', () => {
		const guide = linked('9', { guide: [{ stage: 0, quests: [to('1'), to('2')] }, { stage: 1, quests: [] }, { stage: 2, quests: [to('3')] }] });
		expect(connectionsOf(guide)[0]!.rows.map((r) => [r.stage, r.target])).toEqual([[0, to('1')], [0, to('2')], [1, null], [2, to('3')]]);
	});
	it('of a kind that this version does not know stay, as one of an unknown kind', () => {
		const later = { id: '1', relations: [{ kind: 'invented_later', target: to('2') }, { kind: 'toString', target: { state: 'not_given' as const } }] };
		const own = linkedQuest(later)!;
		expect(own.relations.map((r) => r.kind)).toEqual(['unknown', 'unknown']);
		expect(connectionsOf(own)[0]).toMatchObject({ kind: 'unknown', direction: 'from', rows: [{ target: to('2') }, { target: { state: 'not_given' } }] });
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
	it('of the map and the path lead to what stands in their place', async () => {
		const moved: [string, string][] = [
			...['?map=groups', '?map=83&only=guide_step', '?map=x'].map((q): [string, string] => [`quests${q}`, 'guide/quests']),
			...['?show=next', '?show=path', '?show=beside', '?show=waiting', '?show=more', '?after=83', '?show=next&after=83'].map((q): [string, string] => [`start${q}`, 'guide/start']),
			['start?show=open', 'guide/quests?opens=all']
		];
		for (const [old, now] of moved) expect(await leadsTo(`/ja/guide/${old}`), old).toEqual([308, `/ja/${now}`]);
		for (const kept of ['/en/guide/quests?kind=errand', '/en/guide/start?show=lists']) expect((await openPage(kept)).status, kept).toBe(200);
	});
});

const source = createMemorySource(sample);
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
		expect(list.rows.map((r) => r.ref.id)).toContain('90');
		expect([list.unnamed, list.rows.at(-1)!.ref.id]).toEqual([1, '88']);
	});
	it('begins with the stories, then side quests, then the rest, unless something is searched for', async () => {
		const one = sample.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === '82')!;
		const kinds = ['errand_teaching', 'unknown', 'side_quest', 'errand', 'friendship_arc', 'campaign', 'friendship_arc'] as const;
		const own = kinds.map((questKind, i): WebQuest => ({ ...one, id: `${900 + i}`, questKind }));
		const texts = own.map(({ id }) => ({ ref: { type: 'quest', id }, part: null, field: 'name', locale: 'en', text: `Kindred ${id}` }) as const);
		const more = createMemorySource({ ...sample, entities: [...sample.entities.filter((e) => e.type !== 'quest'), ...own], texts: [...sample.texts, ...texts] });
		const listed = async (over: object) => (await readQuests(more, { ...FREE, ...over }, 'en', 1))!.rows.map((r) => r.ref.id);
		expect(await listed({})).toEqual(['905', '904', '906', '902', '900', '901', '903']);
		expect((await listed({ text: 'Kindred' })).toSorted()).toEqual(own.map((q) => q.id));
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
		const chosen = [...elements(body, 'option').filter((o) => 'selected' in o.attributes), ...elements(body, 'input').filter((i) => 'checked' in i.attributes)];
		expect(chosen.map((o) => o.attributes.value)).toEqual(['goal', 'harvest', '', 'recipe', '']);
		// What few need is folded, but not while it is set.
		const folded = async (query: string) => elements((await openPage(here + query)).body, 'details').filter((d) => textOf(d).includes(questMap.by)).map((d) => 'open' in d.attributes);
		expect([await folded('?goal=harvest'), await folded('?kind=errand&giver=3')]).toEqual([[true], [false]]);
		expect(elements(body, 'input').find((i) => i.attributes.id === 'quest-text')!.attributes.value).toBe('reed');
	});
	it('is a plain form that keeps what was chosen', async () => {
		const { body } = await openPage('/en/guide/quests?kind=errand&giver=3');
		const form = elements(body, 'form').find((f) => f.attributes['aria-label'] === en.questMap.filter)!;
		expect(form.attributes).toMatchObject({ method: 'get', action: '/en/guide/quests#found' });
		// The fields behind the button belong to the same form.
		const ours = (name: string) => elements(body, name).filter((s) => s.attributes.form === form.attributes.id);
		expect(ours('select').flatMap((s) => elements(s, 'option')).flatMap((o) => ('selected' in o.attributes ? [o.attributes.value] : []))).toEqual(['name']);
		expect(ours('input').flatMap((i) => ('checked' in i.attributes ? [[i.attributes.name, i.attributes.value]] : []))).toEqual([['kind', 'errand'], ['unlock', ''], ['giver', '3']]);
		const links = elements(body, 'a').map((a) => a.attributes.href);
		expect(links).toContain('/en/guide/quests?giver=3');
		expect(links).toContain('/en/guide/quests?kind=errand');
	});
	it('shows on a tile what the quest gives and the level of a friendship, and never whose level is left open', async () => {
		const lantern = { kind: 'target' as const, target: { state: 'resolved' as const, ref: { type: 'item' as const, id: '2' } }, conditional: false, tags: { all: [], any: [], none: [] }, quantity: { state: 'given' as const, value: 3 } };
		const some = { kind: 'choice' as const, options: 2, items: null, quantity: { state: 'not_given' as const } };
		const person = (id: string) => ({ state: 'resolved' as const, ref: { type: 'character' as const, id } });
		const tile = async (whose: string | null) => {
			const own = changed((copy) => {
				const quest = copy.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === '81')!;
				Object.assign(quest, { giver: person('3'), rewards: [[lantern, some], [lantern]] });
				for (const e of copy.entities) if (e.type === 'progression' && quest.progressions.some((p) => p.target.state === 'resolved' && p.target.ref.id === e.id)) e.character = whose ? person(whose) : { state: 'not_given' };
			});
			const { body } = await openPage('/en/guide/quests?linked=level', own);
			return textOf(elements(body, 'li').find((l) => elements(l, 'a').some((a) => /quests\/81\b/.test(String(a.attributes.href))))!).replace(/\s+/g, ' ');
		};
		const [friend, open, other] = [await tile('3'), await tile(null), await tile('301')];
		expect(friend).toContain(`${en.person.facts} 2`);
		expect(friend.match(/Sample Lantern/g)).toHaveLength(1);
		expect(friend).toContain('+1');
		expect(open).toContain(`${en.level} 2`);
		expect(other).not.toMatch(/(Friendship|Level) 2/);
	});
	it('says that nothing matches, and not that there is nothing', async () => {
		const { body, status } = await openPage('/en/guide/quests?kind=errand&linked=level');
		expect(status).toBe(200);
		expect(textOf(body)).toContain(en.search.nothing);
	});
});

describe('the page of a quest', () => {
	it('says what comes before what it gives, and no other connection', async () => {
		const at = async (id: string, reader?: Parameters<typeof openPage>[1]) => textOf((await openPage(`/en/guide/quests/${id}`, reader)).body);
		const { relation, levelNote } = en.questMap;
		const seeds = await at('81');
		for (const words of [relation.listed_at_level, levelNote, `Sample Friendship (${en.level} 2)`]) expect(seeds).toContain(words);
		// Quest 83 needs others, and they are named only if it gives something for them.
		const reward = (sample.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === '4')!).rewards;
		expect(reward.length).toBeGreaterThan(0);
		const giving = changed((copy) => void Object.assign(copy.entities.find((e) => e.type === 'quest' && e.id === '83')!, { rewards: reward }));
		expect(await at('83', giving)).toContain(`${relation.completion_requires} Invented Seeds`);
		expect(await at('83')).not.toContain(relation.completion_requires);
		// What only points to others, or is not confirmed, is on no page.
		for (const id of ['82', '84', '85', '86']) expect(await at(id), id).not.toMatch(/guidance|story leads|not confirmed\)|tomorrow/i);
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
	it('leads back to the list as it was left', async () => {
		const hrefs = (body: Element) => elements(body, 'a').map((a) => a.attributes.href!);
		for (const list of ['/guide/quests?kind=side_quest&linked=quest', '/guide/quests?giver=3']) {
			const from = `?${new URLSearchParams({ from: list.slice(1) })}`;
			const first = hrefs((await openPage(`/en${list}`)).body).find((h) => /(quests|tasks)\/\d+\?/.test(h))!;
			expect(first.slice(first.indexOf('?'))).toBe(from);
			const links = hrefs((await openPage(`/en/guide/quests/83${from}`)).body);
			expect(links).toContain(`/en${list}`);
		}
		const plain = hrefs((await openPage('/en/guide/quests/83')).body);
		expect(plain).toContain('/en/guide/quests');
	});
	it('never promises an order or a number of days', () => {
		const words = JSON.stringify(Object.values(MESSAGES).map((m) => m.questMap), (_, v: unknown) => (typeof v === 'function' ? (v as (n: number) => string)(2) : v));
		expect(words).not.toMatch(/shortest|at least \d|next quest|最短|次のクエストは「/i);
	});
});
