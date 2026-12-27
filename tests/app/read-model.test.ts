import { describe, expect, it } from 'vitest';
import { conceal } from '../../src/lib/contracts/conceal.ts';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { placePath } from '../../src/lib/contracts/links.ts';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import type { WebItem, WebProgression, WebQuest } from '../../src/lib/contracts/web.ts';
import {
	currencyLists,
	groupMatches,
	groupRelations,
	progressionLists,
	shopsWith,
	sliceShops
} from '../../src/lib/server/read-model/lists.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import * as model from '../../src/lib/server/read-model/read.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { pageContext } from '../../src/lib/page-context.ts';
import { ALL_QUESTS } from '../../src/lib/quest-address.ts';
import { readQuests } from '../../src/lib/server/read-model/quest-list.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';

const view = (id: string) => VIEWS.find((v) => v.id === id)!;
const source = model.sampleSource;
const readPage = (...address: Parameters<typeof model.readPage> extends [unknown, ...infer Rest] ? Rest : never) =>
	model.readPage(source, ...address);
const viewOf = (id: Parameters<typeof model.viewOf>[1], entity: string) => model.viewOf(source, id, entity);
const page = (id: string, entity: string | null = null, n = 1) =>
	readPage(view(id), entity, 'en', n);

describe('read model', () => {
	it('has a list for every view in every locale', async () => {
		for (const v of VIEWS)
			for (const locale of LOCALES) expect(await readPage(v, null, locale), v.id).not.toBeNull();
	});

	it('has no page behind the last one and none for an unknown ID', async () => {
		for (const id of ['I01V', 'G06', 'G07', 'G09']) expect(await page(id, null, 2), id).toBeNull();
		expect(await page('I01V', '999')).toBeNull();
		// An ID of another type is not an item, a recipe or an errand.
		expect(await page('G07', '2')).toBeNull();
		expect(await page('G04', '2')).toBeNull();
		expect(await page('I01V', '3')).toBeNull();
	});

	it('shows recipes, shops and the progression of a character', async () => {
		expect(await page('G07')).toMatchObject({ kind: 'records', records: [{ type: 'recipe' }] });
		expect(await page('G06')).toMatchObject({ records: [{ type: 'shop' }, { type: 'shop' }] });
		expect(await page('G05', '3')).toMatchObject({ progressions: [{ type: 'progression', id: '8' }] });
	});

	it('shows every progression on one page, and links lead there', async () => {
		expect(await page('G08')).toEqual({ kind: 'not_connected' });
		expect(await page('G09')).toMatchObject({ kind: 'records', records: [{ id: '9', progressionKind: 'guild' }] });
		expect(await page('G10')).toMatchObject({ kind: 'records', records: [{ id: '14', progressionKind: 'festival' }, { id: '10', progressionKind: 'unknown' }] });
		const character = await page('G05', '3');
		if (character?.kind !== 'entity') throw new Error('not an entity');
		const { pathOf } = pageContext('en', MESSAGES.en, character.texts);
		expect(pathOf({ type: 'progression', id: '8' })).toBe('/en/guide/people/3#progression-8');
		// Not named on this page.
		expect(pathOf({ type: 'progression', id: '9' })).toBeNull();
		const place = { progression: '9', view: 'G10', entityId: null, page: 2 } as const;
		expect(placePath(place, 'ja')).toBe('/ja/guide/activities?page=2#progression-9');
	});

	it('puts progressions without a known kind last, and loses none', async () => {
		const one = sample.entities.find((e): e is WebProgression => e.type === 'progression' && e.id === '10')!;
		const kinds = ['unknown', 'festival', 'not_given', 'house', 'character', 'festival'] as const;
		const lists = progressionLists(kinds.map((progressionKind, i) => ({ ...one, id: String(100 + i), progressionKind })));
		expect([...lists].map(([v, ps]) => [v, ps.map((p) => p.id)])).toEqual([
			['G10', ['101', '105', '100', '102', '104']],
			['G08', ['103']]
		]);
	});

	it('lists the errands by errand list, with goals and rewards, and nothing that is no errand', async () => {
		const list = await page('G04');
		if (list?.kind !== 'errands') throw new Error('not errands');
		expect(list.lists).toMatchObject([
			{ list: { state: 'resolved' }, errands: [{ ref: { id: '4' }, objectives: [{ kind: 'harvest' }, { kind: 'unknown' }] }] }
		]);
		expect(list.lists[0]!.errands).toHaveLength(1);
		expect(list.lists[0]!.errands[0]!.rewards).toHaveLength(1);
		expect(list.texts.texts.every((t) => t.field === 'name')).toBe(true);
		expect(await page('G04', null, 2)).toBeNull();
	});

	it('gives a quest one address, and every link leads there', async () => {
		expect([await viewOf('G03', '4'), await viewOf('G04', '4')]).toEqual(['G04', 'G04']);
		expect([await viewOf('G03', '5'), await viewOf('G04', '5')]).toEqual(['G03', 'G03']);
		expect(await viewOf('G05', '3')).toBe('G05');
		const item = await page('I02V', '2');
		if (item?.kind !== 'entity') throw new Error('not an entity');
		const { pathOf } = pageContext('en', MESSAGES.en, item.texts);
		expect(pathOf({ type: 'quest', id: '4' })).toBe('/en/guide/tasks/4');
		expect(pathOf({ type: 'quest', id: '5' })).toBe('/en/guide/quests/5');
	});

	it('gives a recipe a page, and calls it by its product wherever it is named', async () => {
		const recipe = await page('G07', '7');
		if (recipe?.kind !== 'entity') throw new Error('not an entity');
		expect(recipe.entity).toMatchObject({ type: 'recipe', output: { ref: { id: '2' } }, options: [{ option: 0 }] });
		const ref = { type: 'recipe', id: '7' } as const;
		for (const content of [recipe, await page('I02V', '2'), await page('G07')]) {
			if (!content || !('texts' in content)) throw new Error('no texts');
			const { nameOf, pathOf } = pageContext('en', MESSAGES.en, content.texts);
			expect(nameOf(ref)).toBe('Recipe: Sample Lantern');
			expect(pathOf(ref)).toBe('/en/guide/crafting/7');
		}
		const unnamed = { ...recipe.texts, texts: [] };
		expect(pageContext('en', MESSAGES.en, unnamed).nameOf(ref)).toBeNull();
	});

	it('shows the quests a character gives, and only those that name it as giver', async () => {
		expect(await page('G05', '3')).toMatchObject({
			given: { key: 'quests', total: 1, unnamed: 0, rows: [{ type: 'quest', id: '4' }] }
		});
		expect(await readPage(view('G05'), '3', 'en', 1, 'quests')).not.toBeNull();
		expect(await readPage(view('G05'), '3', 'en', 2, 'quests')).toBeNull();
		expect(await readPage(view('G05'), '3', 'en', 1, 'use-craft')).toBeNull();
		expect(await page('G05', '3', 2)).toBeNull();
		expect(await page('G02', '4')).toMatchObject({ given: null });
	});

	it('reaches every quest of a giver once, those without a name last', async () => {
		const quest = sample.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === '4')!;
		const quests = Array.from({ length: 120 }, (_, i): WebQuest => ({
			...quest,
			id: String(100 + i),
			giver: i === 119 ? { state: 'unresolved' } : quest.giver
		}));
		const named = (id: string) => ({ ref: { type: 'quest', id }, part: null, field: 'name', locale: 'en', text: id }) as const;
		const many = createMemorySource({
			...sample,
			entities: [...sample.entities.filter((e) => e.type !== 'quest'), ...quests],
			texts: quests.filter((q) => q.id !== '101').map((q) => named(q.id))
		});
		const read = async (n: number) => {
			const found = await model.readPage(many, view('G05'), '3', 'en', n, 'quests');
			return found?.kind === 'entity' ? found.given : null;
		};
		expect(await read(1)).toMatchObject({ total: 119, unnamed: 1, paging: { page: 1, pages: 3 } });
		const ids = [];
		for (const n of [1, 2, 3]) ids.push(...(await read(n))!.rows.map((r) => r.id));
		expect(ids).toEqual(quests.map((q) => q.id).filter((id) => id !== '101' && id !== '219').concat('101'));
		expect(await read(4)).toBeNull();
	});

	it('sends a list only names, and a page no text of unrelated entities', async () => {
		const list = await page('G05');
		if (list?.kind !== 'links') throw new Error('not a list');
		expect(list.texts.texts.every((t) => t.field === 'name' && t.ref.type === 'character')).toBe(true);
		const quest = await page('G02', '4');
		if (quest?.kind !== 'entity') throw new Error('not an entity');
		const others = quest.texts.texts.filter((t) => t.ref.type !== 'quest' || t.ref.id !== '4');
		expect(others.length).toBeGreaterThan(0);
		expect(others.every((t) => t.field === 'name')).toBe(true);
	});

	it('reaches every relation of an item exactly once, grouped by kind', async () => {
		const item = sample.entities.find((e): e is WebItem => e.type === 'item' && e.uses.length > 0)!;
		const use = item.uses[0]!;
		const uses = Array.from({ length: 23 }, (_, i) => ({
			...use,
			use: i % 3 === 0 ? ('gift' as const) : ('craft' as const),
			quantity: { state: 'given' as const, value: i }
		}));
		const seen: number[] = [];
		const first = groupRelations({ ...item, uses }, null, 1, 4)!;
		expect(first.uses.map((g) => [g.key, g.total])).toEqual([['use-craft', 15], ['use-gift', 8]]);
		for (const { key, paging } of first.uses)
			for (let n = 1; n <= paging.pages; n++) {
				const page = groupRelations({ ...item, uses }, key, n, 4)!;
				for (const g of page.uses)
					if (g.key === key) for (const r of g.rows) seen.push(r.quantity.state === 'given' ? r.quantity.value : -1);
					else expect(g.paging.page).toBe(1);
			}
		expect(seen.sort((a, b) => a - b)).toEqual(uses.map((_, i) => i));
	});

	it('reaches everything that meets a goal once, and keeps not given apart from none', async () => {
		const quest = sample.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === '4')!;
		const items = Array.from({ length: 11 }, (_, i) => ({
			state: 'resolved' as const,
			ref: { type: 'item' as const, id: String(100 + i) }
		}));
		const [a, b] = quest.objectives;
		const long = { ...quest, objectives: [a!, { ...b!, targetMatches: items }, { ...b!, position: 2, targetMatches: items }] };
		const read = (list: string | null, n: number) => groupMatches(long, list, n, 4);
		expect(read(null, 1)!.objectives.map((o) => o.matches?.total)).toEqual([undefined, 11, 11]);
		expect([1, 2, 3].flatMap((n) => read('goal-1', n)!.objectives[1]!.matches!.rows)).toEqual(items);
		expect(read('goal-1', 3)!.objectives[2]!.matches!.paging.page).toBe(1);
		for (const [list, n] of [['goal-1', 4], ['goal-0', 1], ['goal-9', 1], [null, 2]] as const)
			expect(read(list, n)).toBeNull();
		expect(groupMatches(quest, null, 1)!.objectives.map((o) => o.matches?.total)).toEqual([undefined, 0]);
	});

	it('lists shops by the currency they state, and keeps the gaps in view', async () => {
		const [shop] = sample.shops;
		const item = (id: string) => ({ state: 'resolved', ref: { type: 'item', id } }) as const;
		const gap = { state: 'unresolved' } as const;
		const shops = [[item('1'), gap], [item('2')], [item('2'), gap, gap], []].map((currencies) => ({
			...shop!,
			currencies
		}));
		const lists = currencyLists(shops);
		expect(lists.map((l) => [l.key, l.shops])).toEqual([['2', 2], ['1', 1], ['unresolved', 2], ['not_given', 1]]);
		for (const l of lists) expect(shopsWith(shops, l.key)).toHaveLength(l.shops);
		expect(await readPage(view('G06'), null, 'en', 1, '1')).toMatchObject({
			records: [{ type: 'shop' }],
			currencies: [{ key: '1' }, { key: 'not_given' }],
			selected: { key: '1' }
		});
		expect(await readPage(view('G06'), null, 'en', 1, '2')).toBeNull();
		expect(await readPage(view('G06'), null, 'en', 2, '1')).toBeNull();
		expect(await readPage(view('G07'), null, 'en', 1, '1')).toBeNull();
	});

	it('ends a page of shops before it gets heavy, without losing or splitting a shop', async () => {
		const [shop] = sample.shops;
		const shops = [3, 3, 9, 0, 0, 0, 5].map((n) => ({
			...shop!,
			stock: Array.from({ length: n }, () => shop!.stock[0]!)
		}));
		const read = (n: number) => sliceShops(shops, n, { records: 3, offers: 8 });
		const pages = [1, 2, 3, 4].map((n) => read(n)?.rows.map((s) => s.stock.length));
		expect(pages).toEqual([[3, 3], [9], [0, 0, 0], [5]]);
		expect(read(5)).toBeNull();
		expect(sliceShops([], 1)).toEqual({ rows: [], paging: { page: 1, pages: 1 } });
	});

	it('lists quests by kind, and keeps those without a known kind in view', async () => {
		const read = async (kind: WebQuest['questKind'] | null, locale: 'en' | 'ja' = 'en') =>
			(await readQuests(source, { ...ALL_QUESTS, kind, ignored: false, tooLong: false }, locale, 1))!;
		const list = await read(null);
		expect(list.kinds.map((k) => [k.questKind, k.quests])).toEqual([['side_quest', 8], ['errand', 1], ['unknown', 1]]);
		for (const { questKind, quests } of list.kinds) {
			const part = await read(questKind);
			expect(part.total).toBe(quests);
			expect(part.rows.every((r) => r.questKind === questKind)).toBe(true);
			expect(part.conditions.kind).toBe(questKind);
		}
		// Known words that nothing has are left out, and the page says so.
		for (const kind of ['campaign', 'not_given'] as const) expect(await read(kind)).toMatchObject({ ignored: true, conditions: { kind: null } });
		// The game's word, marked when it is in another language; no word where the game has none.
		const { kindOf } = pageContext('ja', MESSAGES.ja, (await read(null, 'ja')).texts);
		expect(kindOf('errand')).toMatchObject({ text: 'Sample kind of quest', fallback: 'en' });
		expect(kindOf('unknown')).toBeNull();
	});

	it('never sends the word for something that exists but is not published', async () => {
		expect(JSON.stringify(sample)).toContain('unavailable');
		for (const v of VIEWS)
			for (const id of [null, '1', '2', '3', '4'])
				expect(JSON.stringify(await readPage(v, id, 'en'))).not.toContain('unavailable');
		expect(conceal([{ state: 'unavailable' }, { state: 'not_given' }])).toEqual([
			{ state: 'unresolved' },
			{ state: 'not_given' }
		]);
	});

	it('has no page for a list or a page that does not exist', async () => {
		expect(await page('I02V', '2')).not.toBeNull();
		expect(await page('I02V', '2', 2)).toBeNull();
		expect(await readPage(view('I02V'), '2', 'en', 1, 'use-nothing')).toBeNull();
		expect(await readPage(view('G03'), '4', 'en', 1, 'use-craft')).toBeNull();
		expect(await readPage(view('I01V'), null, 'en', 1, 'use-craft')).toBeNull();
		const item = await page('I02V', '2');
		if (item?.kind !== 'entity' || item.entity.type !== 'item') throw new Error('not an item');
		const key = [...item.entity.acquisition, ...item.entity.uses][0]!.key;
		expect(await readPage(view('I02V'), '2', 'en', 1, key)).not.toBeNull();
		expect(await readPage(view('I02V'), '2', 'en', 2, key)).toBeNull();
	});
});
