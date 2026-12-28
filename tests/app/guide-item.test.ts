import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import type { WebItem } from '../../src/lib/contracts/web.ts';
import { readerOf, world } from '../fixtures/guide.ts';
import { follow, openMain, words } from '../fixtures/guide-pages.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const m = MESSAGES.en;
const lines = (root: Element) => elements(root, 'li').map(textOf);
/** The words between the heading with this ID and the next `h2`. */
function part(root: Element, id: string): string {
	const headings = elements(root, 'h2');
	const at = headings.findIndex((h) => h.attributes.id === id);
	expect(at, id).toBeGreaterThanOrEqual(0);
	const all = words(root);
	const start = all.lastIndexOf(textOf(headings[at]!));
	const next = headings[at + 1];
	return next ? all.slice(start, all.lastIndexOf(textOf(next))) : all.slice(start);
}

describe('I02V one item', () => {
	it('I02V-T: a direct use, a use through a condition and the condition itself look different', async () => {
		const reed = await openMain('/en/items/101');
		const uses = lines(reed);
		expect(uses).toContain(`Round lamp – ${m.item.needs.craft('×4')} · ${m.item.recipe}: Round lamp`);
		expect(uses).toContain(`Long bench – ${m.item.needs.craft('×5')} (${m.meetsCondition}) · ${m.role.any}: Earths · ${m.item.recipe}: Long bench`);
		expect(uses.some((l) => l.startsWith(`${m.preference.like}: Olda`) && l.includes(m.meetsCondition))).toBe(true);
		const lamp = await openMain('/en/items/103');
		expect(lines(lamp)).toContain(`Something earthen – ${m.quantityUnknown} (${m.meetsCondition})`);
		expect(part(await openMain('/en/items/104'), 'part-ways')).toContain(`${m.condition} ×5 · ${m.role.any}: Earths`);
	});
	it('I02V-T: the price to buy it and what selling it gives stand apart, each in its own words', async () => {
		const reed = await openMain('/en/items/101');
		const [buy, sell] = [part(reed, 'part-ways'), part(reed, 'part-sell')];
		expect(buy).toMatch(new RegExp(`${m.method.buy}.*${m.costs} Tin coin ×1`));
		expect(buy).not.toContain('×3');
		expect(sell).toContain('Tin coin ×3');
		expect(sell).not.toContain(m.costs);
	});
	it('I02V-T: what is needed and what one gets for it are two numbers', async () => {
		const clay = lines(await openMain('/en/items/102'));
		expect(clay).toContain(`Long bench – ${m.item.needs.buy('×3')} · ${m.item.forPieces('×2')} · ${m.item.merchant}: Merla (${m.meetsCondition})`);
		const bench = part(await openMain('/en/items/104'), 'part-ways');
		expect(bench).toMatch(new RegExp(`Merla – ${m.item.gets('×2')} ${m.costs} ${m.condition} ×3`));
		// A number that is not given is never one.
		expect(clay.find((l) => l.includes(m.systems.numberHere('105')))).toContain(m.quantityUnknown);
		expect(words(await openMain('/en/items/102'))).not.toMatch(/×1\b/);
	});
	it('I02V-T: a limit is neither called the size of a stack nor the most a player holds', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const t = MESSAGES[locale].item;
			for (const [id, limit] of [['101', t.limit({ state: 'given', value: 50 })], ['102', t.limit({ state: 'not_given' })]] as const) {
				const page = words(await openMain(`/${locale}/items/${id}`));
				expect(page).toContain(`${limit}${MESSAGES[locale].systems.space}${t.limitOpen}`);
				expect(page.replace(t.limitOpen, '')).not.toMatch(/\bstack\b|can (hold|own|carry)|スタック|所持でき/i);
			}
		}
	});
	it('I02V-T: a use that nobody has seen is an open question, not "no use"', async () => {
		const spade = await openMain('/en/items/106');
		expect(words(spade)).toContain(m.nothingAbout([m.description, m.acquisition, m.uses, m.sell].join(m.search.between)));
		expect(elements(spade, 'h2').map((h) => h.attributes.id)).not.toContain('part-uses');
	});
	it('I02V-T: both ends of a relation state one number, from one release', async () => {
		let compared = 0;
		for (const item of world.entities.filter((e): e is WebItem => e.type === 'item'))
			for (const use of item.uses) {
				if (use.use !== 'craft' || use.quantity.state !== 'given' || use.target.state !== 'resolved') continue;
				const target = await openPage(`/en/items/${use.target.ref.id}`, readerOf(world));
				const own = await openPage(`/en/items/${item.id}`, readerOf(world));
				const amount = `×${use.quantity.value}`;
				const named = use.match === 'tags' ? m.condition : world.texts.find((t) => t.ref.id === item.id && t.locale === 'en')!.text;
				expect(part(elements(target.body, 'main')[0]!, 'part-ways')).toContain(`${named} ${amount}`);
				expect(words(own.body)).toContain(m.item.needs.craft(amount));
				for (const { body } of [target, own]) expect(words(body)).toContain('9.9');
				compared++;
			}
		expect(compared).toBeGreaterThan(3);
	});
	it('I02V-T: everything is in words, so a missing picture hides nothing', async () => {
		const lamp = await openMain('/en/items/103');
		expect(elements(lamp, 'img')).toEqual([]);
		expect(textOf(elements(lamp, 'h1')[0]!)).toBe('Round lamp');
	});

	it('has a way to each of its parts', async () => {
		const reed = await openMain('/en/items/101');
		// The parts are closed, so their titles below each other are the ways to them.
		const parts = elements(reed, 'details').filter((d) => d.attributes.class?.startsWith('fold'));
		const titles = parts.map((d) => elements(elements(d, 'summary')[0]!, 'h2')[0]!);
		// How to get it and what it is for come before everything else.
		expect(titles.slice(0, 3).map((h) => h.attributes.id)).toEqual(['part-ways', 'part-uses', 'part-sell']);
		expect(titles.every((h) => textOf(h).trim() !== '')).toBe(true);
		const ids = elements(reed).flatMap((e) => e.attributes.id ?? []);
		for (const h of titles) if (h.attributes.id) expect(ids).toContain(`${h.attributes.id}-all`);
		// What is short at the top leads into the part that has all of it.
		const top = elements(reed, 'div').find((d) => d.attributes.class?.startsWith('top'))!;
		const inPage = elements(top, 'a').flatMap((a) => (a.attributes.href!.startsWith('#') ? [a.attributes.href!.slice(1)] : []));
		expect(inPage).toContain('part-uses-all');
		for (const id of inPage) expect(ids).toContain(id);
	});
	it('leads to the lists of everything that has to do with it in the same way', async () => {
		const { find } = m.item;
		const [reed, clay, lamp, coin] = await Promise.all([101, 102, 103, 108].map((id) => openMain(`/en/items/${id}`)));
		for (const [root, words_, expected] of [
			[reed!, find.material, 'Recipe: Round lamp'],
			[reed!, find.offer, m.gap.unresolved],
			[clay!, find.cost_condition, 'Merla'],
			[clay!, find.disliked, 'Olda'],
			[lamp!, find.liked, 'Olda'],
			[lamp!, find.offer, 'Merla'],
			[coin!, find.cost, 'Merla']
		] as const) {
			const href = follow(root, words_);
			expect(words(await openMain(href.split('#')[0]!)), href).toContain(expected);
		}
		// What only meets a condition is not looked for among the things that are named.
		expect(follow(reed!, find.liked_condition)).toContain('by=liked_condition');
	});
});
