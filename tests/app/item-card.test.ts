/** The item screen: the list first, one card, few words, and what is mentioned in a small card over it. */
import { render } from 'svelte/server';
import type { Component } from 'svelte';
import { describe, expect, it } from 'vitest';
import { breaksOf } from '../../src/lib/breaks.ts';
import { NAME_GAP, withoutGap } from '../../src/lib/contracts/name-gap.ts';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { ITEM_KINDS, type Acquisition, type Target, type WebItem } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import type { AssetSource } from '../../src/lib/server/assets/source.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import { sampleArticleSource } from '../../src/lib/server/editorial/sample.ts';
import type { Reader } from '../../src/lib/server/read-model/reader.ts';
import { sampleReader } from '../../src/lib/server/read-model/reader.ts';
import { byAmount } from '../../src/lib/server/read-model/lists.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import * as cardRoute from '../../src/routes/[locale]/card/[id]/+page.server.ts';
import CardPage from '../../src/routes/[locale]/card/[id]/+page@.svelte';
import { elements, readHtml, textOf, within, type Element } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const m = MESSAGES.en;
const to = (type: 'item' | 'quest' | 'character', id: string): Target => ({ state: 'resolved', ref: { type, id } });
const given = (value: number) => ({ state: 'given', value }) as const;
const way = (more: Partial<Acquisition>): Acquisition => ({ method: 'buy', viaKind: 'merchant', via: { state: 'not_given' }, match: 'not_given', level: null, quantity: given(1), costs: null, ...more }) as Acquisition;
const cost = (id: string, n: number) => ({ kind: 'target', target: to('item', id), conditional: false, tags: null, quantity: given(n) }) as const;
/** Item 2 with these ways and no others. */
const with2 = (...acquisition: Acquisition[]): Reader =>
	changed((copy) => {
		(copy.entities.find((e) => e.type === 'item' && e.id === '2') as WebItem).acquisition = acquisition;
	});
/** An item of which nothing else is said: what the game says of item 2 takes places of its own. */
const only900 = (...acquisition: Acquisition[]) => only({}, ...acquisition);
const only = (more: Partial<WebItem>, ...acquisition: Acquisition[]): Reader =>
	changed((copy) => {
		const item = { ...(copy.entities.find((e) => e.type === 'item' && e.id === '2') as WebItem), id: '900', acquisition, ...more };
		delete (item as Partial<WebItem>).systems;
		copy.entities.push(item);
	});
/** Every item has a small picture. */
const pictured: AssetSource = {
	...sampleAssets,
	index: async () => ({
		...(await sampleAssets.index()),
		pictures: Object.fromEntries(sample.entities.flatMap((e) => (e.type === 'item' ? [[`item|${e.id}`, [{ file: `${e.id.padStart(64, 'a')}.webp`, width: 160, height: 160, bytes: 9 }]]] : [])))
	})
} as unknown as AssetSource;
const pane = (root: Element, name: string) => elements(root, 'section').find((s) => s.attributes['data-pane'] === name);
const mentions = (root: Element) => elements(root, 'a').filter((a) => a.attributes['data-mention'] !== undefined);
const flat = (e: Element) => textOf(e).replace(/\s+/g, ' ').trim();
async function card(id: string, data: Reader = sampleReader, assets: AssetSource = sampleAssets): Promise<Element> {
	const params = { locale: 'en', id };
	const loaded = await (cardRoute.load as (event: unknown) => unknown)({ params, locals: { data, assets } });
	const { body } = render(CardPage as unknown as Component, { props: { data: loaded, params } });
	return elements(readHtml(body), 'article')[0]!;
}

