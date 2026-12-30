/** What a thing takes after it is there, and the way back from the material, on the pages. */
import { describe, expect, it } from 'vitest';
import type { Slot, WebItem } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const to = (id: string) => ({ state: 'resolved', ref: { type: 'item', id } }) as const;
const slot = (id: string, value: number): Slot => ({ kind: 'target', target: to(id), conditional: false, tags: [], quantity: { state: 'given', value } });
type Copy = { entities: { type: string; id: string }[] };
const item = (copy: Copy, id: string) => copy.entities.find((e) => e.type === 'item' && e.id === id) as WebItem;
/** Item 2 takes item 1, and so do so many others. */
const reader = (others: number) =>
	changed((copy) => {
		const base = item(copy, '2');
		base.needs = [{ goal: 'repair_storm_damage', slots: [slot('1', 4)] }];
		copy.entities.push(...Array.from({ length: others }, (_, i) => ({ ...base, id: String(3000 + i) })));
	});
const needsOf = async (path: string, of?: ReturnType<typeof reader>) => {
	const { body } = await openPage(path, of);
	const lists = elements(body, 'dl').filter((l) => (l.attributes.class ?? '').split(' ').includes('needs'));
	return { body, words: lists.map((l) => textOf(l).replace(/\s+/g, ' ').trim()), links: lists.flatMap((l) => elements(l, 'a').map((a) => a.attributes.href)) };
};

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	it('a thing has one line with what a repair takes, each a way to that material', async () => {
		const { words, links } = await needsOf(`/${locale}/items/2`, reader(0));
		expect(words).toHaveLength(1);
		expect(words[0]).toContain(m.needs.goal.repair_storm_damage);
		expect(words[0]).toMatch(/4$/);
		expect(links).toEqual([`/${locale}/items/1`]);
	});
	it('of two lists for one thing it does not say that a player can choose', async () => {
		const two = changed((copy) => {
			item(copy, '2').needs = [slot('1', 4), slot('1', 9)].map((one) => ({ goal: 'repair_storm_damage', slots: [one] }));
		});
		const { words } = await needsOf(`/${locale}/items/2`, two);
		expect(words[0]).toContain(m.needs.which);
		expect(words[0]!.split(' ')).not.toContain(m.screen.or);
		expect((await needsOf(`/${locale}/items/2`, reader(0))).words[0]).not.toContain(m.needs.which);
	});
	it('a material leads to the few things that take it', async () => {
		const { words, links } = await needsOf(`/${locale}/items/1`, reader(1));
		expect(words[0]).toContain(m.needs.repair);
		expect(links).toEqual([`/${locale}/items/2`, `/${locale}/items/3000`]);
	});
	it('of many it says only how many, and leads to their list on the same page', async () => {
		const { body, words, links } = await needsOf(`/${locale}/items/1`, reader(60));
		expect(words[0]).toContain(m.needs.things(61));
		expect(links).toEqual(['#in-repair']);
		expect(elements(body, 'h3').some((h) => h.attributes.id === 'in-repair')).toBe(true);
	});
	it('nothing is said where the release says nothing', async () => {
		for (const id of ['1', '2']) expect((await needsOf(`/${locale}/items/${id}`)).words).toEqual([]);
	});
	it('a sentence of the game stands there with its number', async () => {
		const label = 987001;
		const { body } = await openPage(
			`/${locale}/items/2`,
			changed((copy) => {
				item(copy, '2').said = [{ state: 'resolved', label }];
				(copy as unknown as { labels: object[] }).labels.push({ label, locale, text: 'IntRest 6.' });
			})
		);
		expect(elements(body, 'p').filter((p) => (p.attributes.class ?? '').split(' ').includes('said')).map((p) => textOf(p).trim())).toEqual(['IntRest 6.']);
	});
	it('no word says that something is still needed', () => {
		expect(JSON.stringify([m.needs.goal, m.needs.repair, m.needs.care])).not.toMatch(/still|まだ|あと\d/i);
	});
});
