/** Who holds a reward, what a price buys, and what the texts say about days, as a reader sees it. */
import { describe, expect, it } from 'vitest';
import type { ItemCard } from '../../src/lib/contracts/shelves.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import type { WebEntity } from '../../src/lib/contracts/web.ts';
import { GET } from '../../src/routes/[locale]/shelf/[place]/+server.ts';
import { changed, openPage } from '../fixtures/pages.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { sampleReader } from '../../src/lib/server/read-model/reader.ts';

type Reader = Parameters<typeof openPage>[1];
const flat = (words: string) => words.replace(/\s+/g, ' ').trim();
const textAt = async (path: string, reader?: Reader) => flat(textOf(elements((await openPage(path, reader)).body, 'main')[0]!));
const change = (type: WebEntity['type'], id: string, more: object) =>
	changed((copy) => {
		for (const e of copy.entities) if (e.type === type && e.id === id) Object.assign(e, more);
	});
const without = (type: 'item', id: string, field: string) =>
	changed((copy) => {
		for (const e of copy.entities) if (e.type === type && e.id === id) for (const way of e.acquisition) delete (way as Record<string, unknown>)[field];
	});

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	const card = async (id: string, data = sampleReader) => {
		const url = new URL(`http://localhost/${locale}/shelf/items?item=${id}`);
		const got = (await (await GET({ params: { locale, place: 'items' }, url, locals: { data, assets: sampleAssets } } as never)).json()) as ItemCard;
		return got.rows.map((r) => ({ title: r.title, lines: r.lines.map((l) => l.map((w) => w.text).join('')) }));
	};
	it('the holder of a reward stands at once on the page and on the card, each once', async () => {
		const reward = (await card('2')).find((r) => r.title === m.method.reward_table)!;
		expect(reward.lines).toHaveLength(1);
		const [line] = reward.lines;
		for (const kind of ['quest_step', 'bounty'] as const) expect(line!.split(`${m.item.holder[kind]}: `)).toHaveLength(2);
		const page = await textAt(`/${locale}/items/2`);
		expect(page).toContain(`${m.method.reward_table} ${m.item.holder.quest_step}: `);
		expect(page).toContain(m.item.holderOpen);
	});
	it('without a holder it stays not confirmed, and nothing says more', async () => {
		const reader = without('item', '2', 'holders');
		const reward = (await card('2', reader)).find((r) => r.title === m.method.reward_table)!;
		expect(reward.lines.join()).not.toMatch(new RegExp(Object.values(m.item.holder).join('|')));
		const page = await textAt(`/${locale}/items/2`, reader);
		expect(page).not.toContain(m.item.holderOpen);
		expect(page).toContain(m.method.reward_table);
	});
	it('the price of a recipe never stands as the price of the thing', async () => {
		const buy = (await card('2')).find((r) => r.title === m.method.buy)!;
		expect(buy.lines).toHaveLength(2);
		expect(buy.lines[0]).not.toContain(`${m.item.forRecipe}: `);
		expect(buy.lines[1]).toContain(`${m.item.forRecipe}: `);
		const page = await textAt(`/${locale}/items/2`);
		for (const words of [m.item.forRecipeOpen, m.item.anyShop, m.item.countedInClient(1), m.quantityUnknown]) expect(page).toContain(words);
		expect(await textAt(`/${locale}/items/2`, without('item', '2', 'gives'))).not.toContain(m.item.forRecipeOpen);
	});
	it('the list of what one can buy tells them apart too', async () => {
		const found = await textAt(`/${locale}/guide/economy?list=goods&kind=deal:buy`);
		expect(found).toContain(m.item.forRecipeOpen);
		expect(found).toContain(`${m.item.forRecipe}:`);
	});
	const { periods: p } = m;
	const daily = `${p.about.beacon_offering}: ${p.meaning.comes_again(p.period.daily)}`;
	it('a quest, a bounty and a tournament say how often something comes, and that a text says so', async () => {
		expect(await textAt(`/${locale}/guide/quests/86`)).toContain(`${daily} ${p.note}`);
		expect(await textAt(`/${locale}/guide/quests/87`)).not.toContain(p.note);
		expect(await textAt(`/${locale}/guide/activities/63`)).toContain(`${daily} ${p.note}`);
		expect(await textAt(`/${locale}/guide/activities/16`)).toContain(`${p.about.tournament}: ${p.meaning.starts(p.period.hourly)} ${p.note}`);
	});
	it('a step with words about days says what ends it', async () => {
		const page = await textAt(`/${locale}/guide/quests/84`);
		for (const words of [p.ends.quest, p.ends.unlock, p.ends.listedBy, p.flag, m.questMap.daysNote]) expect(page).toContain(words);
		const plain = await textAt(`/${locale}/guide/quests/84`, change('quest', '84', { calendarGuidance: { state: 'confirmed_source', reasons: [], value: [{ expression: 'tomorrow', target: { state: 'unavailable' }, part: null, field: null }] } }));
		for (const words of [p.ends.quest, p.ends.unlock, p.ends.other, p.flag]) expect(plain).not.toContain(words);
	});
});
