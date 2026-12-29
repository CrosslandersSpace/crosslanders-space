import { describe, expect, it } from 'vitest';
import type { Target, WebCollection } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { cards, hrefs, openMain } from '../fixtures/guide-pages.ts';
import { readerOf } from '../fixtures/guide.ts';
import { openPage } from '../fixtures/pages.ts';
import { collections, reading } from '../fixtures/reading.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';

const m = MESSAGES.en;
const to = (id: string): Target => ({ state: 'resolved', ref: { type: 'collection', id } });
const lamp: Target = { state: 'resolved', ref: { type: 'item', id: '109' } };
const list = '/en/items/collection';
const lines = (root: Element) => elements(root, 'p').map((p) => textOf(p).replace(/\s+/g, ' ').trim());
/** What stands in the one place for what is not known. */
const aboutOf = (page: Element) => elements(page, 'details').filter((d) => 'data-about' in d.attributes).flatMap(lines);
const headings = (root: Element, name: string) => elements(root, name).map((h) => textOf(h).replace(/\s+/g, ' ').trim());

describe('I03V the collections of the game', () => {
	it('has a card for a category, its groups folded in it in the order of the game, and their sets inside', async () => {
		const page = await openMain(list, reading);
		expect(elements(page, 'h2').filter((h) => h.attributes.id?.startsWith('collection-')).map(textOf)).toEqual(['Spades', 'Shore finds']);
		const card = cards(page, 'h2').get('Shore finds')!;
		expect(headings(card, 'summary').filter((s) => s.includes('months'))).toEqual(['Warm months (2)', 'Cold months (1)']);
		const [warm] = elements(card, 'details');
		// The first lies open, the others are folded.
		expect(elements(page, 'details').filter((d) => 'open' in d.attributes)).toEqual([warm]);
		// The second is not named by the group, but says that it belongs there.
		expect(headings(warm!, 'h3')).toEqual(['Clays', 'Benches']);
		expect(hrefs(warm!)).toEqual(['/en/items/102', '/en/items/103', '/en/items/108', '/en/items/104', '/en/items/108']);
		// Each thing that can be noted has its stamp and the place of its other marks.
		const [stamps, marks] = [elements(warm!, 'button').filter((b) => 'data-stamp' in b.attributes), elements(warm!, 'span').flatMap((s) => s.attributes['data-record'] ?? [])];
		expect(marks).toEqual(['item:102', 'item:103', 'item:104']);
		expect(stamps).toHaveLength(marks.length);
		expect(textOf(warm!)).toContain(m.gap.unresolved);
	});
	it('says again nothing that its place shows, and what is not known at the end', async () => {
		const page = await openMain(list, reading);
		const card = cards(page, 'h2').get('Shore finds')!;
		expect(lines(card).filter((l) => /^(Group|Category):/.test(l))).toEqual([]);
		const alone = cards(page, 'h2').get('Spades')!;
		expect(lines(alone)).toContain(`${m.collection.category}: Shore finds`);
		expect(lines(alone).join()).not.toContain(m.gap.unknown);
		expect(aboutOf(page)).toEqual(expect.arrayContaining(['Spades', `${m.collection.group}: ${m.gap.unknown}`]));
		expect(hrefs(alone)).toContain(`${list}#collection-900`);
		// In a second category that it does not stand in, it says so.
		const two = structuredClone(reading);
		(two.entities.find((e) => e.id === '920') as WebCollection).categories!.push({ state: 'unresolved' });
		expect(lines(await openMain(list, two)).filter((l) => l.startsWith(`${m.collection.category}:`))).toHaveLength(2);
	});
	it('says once for the page that the condition of the rewards is not confirmed', async () => {
		expect(aboutOf(await openMain(list, reading)).filter((l) => l === m.collection.grant)).toHaveLength(1);
		const without = structuredClone(reading);
		for (const e of without.entities) if (e.type === 'collection') e.rewards = null;
		expect(lines(await openMain(list, without))).not.toContain(m.collection.grant);
	});
	it('is opened by a link to what is folded away, and only by one that is true', async () => {
		const link = hrefs(await openMain('/en/items/104', reading)).find((h) => h.includes('#collection-'))!;
		expect(link).toBe(`${list}?list=collection-902#collection-922`);
		const page = await openMain(link.split('#')[0]!, reading);
		expect(elements(page, 'details').filter((d) => 'open' in d.attributes).map((d) => headings(d, 'summary')[0])).toEqual(['Warm months (2)']);
		expect(elements(page, 'h3').filter((h) => h.attributes.id === 'collection-922')).toHaveLength(1);
		const other = await openMain(`${list}?list=collection-901`, reading);
		expect(elements(other, 'details').filter((d) => 'open' in d.attributes).map((d) => headings(d, 'summary')[0])).toEqual(['Cold months (1)']);
		expect(hrefs(await openMain('/en/items/106', reading))).toContain(`${list}#collection-923`);
		for (const wrong of ['collection-900', 'collection-922', 'collection-9', 'nothing'])
			expect((await openPage(`${list}?list=${wrong}`, readerOf(reading))).status, wrong).toBe(404);
	});
	it('ends a page before it gets too long, and leads to the right one', async () => {
		const many = Array.from({ length: 40 }, (_, i): WebCollection => ({ ...collections[0]!, id: String(1000 + i), groups: [to(i % 2 ? '991' : '993')] }));
		const above = (['990', '992'] as const).flatMap((id): WebCollection[] => [
			{ ...collections.at(-1)!, id, members: [] },
			{ ...collections.at(-2)!, id: String(Number(id) + 1), categories: [to(id)], members: [] }
		]);
		const long = { ...reading, entities: [...reading.entities.filter((e) => e.type !== 'collection'), ...above, ...many, ...collections.filter((c) => c.id !== '923'), { ...collections[0]!, id: '1100', groups: [to('993')], items: [lamp] }] };
		const counts: number[] = [];
		for (let n = 1; n < 4; n++) {
			const { status, body } = await openPage(`${list}?page=${n}`, readerOf(long));
			if (status === 200) counts.push(elements(body, 'h2').filter((h) => h.attributes.id?.startsWith('collection-')).length);
		}
		expect(counts).toEqual([3]);
		const longer = { ...long, entities: [...long.entities, ...many.map((c, i) => ({ ...c, id: String(1200 + i) }))] };
		expect((await openPage(`${list}?page=2`, readerOf(longer))).status).toBe(200);
		expect(hrefs(await openMain('/en/items/109', longer))).toContain(`${list}?list=collection-993&page=2#collection-1100`);
		expect(elements(await openMain(`${list}?list=collection-993&page=2`, longer), 'h3').some((h) => h.attributes.id === 'collection-1100')).toBe(true);
	});
});