describe('the list alone', () => {
	it('opens no item, and keeps the room for its first with the address of it', async () => {
		const { body, data } = await openPage('/en/items');
		expect(pane(body, 'list')).toBeDefined();
		expect([pane(body, 'facts'), pane(body, 'thing')]).toEqual([undefined, undefined]);
		expect(data).toMatchObject({ model: null, pictures: {}, small: {} });
		const [room] = elements(body, 'div').filter((d) => d.attributes['data-later'] !== undefined);
		const first = elements(pane(body, 'list')!, 'ul').find((u) => u.attributes['data-look'] === 'tiles' && u.attributes['data-part'] === undefined)!;
		expect(room!.attributes['data-later']).toBe(elements(first, 'a')[0]!.attributes.href);
		expect(textOf(room!)).toBe('');
	});
	it('has what there is a picture of first, by the order of the kinds, leaves nothing out, and says so', async () => {
		const kinds = [undefined, 'song', 'clothes', 'furniture', 'song', 'furniture', undefined, 'clothes'] as const;
		const mixed = changed((copy) => {
			const one = copy.entities.find((e) => e.type === 'item')!;
			copy.entities = [...copy.entities.filter((e) => e.type !== 'item'), ...kinds.map((kind, i) => ({ ...structuredClone(one), id: String(900001 + i), kind }) as WebItem)];
		});
		const has = (i: number) => i % 2 === 1;
		const some = { ...sampleAssets, index: async () => ({ ...(await sampleAssets.index()), pictures: Object.fromEntries(kinds.flatMap((_, i) => (has(i) ? [[`item|${900001 + i}`, [{ file: '0'.repeat(64), media: 'image/webp', width: 160, height: 160 }]]] : []))) }) } as unknown as AssetSource;
		const { body } = await openPage('/en/items', mixed, undefined, some);
		const got = elements(pane(body, 'list')!, 'a').flatMap((a) => /^\/en\/items\/(\d+)\?/.exec(a.attributes.href ?? '')?.[1] ?? []);
		const placeOf = (i: number) => (kinds[i] ? ITEM_KINDS.indexOf(kinds[i]) : ITEM_KINDS.length);
		const wanted = kinds.map((_, i) => i).sort((a, b) => Number(has(b)) - Number(has(a)) || placeOf(a) - placeOf(b) || a - b);
		expect([...new Set(got)]).toEqual(wanted.map((i) => String(900001 + i)));
		const usual = async (address: string) => textOf(elements(elements((await openPage(address)).body, 'select').find((s) => s.attributes.name === 'order')!, 'option')[0]!);
		expect([await usual('/en/items'), await usual('/en/items?kind=furniture'), await usual('/en/items?q=a')]).toEqual([m.search.picturedFirst, m.search.byPart, m.search.orders.usual]);
	});
	it('stands by parts where it is of one kind: the largest first, what has none last, each below its name', async () => {
		const [HATS, SHOES] = [901, 902];
		const wear = changed((copy) => {
			const one = copy.entities.find((e): e is WebItem => e.type === 'item')!;
			copy.labels.push({ label: HATS, locale: 'en', text: 'Invented hats' }, { label: SHOES, locale: 'en', text: 'Invented shoes' });
			const parts = [null, HATS, SHOES, SHOES, HATS, SHOES];
			copy.entities.push(...parts.map((part, i): WebItem => ({ ...structuredClone(one), id: String(900001 + i), kind: 'clothes', classification: part ? [{ kind: 'clothing_part', label: { state: 'resolved', label: part } }] : [] })));
		});
		const listOf = async (address: string) => {
			const { body } = await openPage(address, wear, undefined, { ...sampleAssets, index: async () => ({ ...(await sampleAssets.index()), pictures: { 'item|900006': [{ file: '0'.repeat(64), media: 'image/webp', width: 160, height: 160 }] } }) } as unknown as AssetSource);
			const list = pane(body, 'list')!;
			return [elements(list, 'h3').map(flat), elements(list, 'a').flatMap((a) => /^\/en\/items\/(\d+)\?/.exec(a.attributes.href ?? '')?.[1] ?? [])];
		};
		expect(await listOf('/en/items?kind=clothes')).toEqual([['Invented shoes', 'Invented hats', m.item.kinds.clothes], ['900006', '900003', '900004', '900002', '900005', '900001']]);
		for (const one of ['/en/items', '/en/items?kind=clothes&order=name', '/en/items?kind=clothes&category=clothing_part%3Ainvented-hats']) expect((await listOf(one))[0], one).toEqual([]);
	});
	it('keeps no room where nothing is found', async () => {
		const { body } = await openPage('/en/items?q=nothing-has-this-name');
		expect(elements(body, 'div').some((d) => d.attributes['data-later'] !== undefined)).toBe(false);
	});
});

