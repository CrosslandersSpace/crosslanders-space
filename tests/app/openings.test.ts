/** From what is unlocked to what unlocks it, and back. */
import { describe, expect, it } from 'vitest';
import type { WebCharacter, WebItem, WebProgression, WebQuest } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const main = async (path: string, reader?: Parameters<typeof openPage>[1]) => {
	const { body, status, title } = await openPage(path, reader);
	const words = (e: Parameters<typeof textOf>[0]) => textOf(e).replace(/\s+/g, ' ').trim();
	return {
		status,
		title,
		text: textOf(body).replace(/\s+/g, ' '),
		hrefs: elements(body, 'a').map((a) => a.attributes.href),
		lines: elements(body, 'li').map(words),
		cards: elements(body, 'section').map(words),
		headings: elements(body, 'h2', 'h3').map(words)
	};
};

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	const o = m.openings;
	const list = `/${locale}/guide/quests?opens=all`;
	it('the list leads from a feature to its level, with what comes with it and what needs it', async () => {
		const { cards, headings, hrefs, title } = await main(list);
		expect(title).toContain(o.title);
		expect(headings).toEqual(expect.arrayContaining([`${o.features} (3)`, `${o.items} (2)`, `${o.gated} (1)`, `${o.open} (1)`]));
		const stall = cards.find((c) => c.includes(locale === 'en' ? 'Sample stall' : 'サンプルの露店'))!;
		expect(stall).toContain(`${m.level} 2`);
		expect(stall).toContain(o.part.shop_items(4));
		expect(stall).toContain(o.part.recipes(1));
		expect(stall).toContain(`${o.needed}:`);
		expect(hrefs).toContain(`/${locale}/guide/quests`);
	});
	it('a feature without a name stands at the end, and a quest is only a candidate', async () => {
		const { cards } = await main(list);
		expect(cards.at(-1)).toContain(o.unnamed(913));
		expect(cards.at(-1)).toContain(`${o.step} 2`);
		expect(cards.at(-1)).toContain(`(${m.systems.mark.candidate})`);
		expect(cards.at(-1)).toContain(o.nothing);
		expect(cards.find((c) => c.includes(o.use.send_direct_messages))).toContain(o.useNote);
	});
	it('the level, the quest, the thing and the person say it too', async () => {
		const level = await main(`/${locale}/items/2`);
		expect(level.headings).toContain(o.openedBy);
		expect(level.text).toContain(o.needs);
		expect(level.hrefs).toContain(list);
		const quest = await main(`/${locale}/guide/quests/82`);
		expect(quest.headings).toContain(o.quest);
		expect(quest.text).toContain(m.systems.reason.quest_lists_the_unlock_not_said_to_give_it);
		const person = await main(`/${locale}/guide/people/3`);
		expect(person.headings).toContain(o.openedBy);
		expect(person.text).toContain(m.systems.reason.opener_not_in_client_config);
	});
	it('the ways in are on the list of quests and in the guide', async () => {
		for (const path of ['quests', 'start?show=lists']) expect((await main(`/${locale}/guide/${path}`)).hrefs, path).toContain(list);
	});
	it('another choice or a page with it is not there', async () => {
		for (const query of ['?opens=some', '?opens=all&page=2']) expect((await main(`/${locale}/guide/quests${query}`)).status, query).toBe(404);
	});
	it('without any of it the list says that nothing is known', async () => {
		const none = changed((copy) => {
			for (const e of copy.entities as unknown as (WebItem | WebCharacter | WebQuest | WebProgression)[]) {
				if (e.type === 'item' || e.type === 'character') e.openedBy = null;
				if (e.type === 'quest') e.opens = null;
				if (e.type === 'progression') for (const l of e.levels) l.unlocks = [];
			}
		});
		const { cards, text } = await main(list, none);
		// Only the screen around it.
		expect(cards).toHaveLength(1);
		expect(text).toContain(m.unknown);
	});
});
