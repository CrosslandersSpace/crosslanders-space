import { describe, expect, it } from 'vitest';
import type { EntityRef, Target, TextRow, WebCollection, WebProjection } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { RECORDS_PER_PAGE } from '../../src/lib/server/read-model/lists.ts';
import { cards, hrefs, openMain } from '../fixtures/guide-pages.ts';
import { world } from '../fixtures/guide.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';

const m = MESSAGES.en;
const to = (id: string): Target => ({ state: 'resolved', ref: { type: 'collection', id } });
const lamp: Target = { state: 'resolved', ref: { type: 'item', id: '101' } };
const blank = { type: 'collection', categories: null, groups: null, members: null, items: null, rewards: null, grantCondition: 'not_given' } as const;
/** A category, its group and, on the next page of the list, a set of the group. */
const category: WebCollection = { ...blank, id: '900', kind: 'category', members: [to('901')] };
const group: WebCollection = { ...blank, id: '901', kind: 'group', categories: [to('900')], members: [to('999')] };
const set: WebCollection = {
	...blank,
	id: '999',
	kind: 'set',
	categories: [to('900')],
	groups: [to('901')],
	items: [lamp],
	rewards: [{ target: lamp, quantity: { state: 'given', value: 1 } }]
};
const between = Array.from({ length: RECORDS_PER_PAGE }, (_, i): WebCollection => ({ ...set, id: String(910 + i), groups: [], rewards: [] }));
const name = (id: string, text: string, locale: TextRow['locale'] = 'en'): TextRow => ({
	ref: { type: 'collection', id } as EntityRef, part: null, field: 'name', locale, text
});
const shown = (last: WebCollection = set): WebProjection => ({
	...world,
	entities: [...world.entities.filter((e) => e.type !== 'collection'), category, group, ...between, last],
	texts: [...world.texts, name('900', 'Invented hall'), name('901', 'Invented shelf'), name('999', 'Invented lamps')]
});
const card = async (address: string, title: string, projection = shown()): Promise<Element> => {
	const found = cards(await openMain(address, projection), 'h2').get(title);
	expect(found, title).toBeDefined();
	return found!;
};
const lines = (root: Element) => elements(root, 'p').map((p) => textOf(p).replace(/\s+/g, ' ').trim());

describe('I03V the collections of the game', () => {
	it('says of each what kind it is, in words of this site', async () => {
		for (const [address, title, kind] of [
			['/en/items/collection', 'Invented hall', 'category'],
			['/en/items/collection', 'Invented shelf', 'group'],
			['/en/items/collection?page=2', 'Invented lamps', 'set']
		] as const)
			expect(lines(await card(address, title))[0]).toBe(`${m.questKind}: ${m.collection.kind[kind]}`);
		const ja = lines(await openMain('/ja/items/collection', shown()));
		expect(ja).toContain(`${MESSAGES.ja.questKind}: ${MESSAGES.ja.collection.kind.category}`);
	});
	it('leads from a set to its group and its category, and from them to what is in them', async () => {
		const last = await card('/en/items/collection?page=2', 'Invented lamps');
		expect(lines(last)).toEqual(expect.arrayContaining([`${m.collection.group}: Invented shelf`, `${m.collection.category}: Invented hall`]));
		expect(hrefs(last)).toEqual(expect.arrayContaining(['/en/items/collection#collection-901', '/en/items/collection#collection-900']));
		expect(hrefs(await card('/en/items/collection', 'Invented shelf'))).toEqual(
			expect.arrayContaining(['/en/items/collection#collection-900', '/en/items/collection?page=2#collection-999'])
		);
		for (const [address, id] of [['/en/items/collection', 'collection-901'], ['/en/items/collection?page=2', 'collection-999']] as const)
			expect(elements(await openMain(address, shown()), 'h2').filter((h) => h.attributes.id === id)).toHaveLength(1);
	});
	it('has no line for what a kind is never in, and says when nothing is noted', async () => {
		const top = lines(await card('/en/items/collection', 'Invented hall'));
		expect(top.filter((l) => l.startsWith(`${m.collection.group}:`) || l.startsWith(`${m.collection.category}:`))).toEqual([]);
		const alone = await card('/en/items/collection?page=2', 'Invented lamps', shown({ ...set, groups: [] }));
		expect(lines(alone)).toContain(`${m.collection.group}: ${m.gap.unknown}`);
	});
	it('says that the condition of a reward is not confirmed, only where there are rewards', async () => {
		const last = await card('/en/items/collection?page=2', 'Invented lamps');
		expect(lines(last).filter((l) => l === m.collection.grant)).toHaveLength(1);
		expect(lines(await card('/en/items/collection', 'Invented hall'))).not.toContain(m.collection.grant);
	});
});
