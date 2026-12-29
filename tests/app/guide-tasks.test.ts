import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { cards, follow, hrefs, openMain, PROMISES, words } from '../fixtures/guide-pages.ts';
import { readerOf, world } from '../fixtures/guide.ts';
import { openPage } from '../fixtures/pages.ts';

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
