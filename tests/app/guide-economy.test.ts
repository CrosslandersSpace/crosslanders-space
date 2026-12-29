import { describe, expect, it } from 'vitest';
import type { WebItem, WebProjection } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { newAddress } from '../../src/lib/server/old-address.ts';
import { readerOf, to, use, way, world } from '../fixtures/guide.ts';
import { cards, follow, hrefs, openMain, PROMISES, words } from '../fixtures/guide-pages.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const m = MESSAGES.en;
/** The names on the tiles of the merchants. */
const tilesIn = (root: Element) => elements(root, 'a').filter((a) => a.attributes.href?.startsWith('/en/guide/economy?shop=')).map((a) => textOf(a).trim());
const merchants = async (query: string) => tilesIn(await openMain(`/en/guide/economy?${query}`));
const paneOf = (root: Element, name: string) => elements(root, 'section').find((s) => s.attributes['data-pane'] === name)!;
const NAMELESS = m.places.merchants.nameless;

const changed = (change: (world: WebProjection) => void) => {
	const all = structuredClone(world);
	change(all);
	return all;
};
const item = (all: WebProjection, id: string) => all.entities.find((e): e is WebItem => e.type === 'item' && e.id === id)!;

describe('G06 merchants and currencies', () => {
	it('finds a merchant by name, by what is offered and by what an offer costs', async () => {
		expect(await merchants('q=merla')).toEqual(['Merla']);
		expect(await merchants('q=lamp&by=offer')).toEqual(['Merla']);
		expect(await merchants('q=reed&by=offer')).toEqual([NAMELESS]);
		expect(await merchants('q=glass&by=cost')).toEqual(['Merla']);
		expect(await merchants('q=clay&by=cost')).toEqual([]);
		expect(await merchants('q=clay&by=cost_condition')).toEqual(['Merla']);
	});
	it('has a currency or a merchant beside the list, and the list stays as it was asked for', async () => {
		const coin = await openMain('/en/guide/economy?list=109');
		// Only those who take it are left, and one step more takes the choice back.
		expect(tilesIn(paneOf(coin, 'list'))).toEqual(['Merla']);
		expect(tilesIn(paneOf(coin, 'facts'))).toEqual(['Merla']);
		expect(elements(paneOf(coin, 'list'), 'a').find((a) => a.attributes['aria-current'] === 'page')?.attributes.href).toBe('/en/guide/economy');
		// The merchant that is opened from there keeps them beside it.
		const open = await openMain('/en/guide/economy?shop=0&list=109');
		expect(tilesIn(paneOf(open, 'list'))).toEqual(['Merla']);
		expect(textOf(elements(open, 'h1')[0]!)).toContain('Merla');
		const narrowed = await openMain('/en/guide/economy?list=108&q=lamp&by=offer');
		expect(tilesIn(paneOf(narrowed, 'list'))).toEqual(['Merla']);
		expect(tilesIn(paneOf(narrowed, 'facts'))).toEqual(['Merla', NAMELESS]);
		const all = await openMain('/en/guide/economy');
		expect(paneOf(all, 'facts')).toBeUndefined();
		expect(follow(all, 'Glass coin')).toBe('/en/guide/economy?list=109');
		for (const address of ['/en/guide/economy?shop=2', '/en/guide/economy?shop=x', '/en/guide/guild?shop=0']) expect((await openPage(address, readerOf(world))).status, address).toBe(404);
	});
	it('leads from an address of the list when it had pages to the merchant in the list of all', () => {
		expect(newAddress('G06', new URLSearchParams('page=2'))).toBe('guide/economy');
		expect(newAddress('G06', new URLSearchParams('list=108&page=2'))).toBe('guide/economy?list=108');
		expect(newAddress('G06', new URLSearchParams('list=sales&page=2'))).toBeNull();
	});

	it('G06-T: every currency and every condition of a price stands for itself', async () => {
		const shop = paneOf(await openMain('/en/guide/economy?shop=0'), 'facts');
		const lines = elements(shop, 'li').map(textOf);
		// What pictures and numbers can say is on the tile of the thing. Only one thing meets the condition, so it stands for it.
		expect(lines.some((l) => l.startsWith('Round lamp') && l.includes('Tin coin 30 + Glass coin 2'))).toBe(true);
		expect(lines.some((l) => l === `Long bench Red clay ×3 ${m.item.gets('2')}`)).toBe(true);
		expect(words(shop)).not.toMatch(/×(32|33|35)\b/);
	});
	it('G06-T: what selling gives and what buying costs are never in one place', async () => {
		const sales = await openMain('/en/guide/economy?list=sales');
		expect(words(sales)).toContain(m.filter.salesNote);
		expect(words(sales)).toContain('Tin coin 3');
		// Two currencies are two ways to sell, and nobody adds them.
		expect(words(sales)).toContain(m.filter.salesOptions);
		expect(words(sales)).not.toMatch(/coin 4\b|×4\b/);
		expect(words(sales)).not.toContain(m.costs);
		const reed = words(await openMain('/en/items/101'));
		expect(reed.slice(reed.lastIndexOf(m.sell))).toContain('Tin coin ×3');
		expect(words(await openMain('/en/guide/economy'))).not.toContain(m.filter.salesNote);
	});
	it('G06-T: nobody says that something can be bought now', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const page = words(paneOf(await openMain(`/${locale}/guide/economy?shop=0`), 'facts'));
			expect(page).toContain(MESSAGES[locale].stockNote);
			expect(page.replaceAll(MESSAGES[locale].stockNote, '')).not.toMatch(PROMISES);
		}
	});
	it('G06-T: a merchant that is not known has no link', async () => {
		const linksOf = async (shop: number) => hrefs(paneOf(await openMain(`/en/guide/economy?shop=${shop}`), 'facts')).filter((h) => h.includes('/people/'));
		expect(await linksOf(0)).toHaveLength(1);
		expect(await linksOf(1)).toEqual([]);
		expect(words(paneOf(await openMain('/en/guide/economy?shop=1'), 'facts'))).toContain(NAMELESS);
	});

	it('G06-T: buying, selling and exchanging are a choice, and never stand side by side', async () => {
		const own = m.filter.goods;
		const all = await openMain('/en/guide/economy?list=goods');
		const lamp = elements(all, 'li').find((li) => textOf(li).startsWith('Round lamp'))!;
		expect(words(lamp)).toBe(`Round lamp ${own.deals.buy} – ${own.of(1)}`);
		expect(hrefs(lamp).at(-1)).toMatch(/#get-buy$/);
		// No price without a choice.
		expect(words(all)).not.toMatch(/×\d/);
		expect(words(all)).not.toMatch(PROMISES);

		const buy = words(await openMain(follow(all, `${own.deals.buy} (`)));
		expect(buy).toContain(`${m.item.merchant}: Merla ${m.costs} Tin coin ×30 Glass coin ×2`);
		expect(buy).not.toMatch(/×(32|33|35)\b/);
		expect(buy).toContain(own.buyOpen);
		expect(buy).not.toContain(m.filter.salesNote);
		const sell = words(await openMain(follow(all, `${own.deals.sell} (`)));
		expect(sell).toContain('Tin coin ×3');
		expect(sell).toContain(m.filter.salesOptions);
		expect(sell).not.toContain(m.costs);
		// Named itself, and only meeting a condition, are two choices.
		const exchange = words(await openMain(follow(all, `${own.deals.exchange} (`)));
		expect(exchange).toContain(`Tin coin Round lamp – ${m.item.needs.buy('×30')} · ${m.item.merchant}: Merla`);
		expect(exchange).not.toContain('Red clay');
		const condition = words(await openMain(follow(all, `${own.deals.exchange_condition} (`)));
		expect(condition).toContain(`Red clay Long bench ×2 – ${m.item.needs.buy('×3')}`);
	});
	it('narrows them by the way of getting, and keeps that when the choice changes', async () => {
		const page = await openMain('/en/guide/economy?list=goods&kind=method:craft&kind=deal:buy');
		expect(words(page)).toContain('Round lamp');
		expect(words(page)).not.toContain('Marsh reed');
		expect(follow(page, m.filter.goods.every)).toBe('/en/guide/economy?list=goods&kind=method%3Acraft#found');
		expect(words(await openMain('/en/guide/economy?list=goods&kind=method:quest_reward'))).toContain('Tin coin');
	});
	it('shows the first offers of a thing, says how many there are, and joins equal ones', async () => {
		const page = await openMain('/en/guide/economy?list=goods&kind=deal:buy', changed((all) => {
			item(all, '106').acquisition = [1, 1, 2, 5].map((n) => way('buy', to('character', 303), { quantity: { state: 'given', value: n } }));
		}));
		const spade = elements(page, 'li').find((li) => textOf(li).startsWith('Small spade'))!;
		expect(words(spade)).toContain(`×1 ${m.sameEntries(2)}`);
		expect(words(spade)).toContain(m.filter.goods.first(3, 4));
		expect(words(spade)).not.toContain('×5');
	});

	it('lists the currencies, and says of each where it comes from', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const own = MESSAGES[locale];
			const page = await openMain(`/${locale}/guide/economy?list=currencies`);
			const lines = elements(page, 'li').filter((li) => textOf(li).includes(own.filter.currency.takenBy(1).slice(0, -1)));
			expect(lines.map((li) => hrefs(li))).toEqual([[`/${locale}/guide/economy?list=108`], [`/${locale}/guide/economy?list=109`]]);
			expect(textOf(lines[0]!)).toContain(own.filter.currency.takenBy(2));
			expect(textOf(lines[0]!)).toContain(`${own.acquisition}: ${own.method.quest_reward}${own.search.between}${own.systems.sections.sales}`);
			expect(textOf(lines[1]!)).toContain(`${own.acquisition}: ${own.systems.sections.sales}`);
			expect(words(page)).not.toMatch(PROMISES);
		}
		const none = await openMain('/en/guide/economy?list=currencies', changed((all) => {
			item(all, '101').sell = [];
		}));
		expect(words(none)).toContain(`Glass coin ${m.filter.currency.takenBy(1)} ${m.acquisition}: ${m.unknown}`);
	});
	it('says above the merchants of a currency where it comes from and what it is for', async () => {
		const page = await openMain('/en/guide/economy?list=108');
		const parts = cards(page, 'h3');
		const reward = [...parts].find(([title]) => title.startsWith(m.method.quest_reward))![1];
		expect(words(reward)).toContain('Reeds for the roof ×20');
		// All of them stand here: there is no other list to go to.
		expect(hrefs(reward).some((h) => h.includes('#get-quest_reward'))).toBe(false);
		const errands = await openMain(follow(page, m.filter.currency.errands));
		expect(words(errands)).toContain('Reeds for the roof');
		// The prices stand with the merchants, and nobody adds them up.
		expect([...parts].some(([title]) => title.startsWith(m.use.buy))).toBe(false);
		expect(words(page).replaceAll(m.stockNote, '').replaceAll(m.filter.currency.some(6), '')).not.toMatch(PROMISES);
	});
	it('shows some different entries of a kind, and says so where none is known', async () => {
		const page = await openMain('/en/guide/economy?list=109', changed((all) => {
			const coin = item(all, '109');
			coin.acquisition = [
				...[1, 1, 2, 3, 4, 5, 6, 7].map((level) => way('level_reward', to('progression', 401), { level })),
				way('reward_table', { state: 'unresolved' })
			];
			coin.uses = [use('gift', to('character', 301), { match: 'tags', preference: 'dislike' })];
		}));
		const parts = [...cards(page, 'h3')];
		const levels = parts.find(([title]) => title.startsWith(m.method.level_reward))![1];
		expect(elements(levels, 'b').map(textOf)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `Level ${n}`));
		expect(words(levels)).toContain(m.filter.currency.all(m.method.level_reward, 8));
		expect(hrefs(levels).some((h) => /^\/en\/items\/109(\?from=[^#]+)?#get-level_reward$/.test(h))).toBe(true);
		// How sure that is stands once at the end, with what it is about.
		expect(words(page)).toMatch(new RegExp(`${m.method.reward_table}[^.]*${m.filter.currency.open(1, 1)}`));
		expect(words(parts.find(([title]) => title.startsWith(m.use.gift))![1])).toMatch(new RegExp(`Olda.*${m.preference.dislike}`));
		expect(words(page)).toContain(m.meetsCondition);
	});

	it('leads from a currency to what gives it, and from an item to both sides', async () => {
		const tin = await openMain('/en/guide/economy?list=108');
		const sold = await openMain(follow(tin, m.filter.soldFor));
		expect(hrefs(sold).some((h) => h.startsWith('/en/items/101?from='))).toBe(true);
		const reed = await openMain('/en/items/101');
		expect(hrefs(reed)).toEqual(expect.arrayContaining(['/en/items/108', '/en/guide/economy?list=sales']));
		expect(hrefs(await openMain('/en/items/108'))).toContain('/en/items/101');
	});
	it('says of a currency that nothing gives it only by leaving the link out', async () => {
		expect(words(await openMain('/en/guide/economy?list=not_given').catch(() => openMain('/en/guide/economy')))).not.toContain(m.filter.soldFor);
	});
});