describe('what a quest or an article names', () => {
	it('is a picture and a number among what one gets, and small before its name inside a sentence', async () => {
		const quest = await openPage('/en/guide/tasks/4', sampleReader, sampleArticleSource, pictured);
		const all = mentions(quest.body);
		const reward = all.find((a) => a.parent?.attributes.class?.split(' ').includes('things'))!;
		expect([elements(reward, 'img').length, flat(reward).endsWith('×1')]).toEqual([1, true]);
		// What is to be done names a thing within a line.
		expect(all.some((a) => a.attributes.class?.split(' ').includes('inline') && elements(a, 'img').length === 1)).toBe(true);
		const read = await openPage('/en/guide/start?ask=friendship', sampleReader, sampleArticleSource, pictured);
		const word = mentions(read.body)[0]!;
		expect(word.attributes).toMatchObject({ 'data-mention': '/en/card/1' });
		expect([elements(word, 'img').length, elements(word, 'span').some((s) => s.attributes.class?.includes('name'))]).toEqual([1, false]);
		// What a thing is made of stands there as on its own screen.
		expect(mentions(read.body).some((a) => a.parent?.attributes.class?.split(' ').includes('things'))).toBe(true);
	});
	it('is its name alone where there is no picture, and still a link', async () => {
		const { body } = await openPage('/en/guide/tasks/4');
		const [one] = mentions(body);
		expect(one!.attributes.href).toMatch(/^\/en\/items\//);
		expect(flat(one!)).not.toBe('');
		expect(mentions(body).flatMap((a) => elements(a, 'img'))).toEqual([]);
	});
});

describe('what is mentioned beside a thing', () => {
	it('is its name and number without a picture, and a link that works without a script', async () => {
		const { body } = await openPage('/en/items/2', with2(way({ costs: [cost('1', 20)] })));
		const [one] = mentions(elements(pane(body, 'facts')!, 'div').find((d) => d.attributes.class?.split(' ').includes('foot'))!);
		expect(one!.attributes).toMatchObject({ href: '/en/items/1', 'data-mention': '/en/card/1' });
		expect(flat(one!)).toMatch(/\S+.* ?20$/);
		expect(elements(one!, 'img')).toHaveLength(0);
	});
	it('is a picture and a number where there is one, and still has its name for who does not see it', async () => {
		const { body } = await openPage('/en/items/2', with2(way({ costs: [cost('1', 20)] })), sampleArticleSource, pictured);
		const [one] = mentions(elements(pane(body, 'facts')!, 'div').find((d) => d.attributes.class?.split(' ').includes('foot'))!);
		expect(elements(one!, 'img')).toHaveLength(1);
		expect(elements(one!, 'img')[0]!.attributes.alt).toBe('');
		const name = flat(elements(one!, 'span').find((s) => s.attributes.class?.includes('name'))!);
		expect(name).not.toBe('');
		expect(flat(one!)).toBe(`${name} 20`);
	});
	it('of a group is never one thing alone: the group is named, and what belongs to it stands inside', async () => {
		const slot = { kind: 'condition', tags: [{ role: 'all', state: 'resolved', label: 2 }], matches: [to('item', '1'), to('item', '2')], quantity: given(6) } as const;
		const { body } = await openPage('/en/items/2', with2(way({ costs: [slot as never] })), sampleArticleSource, pictured);
		const group = elements(pane(body, 'facts')!, 'summary').find((s) => s.attributes['data-group'] !== undefined)!;
		expect(flat(group)).toMatch(/ ?6$/);
		expect(mentions(group)).toHaveLength(0);
		expect(mentions(elements(group.parent!, 'div').find((d) => d.attributes['data-card'] !== undefined)!)).toHaveLength(2);
		// Of a single one nothing is to be chosen.
		const single = await openPage('/en/items/2', with2(way({ costs: [{ ...slot, matches: [to('item', '1')] } as never] })), sampleArticleSource, pictured);
		const foot = elements(pane(single.body, 'facts')!, 'div').find((d) => d.attributes.class?.split(' ').includes('foot'))!;
		expect(elements(foot, 'summary').some((s) => s.attributes['data-group'] !== undefined)).toBe(false);
		expect(flat(mentions(foot)[0]!)).toMatch(/ 6$/);
	});
	it('the price is at the foot of the card and not a second time above it', async () => {
		const { body } = await openPage('/en/items/2', with2(way({ via: to('character', '3'), costs: [cost('1', 20)] })));
		const facts = pane(body, 'facts')!;
		const foot = elements(facts, 'div').find((d) => d.attributes.class?.split(' ').includes('foot'))!;
		expect(mentions(foot)).toHaveLength(1);
		expect(mentions(elements(facts, 'dl')[0]!)).toHaveLength(0);
	});
});

describe('the small card', () => {
	it('has the name, the ways and the way to the whole item', async () => {
		const small = await card('2', with2(way({ via: to('character', '3'), costs: [cost('1', 20)], quantity: given(400) })));
		expect(elements(small, 'h2')).toHaveLength(1);
		const words = flat(small);
		// A merchant is a person and not a currency, and what one gives comes before what one gets.
		expect(words).toContain(m.item.merchant);
		expect(words.indexOf('20')).toBeLessThan(words.indexOf('400'));
		expect(elements(small, 'a').at(-1)!.attributes.href).toBe('/en/items/2');
		// Without a script there is nothing to close.
		expect(elements(small, 'button').every((b) => b.attributes.hidden !== undefined)).toBe(true);
	});
	it('says of many quests how many, with the way to their list, and has sets last', async () => {
		const quests = Array.from({ length: 9 }, () => way({ method: 'quest_reward', viaKind: 'quest', via: to('quest', '4') }));
		const set = way({ method: 'reward_table', viaKind: 'reward_table', holders: [{ kind: 'bundle', target: to('item', '1') }] });
		const small = await card('900', only900(set, ...quests));
		const link = elements(small, 'a').find((a) => textOf(a) === m.screen.manyQuests(9))!;
		const { body } = await openPage('/en/items/900', only900(set, ...quests));
		const at = link.attributes.href!.split('#')[1];
		expect(link.attributes.href).toBe(`/en/items/900#${at}`);
		expect(elements(body).some((e) => e.attributes.id === at)).toBe(true);
		const words = flat(small);
		expect(words.indexOf(m.item.holder.bundle)).toBeGreaterThan(words.indexOf(m.screen.manyQuests(9)));
		expect(elements(small, 'dt')).toHaveLength(3);
	});
	it('says first what one does for it, and of rewards that nothing names never that they are rewards', async () => {
		const open = way({ method: 'reward_table', viaKind: 'reward_table', via: { state: 'unresolved' }, costs: null });
		const made = way({ method: 'craft', viaKind: 'recipe', costs: [cost('1', 20)] });
		const doing = (...ways: Acquisition[]) => only({ gathering: 'fish' }, ...ways);
		const said = m.screen.onlyKind(m.screen.gathering.fish);
		for (const reader of [doing(open), doing(made, open)]) {
			const small = flat(await card('900', reader));
			expect(small).toContain(said);
			expect(small).not.toContain(m.method.reward_table);
			const { body } = await openPage('/en/items/900', reader);
			const first = elements(pane(body, 'facts')!, 'dl')[0]!;
			expect(flat(elements(first, 'dd')[0]!)).toBe(said);
			expect(elements(first, 'dt').map(flat)).not.toContain(m.method.reward_table);
		}
		const unknown = flat(await card('900', only({ openedBy: undefined }, open)));
		expect(unknown).toContain(m.screen.whereOpen);
		expect(unknown).not.toContain(m.method.reward_table);
	});
	it('is not there for what is no item', async () => {
		await expect(card('4')).rejects.toMatchObject({ status: 404 });
		await expect(card('1e1')).rejects.toMatchObject({ status: 404 });
	});
});

describe('what people give', () => {
	const quest = (level: number | null, n = 2) => way({ method: 'quest_reward', viaKind: 'quest', via: to('quest', '4'), level, quantity: given(n) });
	const ways = async (reader: Reader) => elements((await openPage('/en/items/2', reader)).body, 'section').find((s) => s.attributes['data-tab-body'] === 'get')!;
	it('stands under the person, with the quest, the number and the level that it needs', async () => {
		// The first of two is above already.
		const giver = (copy: typeof sample) => Object.assign(copy.entities.find((e) => e.type === 'quest' && e.id === '4')!, { giver: to('character', '3') });
		const reader = changed((copy) => {
			giver(copy);
			(copy.entities.find((e) => e.type === 'item' && e.id === '2') as WebItem).acquisition = [quest(3), quest(5), quest(7)];
		});
		const body = await ways(reader);
		const [people] = elements(body, 'ul').filter((u) => u.attributes.class?.split(' ').includes('people'));
		expect(people!.children.filter((c) => typeof c !== 'string' && (c as Element).name === 'li')).toHaveLength(1);
		expect(elements(people!, 'a').filter((a) => a.attributes.href === '/en/guide/people/3' || a.attributes.href?.endsWith('/3'))).toHaveLength(1);
		expect(flat(people!)).toContain(`${m.level} 5`);
		expect(flat(people!)).toContain('×2');
	});
	it('says nothing of a level that is not known', async () => {
		const list = elements(await ways(with2(quest(null), quest(null, 3), quest(null, 4))), 'ul').find((u) => u.attributes.class?.split(' ').includes('people'))!;
		expect(flat(list)).not.toContain(m.level);
	});
});

describe('names', () => {
	it('lose the part that the game fills in, from the colon before it on, in every language', () => {
		for (const locale of LOCALES) {
			expect(withoutGap(`Box of tins: ${NAME_GAP[locale]} tins`)).toBe('Box of tins');
			expect(withoutGap(`錫の箱：${NAME_GAP[locale]}枚`)).toBe('錫の箱');
			expect(withoutGap(`Box ${NAME_GAP[locale]} tins`)).toBe('Box tins');
			// Better an odd name than none.
			expect(withoutGap(NAME_GAP[locale])).toBe(NAME_GAP[locale]);
		}
		expect(withoutGap('Box: small')).toBe('Box: small');
	});
	it('may end a line inside only where a long word in katakana has two words, and are the same name', () => {
		for (const name of ['ペーパーバスケット', 'ローカットサンダル', 'フック付きペーパーバスケット', 'Round lamp', '丸いランプ', '']) expect(breaksOf(name).join('')).toBe(name);
		expect(breaksOf('ペーパーバスケット')).toEqual(['ペーパー', 'バスケット']);
		expect(breaksOf('ランプ')).toEqual(['ランプ']);
		for (const piece of breaksOf('ローカットサンダル')) expect(piece.length).toBeGreaterThan(2);
	});
	it('stand whole on a tile for who hovers it', async () => {
		const { body } = await openPage('/en/items');
		const tiles = elements(pane(body, 'list')!, 'ul').find((u) => u.attributes['data-look'] === 'tiles' && u.attributes['data-part'] === undefined)!;
		for (const a of elements(tiles, 'a').filter((e) => within(e, 'li'))) expect(a.attributes.title).toBeTruthy();
	});
});

describe('a tile', () => {
	it('says what the thing costs and how rare it is, and all of it to who does not see the signs', async () => {
		const reader = changed((copy) => {
			const item = copy.entities.find((e) => e.type === 'item' && e.id === '2') as WebItem;
			item.acquisition = [way({ costs: [cost('1', 1020), cost('2', 1)], via: to('character', '3') })];
		});
		const { body, data } = await openPage('/en/items', reader);
		const tile = elements(pane(body, 'list')!, 'li').find((li) => elements(li, 'a').some((a) => a.attributes.href?.startsWith('/en/items/2')) && within(li, 'ul'))!;
		const price = elements(tile, 'span').find((s) => s.attributes.class?.split(' ').includes('price'))!;
		expect(price.attributes.title).toMatch(/ 1020 \+ .* 1$/);
		expect(flat(price)).toContain('1,020');
		expect((data as { content: { shops: unknown[] } }).content.shops).toHaveLength(1);
		const shops = elements(body, 'select').find((s) => s.attributes.id === 'search-shop')!;
		expect(elements(shops, 'option')).toHaveLength(2);
	});
	it('says nothing of a price that is not known', async () => {
		const { body } = await openPage('/en/items', with2(way({})));
		expect(elements(pane(body, 'list')!, 'span').filter((s) => s.attributes.class?.split(' ').includes('price'))).toHaveLength(0);
	});
});

describe('ways that a player can use', () => {
	it('have no line for a thing without a record, which is still among all of them', async () => {
		const sources = { openedBy: [], moreSources: [{ state: 'candidate', value: [{ kind: 'shop_section', target: { state: 'unresolved' } }], reasons: ['shop_section_does_not_say_it_is_sold'] }] } as unknown as Partial<WebItem>;
		const reader = only(sources, way({ via: to('character', '3'), costs: [cost('1', 5)] }));
		expect(elements(await card('900', reader), 'dt')).toHaveLength(1);
		// Nothing else is known of it: that is said in one line.
		const alone = await card('900', only(sources));
		expect(elements(alone, 'dd').map(flat)).toEqual([m.screen.whereOpen]);
	});
	it('say of what one makes that how one learns it is open, and not that nobody knows how to get it', async () => {
		const made = way({ method: 'craft', viaKind: 'not_given', costs: [cost('1', 25)] });
		const open = way({ method: 'reward_table', viaKind: 'reward_table', via: { state: 'unresolved' }, costs: null });
		const get = async (more: Partial<WebItem>, ...ways: Acquisition[]) => {
			const { body } = await openPage('/en/items/900', only({ openedBy: [], moreSources: [], ...more }, ...ways));
			const part = elements(body, 'section').find((s) => s.attributes['data-tab-body'] === 'get');
			return { part: part ? flat(part) : '', top: flat(elements(pane(body, 'facts')!, 'dl')[0]!), ids: elements(body).flatMap((e) => (e.attributes.id === 'get-craft' ? [e.name] : [])) };
		};
		const alone = await get({}, made);
		expect(alone.part).toContain(m.screen.madeOpen);
		expect(alone.ids).toHaveLength(1);
		const both = await get({}, made, open);
		expect(both.part).toContain(m.screen.madeOpen);
		expect(both.part).not.toContain(m.screen.whereOpen);
		expect(both.part.indexOf(m.screen.onlyKind(m.method.reward_table))).toBeGreaterThan(both.part.indexOf(m.screen.madeOpen));
		for (const { top } of [alone, both]) expect(top).not.toContain(m.screen.whereOpen);
		// Said of nothing that has a recipe, that something opens, or that is sold as well.
		const recipe = { ...made, viaKind: 'recipe', via: { state: 'resolved', ref: { type: 'recipe', id: '6' } } } as Acquisition;
		for (const other of [await get({}, recipe), await get({}, made, way({ via: to('character', '3'), costs: [cost('1', 5)] })), await get({ openedBy: undefined }, open)]) expect(other.part).not.toContain(m.screen.madeOpen);
	});
	it('leave what a thing belongs to to its tags, which say it once', async () => {
		const TIER = 903;
		const reader = changed((copy) => {
			copy.labels.push({ label: TIER, locale: 'en', text: 'Invented step 1' });
			copy.entities.push({ ...(copy.entities.find((e) => e.type === 'item' && e.id === '2') as WebItem), id: '900', acquisition: [], uses: [], systems: undefined, classification: [{ kind: 'tier', label: { state: 'resolved', label: TIER } }] } as WebItem);
		});
		const facts = pane((await openPage('/en/items/900', reader)).body, 'facts')!;
		const above = flat(facts).split(m.screen.tabs.about)[0]!;
		expect(above.split('Invented step 1')).toHaveLength(2);
	});
	it('stand from few to many where they differ only in how much of one thing they take', () => {
		const takes = (id: string, n: number) => way({ method: 'craft', viaKind: 'not_given', costs: [cost(id, n)] });
		const [a, b, c, other, open] = [takes('1', 150), takes('1', 400), takes('1', 50), takes('2', 7), way({})];
		expect(byAmount([a, open, b, other, c])).toEqual([c, open, a, other, b]);
		expect(byAmount([])).toEqual([]);
	});
	it('say the name of a level where all the levels together have none and are nobody’s', async () => {
		const opened = way({ method: 'level_unlock', viaKind: 'progression', via: { state: 'resolved', ref: { type: 'progression', id: '8' } }, level: 2, quantity: { state: 'not_given' } });
		const reader = changed((copy) => {
			for (const e of copy.entities) if (e.type === 'progression' && e.id === '8') e.character = { state: 'not_given' };
			copy.texts = copy.texts.filter((t) => !(t.ref.type === 'progression' && t.ref.id === '8'));
			for (const position of [1, 2]) copy.texts.push({ ref: { type: 'progression', id: '8' }, part: { kind: 'level', position }, field: 'name', locale: 'en', text: `Sample step ${position}` });
			(copy.entities.find((e) => e.type === 'item' && e.id === '2') as WebItem).acquisition = [opened];
		});
		const small = flat(await card('2', reader));
		expect(small).toContain('Sample step 2');
		expect(small).not.toContain(m.nameless);
		const { body } = await openPage('/en/items/2', reader);
		expect(flat(pane(body, 'facts')!)).toContain('Sample step 2');
		expect(flat(pane(body, 'facts')!)).not.toContain('Sample step 1');
	});
});
