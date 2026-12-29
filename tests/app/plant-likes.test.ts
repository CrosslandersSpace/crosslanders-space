/** What a plant likes, on its page, and on that of a decoration the plants that like it. */
import { describe, expect, it } from 'vitest';
import type { WebItem, WebProjection } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const to = (id: string) => ({ state: 'resolved', ref: { type: 'item', id } }) as const;
const item = (copy: WebProjection, id: string) => copy.entities.find((e) => e.type === 'item' && e.id === id) as WebItem;
/** Label 1 is the rarity of item 2, which the list can be narrowed by. Nothing has 987002. */
const liked = (change: (plant: NonNullable<WebItem['plant']>, one: WebItem) => void = () => {}) =>
	changed((copy) => {
		const one = item(copy, '1');
		one.plant = { highest: 3, likes: [{ tags: [{ role: 'all', state: 'resolved', label: 1 }], examples: [to('2')] }] };
		change(one.plant, one);
		item(copy, '2').likedBy = { total: 9, examples: [to('1')] };
		copy.labels.push({ label: 987002, locale: 'en', text: 'IntGlow' }, { label: 987002, locale: 'ja', text: 'IntGlow' });
	});
const plantOf = async (path: string, of?: ReturnType<typeof liked>) => {
	const { body } = await openPage(path, of);
	const lists = elements(body, 'dl').filter((l) => (l.attributes.class ?? '').split(' ').includes('plant'));
	return { body, words: lists.map((l) => textOf(l).replace(/\s+/g, ' ').trim()).join('|'), links: lists.flatMap((l) => elements(l, 'a').map((a) => a.attributes.href)) };
};

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale].plants;
	it('a plant says how happy it can be and what it likes: a way to all of these, and to some', async () => {
		const { words, links, body } = await plantOf(`/${locale}/items/1`, liked());
		expect(words).toContain(`${m.highest} ♥ 3`);
		expect(words).toContain(m.likes);
		expect(links).toEqual([expect.stringMatching(new RegExp(`^/${locale}/items\\?category=rarity%3A`)), `/${locale}/items/2`]);
		const list = await openPage(links[0]!.replaceAll('&amp;', '&'), liked());
		expect(elements(list.body, 'a').some((a) => a.attributes.href?.startsWith(`/${locale}/items/2`))).toBe(true);
		// Once, and not beside the pictures.
		expect(words).not.toContain(m.open);
		expect(textOf(body).split(m.open)).toHaveLength(2);
	});
	it('what it is good for stands only at what can fall ill', async () => {
		expect((await plantOf(`/${locale}/items/1`, liked())).words).not.toContain(m.good);
		const tree = liked((_, one) => (one.needs = [{ goal: 'tree_medicine', slots: [{ kind: 'target', target: to('2'), conditional: false, tags: [], quantity: { state: 'given', value: 1 } }] }]));
		expect((await plantOf(`/${locale}/items/1`, tree)).words).toContain(m.good);
	});
	it('a tag that no list can be narrowed by is a word, and what is not known is not said', async () => {
		const { words, links } = await plantOf(
			`/${locale}/items/1`,
			liked((plant) => {
				plant.highest = null;
				plant.likes = [{ tags: [{ role: 'all', state: 'resolved', label: 987002 }], examples: [], disliked: true }];
			})
		);
		expect(words).toBe(`${m.dislikes} IntGlow`);
		expect(links).toEqual([]);
	});
	it('a decoration says quietly who likes it', async () => {
		const { words, links, body } = await plantOf(`/${locale}/items/2`, liked());
		expect(words).toContain(m.likedBy);
		expect(words).toContain(MESSAGES[locale].screen.andOthers);
		expect(links).toEqual([`/${locale}/items/1`]);
		expect(textOf(body)).not.toContain(m.open);
	});
	it('nothing is said where the release says nothing', async () => {
		for (const id of ['1', '2']) expect((await plantOf(`/${locale}/items/${id}`)).words).toBe('');
	});
});
