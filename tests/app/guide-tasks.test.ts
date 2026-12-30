import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { cards, follow, hrefs, openMain, PROMISES, words } from '../fixtures/guide-pages.ts';
import { readerOf, world } from '../fixtures/guide.ts';
import { elements } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';
import { MATCHES_IN_LIST, MATCHES_OF_MANY } from '../../src/lib/server/read-model/lists.ts';

const m = MESSAGES.en;
const errands = async (query: string) => [...cards(await openMain(`/en/guide/tasks?${query}`), 'h3').keys()];

describe('G04 errands and bounties', () => {
	it('finds an errand by name, list, kind and what there is to do', async () => {
		expect(await errands('')).toEqual(['Reeds for the roof', 'Something earthen', 'Reeds again']);
		expect(await errands('q=reeds')).toEqual(['Reeds for the roof', 'Reeds again']);
		expect(await errands('q=reeds&kind=errand_list:evening-list')).toEqual(['Reeds again']);
		expect(await errands('kind=quest_kind:errand_bounty')).toEqual(['Something earthen']);
		expect(await errands('kind=goal:harvest')).toEqual(['Reeds for the roof']);
	});
	it('goes from an item to the errands that ask for it or give it', async () => {
		expect(await errands('q=coin&by=reward')).toEqual(['Reeds for the roof']);
		expect(await errands('q=lamp&by=reward')).toEqual([]);
		expect(await errands('q=lamp&by=reward_condition')).toEqual(['Something earthen']);
		expect(await errands('q=reed&by=goal')).toEqual(['Reeds for the roof']);
		expect(await errands('q=clay&by=goal_condition')).toEqual(['Something earthen']);
	});

	it('names what an errand asks for by a condition, and leads on if many things meet it', async () => {
		const list = (count: number) => {
			const things = Array.from({ length: count }, (_, i) => ({ state: 'resolved' as const, ref: { type: 'item' as const, id: String(101 + (i % 8)) } }));
			return openMain('/en/guide/tasks', ({ ...world, entities: world.entities.map((e) => (e.type === 'quest' && e.id === '503' ? { ...e, objectives: e.objectives.map((o) => ({ ...o, targetMatches: things })) } : e)) }));
		};
		const cardOf = (page: Awaited<ReturnType<typeof list>>) => cards(page, 'h3').get('Something earthen')!;
		const groups = (page: Awaited<ReturnType<typeof list>>) => elements(cardOf(page), 'summary').filter((s) => s.attributes['data-group'] !== undefined);
		expect(groups(await list(8)).map(words)).toEqual(['Earths']);
		expect(hrefs(cardOf(await list(8)))).toEqual(expect.arrayContaining(['/en/items/101', '/en/items/108']));
		expect(words(cardOf(await list(MATCHES_IN_LIST)))).not.toContain(m.more(1).slice(1));
		// Of too many the list has a few, and leads to the page of the errand, which has all.
		const many = cardOf(await list(MATCHES_IN_LIST + 1));
		const rest = elements(many, 'a').find((a) => words(a) === m.more(MATCHES_IN_LIST + 1 - MATCHES_OF_MANY))!;
		expect(rest.attributes.href).toBe('/en/guide/tasks/503');
		expect(hrefs(many).filter((h) => h.startsWith('/en/items/10'))).toHaveLength(MATCHES_OF_MANY + 1);
	});
	it('G04-T: without a known renewal there is no time left and nothing to take now', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const note = MESSAGES[locale].errandNote;
			const list = words(await openMain(`/${locale}/guide/tasks`));
			expect(list).toContain(note);
			expect(list.replace(note, '')).not.toMatch(PROMISES);
			const one = words(await openMain(`/${locale}/guide/tasks/502`));
			// Nothing is known of it, and a line without a value is not shown.
			expect(one).not.toContain(`${MESSAGES[locale].repeat}:`);
			expect(one).not.toMatch(PROMISES);
		}
	});
	it('G04-T: goals and rewards can be reached, and an errand is no ordinary quest', async () => {
		const list = '/en/guide/tasks?q=roof';
		const page = await openMain(list);
		const paths = hrefs(page).map((h) => h.split('?')[0]);
		expect(paths).toEqual(expect.arrayContaining(['/en/items/101', '/en/items/108', '/en/guide/tasks/502']));
		expect(paths).not.toContain('/en/guide/quests/502');
		const errand = await openMain(follow(page, 'Reeds for the roof'));
		expect(follow(errand, m.filter.back('Errands and bounties'))).toBe(`${list}&by=name`);
		expect(words(errand)).toContain('Morning list');
		// The address of a quest leads there too, and keeps the way back.
		await expect(openPage('/en/guide/quests/502?from=x', readerOf(world))).rejects.toMatchObject({ location: '/en/guide/tasks/502?from=x' });
	});
});
