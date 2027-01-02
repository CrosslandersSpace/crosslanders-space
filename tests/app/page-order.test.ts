/** What a reader comes for stands first, and what holds for many lines is said once. */
import { describe, expect, it } from 'vitest';
import type { Target, WebShop } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const m = MESSAGES.en;
const open = async (path: string, reader?: Parameters<typeof openPage>[1]) => {
	const { body } = await openPage(`/en/${path}`, reader);
	return { body, text: textOf(body), headings: elements(body, 'h2').map(textOf) };
};
const inOrder = (all: string[], wanted: string[]) => all.filter((h) => wanted.some((w) => h.startsWith(w))).map((h) => wanted.find((w) => h.startsWith(w)));

describe('the order of a page', () => {
	it('an item has how to get it and its uses before its systems and tags', async () => {
		const { headings } = await open('items/1');
		const wanted = [m.acquisition, m.uses, m.sell, m.systems.titles.placement, m.recorded.marks];
		expect(inOrder(headings, wanted)).toEqual(wanted.filter((w) => headings.some((h) => h.startsWith(w))));
		expect(headings).toContain(m.recorded.marks);
	});
	it('a person has gifts and levels before who else is in the quests and what other pages say', async () => {
		const { headings } = await open('guide/people/3');
		const wanted = [m.givenQuests, m.gifts, m.details.giftXp, m.progression, m.lore.relations, m.backlinksTitle];
		const found = inOrder(headings, wanted);
		expect(found).toEqual(wanted.filter((w) => found.includes(w)));
		expect(found.length).toBeGreaterThan(2);
	});
	it('every way on the page leads to a heading of it', async () => {
		for (const path of ['items/1', 'guide/people/3']) {
			const { body } = await open(path);
			const ways = elements(body, 'a').flatMap((a) => (a.attributes.href?.startsWith('#') ? [a.attributes.href.slice(1)] : []));
			const ids = elements(body).flatMap((e) => e.attributes.id ?? []);
			expect(ways.length, path).toBeGreaterThan(1);
			for (const way of ways) expect(ids, path).toContain(way);
		}
		const nav = elements((await open('guide/people/3')).body, 'nav').find((n) => n.attributes['aria-label'] === m.item.parts)!;
		const headings = elements((await open('guide/people/3')).body, 'h2').map((h) => h.attributes.id);
		expect(elements(nav, 'a').length).toBeGreaterThan(1);
		for (const a of elements(nav, 'a')) {
			expect(headings).toContain(a.attributes.href!.slice(1));
		}
	});
});

describe('said once', () => {
	const nameless: Target = { state: 'unresolved' };
	const withShops = (merchants: Target[]) =>
		changed((copy) => {
			const [first] = copy.shops as WebShop[];
			copy.shops = merchants.map((merchant, i) => ({ ...first!, merchant, stock: first!.stock.map((s) => ({ ...s, option: i })) }));
		});
	it('merchants without a name that offer the same are one tile, and the note about offers stands once', async () => {
		const shops = withShops([nameless, nameless, { state: 'resolved', ref: { type: 'character', id: '3' } }]);
		const { body } = await open('guide/economy', shops);
		expect(elements(body, 'a').filter((a) => a.attributes.href?.includes('?shop='))).toHaveLength(2);
		// The second of them opens the same.
		const { text } = await open('guide/economy?shop=1', shops);
		expect(text).toContain(m.places.merchants.same(2));
		expect(text.split(m.stockNote)).toHaveLength(2);
		// All of them can still be linked to.
		const ids = elements(body, 'span').map((e) => e.attributes.id);
		for (const i of [0, 1, 2]) expect(ids).toContain(`shop-${i}`);
	});
	it('quests that name no giver, only if there are several', async () => {
		const { text } = await open('guide/quests');
		const silent = text.split(`${m.giver}: ${m.gap.not_given}`).length - 1;
		expect([silent, text.includes(m.questMap.noGiver)]).toEqual([0, true]);
	});
});
