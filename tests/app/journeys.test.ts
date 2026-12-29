import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { sampleReader, type Reader } from '../../src/lib/server/read-model/reader.ts';
import { readerOf, world } from '../fixtures/guide.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

/*
 * The ways over several pages that the screen specification names (F01 to F09), walked by the links alone.
 * F04 needs a browser: tests/browser/records.test.ts. F05 and F06 need the views of later stages.
 */

/** From page to page: each step is the address (without a query) that a link of the last page has to lead to. */
async function walk(start: string, reader: Reader, steps: (string | RegExp)[]): Promise<{ address: string; main: Element }[]> {
	const seen: { address: string; main: Element }[] = [];
	let address = start;
	for (let i = 0; ; i++) {
		const { body, status } = await openPage(address.split('#')[0]!, reader);
		expect(status, address).toBe(200);
		const main = elements(body, 'main')[0]!;
		seen.push({ address, main });
		if (i === steps.length) return seen;
		const step = steps[i]!;
		const links = elements(main, 'a').map((a) => a.attributes.href ?? '');
		const next = links.find((h) => (typeof step === 'string' ? h.split(/[?#]/)[0] === step : step.test(h)));
		expect(next, `${address} has no link to ${String(step)}: ${links.join(' ')}`).toBeDefined();
		address = next!;
	}
}
const own = readerOf(world);
const backOf = (main: Element, title: string, m = MESSAGES.en) =>
	elements(main, 'a').find((a) => textOf(a) === m.filter.back(title))?.attributes.href;

describe('the ways over several pages', () => {
	it('F01: from the start page over the guide to a quest, to what it needs and how that is made, and back to the list as it was', async () => {
		const [, places, place, quest] = await walk('/en', sampleReader, [/^\/en\/guide\/start\?show=places/, /\?place=/, /\/guide\/quests\/\d+/]);
		expect(places!.address).toBe('/en/guide/start?show=places');
		// The list, limited; then a quest of it that names a thing.
		const list = '/en/guide/quests?linked=quest';
		const pages = await walk(list, sampleReader, ['/en/guide/quests/5', '/en/items/1', '/en/guide/crafting/7']);
		expect(backOf(pages[1]!.main, 'Quests')).toContain(list);
		// No quest and no guide asks how far the reader is.
		for (const { main } of [place!, quest!, pages[1]!])
			expect(elements(main, 'input', 'textarea').filter((e) => !['hidden', 'search'].includes(e.attributes.type!))).toEqual([]);
	});
	it('F02: from the search to an item, to who likes it, to what a level gives and to the quest, and back again', async () => {
		const pages = await walk('/en/items?q=lamp', own, ['/en/items/103', '/en/guide/people/301', '/en/items/104']);
		expect(elements(pages[1]!.main, 'a').find((a) => textOf(a) === MESSAGES.en.screen.toList)?.attributes.href).toBe('/en/items?q=lamp');
		const [person] = await walk('/en/guide/people/301', own, ['/en/guide/quests/501']);
		// What is not known about the points is still there at the end of the way.
		expect(textOf(person!.main)).toContain(`Points: ${MESSAGES.en.gap.unknown}`);
		await walk('/en/items/103', own, ['/en/guide/people/301', '/en/items/103']);
	});
	it('F03: from the merchants over a currency to what it buys and how that is made', async () => {
		const pages = await walk('/en/guide/economy', own, ['/en/items/108', '/en/items/103', '/en/guide/crafting/201', '/en/items/101']);
		expect(textOf(pages[2]!.main)).toContain('Tin coin 30');
	});
	it('F07: from the news to the activities and a reward, without a word that something is running', async () => {
		const pages = await walk('/en/guide/news', own, ['/en/guide/activities', /\/guide\/activities(\?list=tournaments|\/60\d)/]);
		expect(textOf(pages[1]!.main)).not.toMatch(/now running|currently held/i);
		await walk('/en/guide/activities?list=tournaments', own, ['/en/guide/activities/601', '/en/items/103']);
	});
	it('F01 to F03 in Japanese are the same ways', async () => {
		await walk('/ja/items?q=灯り', own, ['/ja/items/103', '/ja/guide/people/301', '/ja/items/104']);
		await walk('/ja/guide/economy', own, ['/ja/items/108', '/ja/items/103', '/ja/guide/crafting/201']);
	});
});
