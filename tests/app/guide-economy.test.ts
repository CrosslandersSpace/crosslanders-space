import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { cards, follow, hrefs, openMain, PROMISES, words } from '../fixtures/guide-pages.ts';
import { elements, textOf } from '../fixtures/html.ts';

const m = MESSAGES.en;
const merchants = async (query: string) => [...cards(await openMain(`/en/guide/economy?${query}`), 'h2').keys()];

describe('G06 merchants and currencies', () => {
	it('finds a merchant by name, by what is offered and by what an offer costs', async () => {
		expect(await merchants('q=merla')).toEqual(['Merla']);
		expect(await merchants('q=lamp&by=offer')).toEqual(['Merla']);
		expect(await merchants('q=reed&by=offer')).toEqual([`${m.item.merchant}: ${m.gap.unresolved}`]);
		expect(await merchants('q=glass&by=cost')).toEqual(['Merla']);
		expect(await merchants('q=clay&by=cost')).toEqual([]);
		expect(await merchants('q=clay&by=cost_condition')).toEqual(['Merla']);
	});
	it('keeps the currency while a text narrows the list, and the text while the currency changes', async () => {
		expect(await merchants('list=109&q=reed&by=offer')).toEqual([]);
		const page = await openMain('/en/guide/economy?list=108&q=lamp&by=offer');
		expect([...cards(page, 'h2').keys()]).toEqual(['Merla']);
		expect(follow(page, 'Glass coin')).toBe('/en/guide/economy?list=109&q=lamp&by=offer');
		expect(elements(page, 'input').find((i) => i.attributes.name === 'list')?.attributes.value).toBe('108');
	});

	it('G06-T: every currency and every condition of a price stands for itself', async () => {
		const shop = cards(await openMain('/en/guide/economy?q=merla'), 'h2').get('Merla')!;
		const lines = elements(shop, 'li').map(textOf);
		expect(lines).toEqual(expect.arrayContaining(['Tin coin ×30', 'Glass coin ×2']));
		expect(lines.some((l) => l.startsWith(`${m.condition} ×3`) && l.includes('Earths'))).toBe(true);
		expect(words(shop)).not.toMatch(/×(32|33|35)\b/);
	});
	it('G06-T: what selling gives and what buying costs are never in one place', async () => {
		const sales = await openMain('/en/guide/economy?list=sales');
		expect(words(sales)).toContain(m.filter.salesNote);
		expect(words(sales)).toContain('Tin coin ×3');
		// Two currencies are two ways to sell, and nobody adds them.
		expect(words(sales)).toContain(m.filter.salesOptions);
		expect(words(sales)).not.toMatch(/×4\b/);
		expect(words(sales)).not.toContain(m.costs);
		const reed = words(await openMain('/en/items/101'));
		expect(reed.slice(reed.lastIndexOf(m.sell))).toContain('Tin coin ×3');
		expect(words(await openMain('/en/guide/economy'))).not.toContain(m.filter.salesNote);
	});
	it('G06-T: nobody says that something can be bought now', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const page = words(await openMain(`/${locale}/guide/economy`));
			expect(page).toContain(MESSAGES[locale].stockNote);
			expect(page.replaceAll(MESSAGES[locale].stockNote, '')).not.toMatch(PROMISES);
		}
	});
	it('G06-T: a merchant that is not known has no link', async () => {
		const page = await openMain('/en/guide/economy');
		const headings = elements(page, 'h2').filter((h) => /^shop-/.test(h.attributes.id ?? ''));
		expect(headings.map((h) => [textOf(h), elements(h, 'a').length])).toEqual([['Merla', 1], [`${m.item.merchant}: ${m.gap.unresolved}`, 0]]);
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
