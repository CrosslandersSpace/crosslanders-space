/** What a reader sees of a search: why something is there, what is only suggested, and one word for one meaning. */
import { describe, expect, it } from 'vitest';
import { alike } from '../../src/lib/alike.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { apart } from '../../src/lib/result-groups.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const words = async (address: string) => textOf((await openPage(address)).body).replace(/\s+/g, ' ');

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	it('an errand stands with the errands and says it once, and a quest with the quests', async () => {
		const { body } = await openPage(`/${locale}/search?q=sample&type=quest`);
		const groups = new Map(elements(body, 'h3').map((h) => [textOf(h).trim(), elements(body, 'ul').find((u) => u.attributes['aria-labelledby'] === h.attributes.id)!]));
		const ids = (word: string) => elements(groups.get(word)!, 'a').map((a) => /\/(\d+)(?:\?|$)/.exec(a.attributes.href!)![1]);
		expect([...groups.keys()].sort()).toEqual([m.search.types.errand, m.search.types.quest].sort());
		expect(ids(m.search.types.errand)).toContain('4');
		expect(elements(groups.get(m.search.types.errand)!, 'p').map(textOf).join()).not.toContain(m.search.types.errand);
		expect(ids(m.search.types.quest)).toContain('5');
	});
	it('each kind has its sign or picture and one heading, with the kind of the best match first', async () => {
		const { body } = await openPage(`/${locale}/search?q=sample`);
		const main = elements(body, 'main')[0]!;
		const lists = elements(main, 'ul').filter((u) => u.attributes['aria-labelledby']?.startsWith('found-'));
		expect(new Set(lists.map((u) => u.attributes['aria-labelledby'])).size).toBe(lists.length);
		expect(lists.length).toBeGreaterThan(2);
		for (const li of lists.flatMap((u) => elements(u, 'li'))) expect(elements(li, 'img').length + elements(li, 'svg').length).toBeGreaterThan(0);
	});
	it('the kind is chosen beside the field, keeps the words, and goes along with a new search', async () => {
		const { body } = await openPage(`/${locale}/search?q=sample&type=quest`);
		const kinds = elements(elements(body, 'nav').find((n) => n.attributes.id === 'site-kinds')!, 'a');
		expect(kinds.map((a) => a.attributes.href)).toContain(`/${locale}/search?q=sample&type=item`);
		expect(kinds.filter((a) => a.attributes['aria-current']).map((a) => a.attributes.href)).toEqual([`/${locale}/search?q=sample&type=quest`]);
		expect(elements(body, 'input').filter((i) => i.attributes.type === 'hidden').map((i) => [i.attributes.name, i.attributes.value])).toEqual([['type', 'quest']]);
	});
	it('a wrong word leads to names that are written nearly so, which are no results', async () => {
		const { body } = await openPage(`/${locale}/search?q=lantren&type=item`);
		const text = textOf(body);
		expect(text).toContain(m.search.nothing);
		expect(text).toContain(m.search.near);
		expect(text).toContain(m.search.nearNote);
		const list = elements(body, 'ul').find((u) => u.attributes['aria-labelledby'] === 'near')!;
		const [first] = elements(list, 'a');
		expect(first!.attributes.href).toMatch(/&type=item#found$/);
		expect(textOf((await openPage(first!.attributes.href!)).body)).not.toContain(m.search.nothing);
		expect(await words(`/${locale}/search?q=zzz`)).not.toContain(m.search.near);
	});
});

it('a list in which nothing is found leads to the search of the whole site', async () => {
	const { body } = await openPage('/en/guide/explore?list=landmarks&q=zzz');
	expect(elements(body, 'a').map((a) => a.attributes.href)).toContain('/en/search?q=zzz');
});

it('of choices without a name only one that is alone in its group is offered', () => {
	const choices = [['a', ''], ['a', 'x'], ['b', ''], ['b', ''], ['b', 'y'], ['b', '']] as const;
	const left = alike([...choices], ([group]) => group, ([, name]) => name === '');
	expect(choices.filter((c) => !left.has(c))).toEqual([['a', ''], ['a', 'x'], ['b', 'y']]);
	expect(left.size).toBe(3);
});

it('says of things with one name only what tells them apart', () => {
	// One word that the other has not, and nothing that both have.
	expect(apart([['Tables', 'Small'], ['Crafting']], [[['Tables', 'Large'], ['Crafting']]])).toEqual([[0, [1]]]);
	expect(apart([['Tables'], ['Crafting']], [[['Tables'], ['Shop']]])).toEqual([[1, [0]]]);
	// Among three each word of it is also with another one: then all of them.
	expect(apart([['Red', 'Small']], [[['Red', 'Large']], [['Blue', 'Small']]])).toEqual([[0, [0, 1]]]);
	// Nothing does: all that is known.
	expect(apart([['Tables'], [], ['Crafting']], [[['Tables'], [], ['Crafting']]])).toEqual([[0, [0]], [2, [0]]]);
	expect(apart([[], []], [[['Tables'], []]])).toEqual([]);
});
