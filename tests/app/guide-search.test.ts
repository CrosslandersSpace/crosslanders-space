import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { item, names, world } from '../fixtures/guide.ts';
import { follow, hrefs, openMain, words } from '../fixtures/guide-pages.ts';
import { elements, textOf } from '../fixtures/html.ts';

const m = MESSAGES.en;
const found = async (query: string, projection?: WebProjection) => {
	const list = elements(await openMain(`/en/items${query}`, projection), 'ul').find((u) => u.attributes.class === 'results' && !u.attributes['data-part']);
	return list ? elements(list, 'li').filter((l) => l.parent === list).map((l) => textOf(elements(l, 'a')[0]!)) : [];
};

describe('I01V finding items', () => {
	it('I01V-T: an item without a category is found like any other', async () => {
		expect(await found('?q=spade')).toEqual(['Small spade']);
		expect(await found('?category=decor_category:lights')).toEqual(['Round lamp']);
	});
	it('I01V-T: nothing internal is a word to search for', async () => {
		// The words of the data are no names: neither a kind, nor a state, nor the title of a system.
		for (const word of ['harvestSource', 'not_given', 'decor_category', 'offering', 'npc']) expect(await found(`?q=${word}`), word).toEqual([]);
		// A label is a category to choose, and not a name of the item.
		expect(await found('?q=Lights')).toEqual([]);
	});
	it('I01V-T: finding nothing does not say that there is nothing', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const { nothing, nothingAdvice, clear } = MESSAGES[locale].search;
			const page = await openMain(`/${locale}/items?q=zzz`);
			expect(words(page)).toContain(`${nothing} ${nothingAdvice}`);
			expect(follow(page, clear)).toBe(`/${locale}/items`);
		}
	});
	it('I01V-T: nobody is told that they do not own something, because the site does not know', async () => {
		const page = await openMain('/en/items');
		// The reader's own notes are a different thing, and not in the search.
		const [search] = elements(page, 'form').filter((f) => f.attributes['aria-label'] === MESSAGES.en.search.items);
		const choices = elements(search!, 'select').flatMap((s) => elements(s, 'option')).map(textOf);
		expect(choices.join(' ')).not.toMatch(/own|collected|missing/i);
		// With JavaScript off, and to everybody the same: an answer of a reader is nowhere in it.
		expect(words(await openMain('/en/items?owned=no'))).toBe(words(page));
	});
	it('I01V-T: the pages of one search have every item once', async () => {
		const ids = Array.from({ length: 130 }, (_, i) => 1101 + i);
		const many: WebProjection = {
			...world,
			entities: [...world.entities, ...ids.map((id) => item(id))],
			// Names that are alike: only a stable order keeps the pages apart.
			texts: [...world.texts, ...names('item', Object.fromEntries(ids.map((id) => [id, `Shell ${id % 7}`])))]
		};
		const seen: string[] = [];
		let address: string | undefined = '/en/items?q=shell';
		while (address) {
			const page = await openMain(address, many);
			seen.push(...hrefs(page).flatMap((h) => /\/items\/(\d+)/.exec(h)?.[1] ?? []));
			address = elements(page, 'a').find((a) => a.attributes.rel === 'next')?.attributes.href;
		}
		expect(seen).toHaveLength(130);
		expect(new Set(seen).size).toBe(130);
	});

	it('tells items with one name apart, and leads back from one of them', async () => {
		const twins: WebProjection = { ...world, entities: [...world.entities, item(120)], texts: [...world.texts, ...names('item', { 120: 'Round lamp' })] };
		const page = await openMain('/en/items?q=round', twins);
		// By what a player can see, and not by a number that only this site has.
		const rows = elements(page, 'li').filter((li) => elements(li, 'span').some((s) => ['item:103', 'item:120'].includes(s.attributes['data-record'] ?? ''))).map(textOf);
		expect(new Set(rows).size).toBe(2);
		expect(words(page)).not.toMatch(/\b(103|120)\b/);
		const lamp = await openMain(hrefs(page).find((h) => h.startsWith('/en/items/103'))!, twins);
		expect(follow(lamp, m.screen.toList)).toBe('/en/items?q=round');
		expect(hrefs(page)).toContain('/en/items/collection');
	});
	it('takes conditions back one by one', async () => {
		const page = await openMain('/en/items?category=decor_category:lights&method=craft&q=lamp');
		expect(hrefs(page)).toEqual(expect.arrayContaining(['/en/items?q=lamp&method=craft', '/en/items?q=lamp&category=decor_category%3Alights']));
	});
});
