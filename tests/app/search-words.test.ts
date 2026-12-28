/** What a reader sees of a search: why something is there, what is only suggested, and one word for one meaning. */
import { describe, expect, it } from 'vitest';
import { alike } from '../../src/lib/alike.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const words = async (address: string) => textOf((await openPage(address)).body).replace(/\s+/g, ' ');

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	it('an errand has one tag for being one, and a quest keeps its type', async () => {
		const { body } = await openPage(`/${locale}/search?q=sample&type=quest`);
		const tags = new Map(
			elements(body, 'ul')
				.filter((u) => u.attributes['aria-label'] === m.search.type)
				.map((u) => [/\/(\d+)(?:\?|$)/.exec(elements(u.parent!, 'a')[0]!.attributes.href!)![1], elements(u, 'li').map((t) => textOf(t).trim())])
		);
		expect(tags.get('4')).toHaveLength(1);
		expect(tags.get('4')).not.toContain(m.search.types.errand);
		// Without a word of the game the type is all that there is.
		expect(tags.get('5')).toEqual([m.search.types.quest]);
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
	const { body } = await openPage('/en/guide/explore?q=zzz');
	expect(elements(body, 'a').map((a) => a.attributes.href)).toContain('/en/search?q=zzz');
});

it('of choices without a name only one that is alone in its group is offered', () => {
	const choices = [['a', ''], ['a', 'x'], ['b', ''], ['b', ''], ['b', 'y'], ['b', '']] as const;
	const left = alike([...choices], ([group]) => group, ([, name]) => name === '');
	expect(choices.filter((c) => !left.has(c))).toEqual([['a', ''], ['a', 'x'], ['b', 'y']]);
	expect(left.size).toBe(3);
});
