import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import type { WebItem } from '../../src/lib/contracts/web.ts';
import { readerOf, world } from '../fixtures/guide.ts';
import { follow, openMain, words } from '../fixtures/guide-pages.ts';
import { elements, foldOf, tabOf, textOf, type Element } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const m = MESSAGES.en;
const lines = (root: Element) => elements(root, 'li').map(textOf);
/** The words of the part with this heading. */
function part(root: Element, id: string): string {
	const heading = elements(root, 'h2').find((h) => h.attributes.id === id);
	expect(heading, id).toBeDefined();
	return textOf(heading!.parent!);
}
/** The price, which stays in sight at the foot of the card. */
const foot = (root: Element) => textOf(elements(root, 'div').find((d) => d.attributes.class?.split(' ').includes('price'))!);

describe('I02V one item', () => {
	it('I02V-T: a direct use, a use through a condition and the condition itself look different', async () => {
		const reed = await openMain('/en/items/101');
		const uses = lines(reed);
		expect(uses).toContain(`Round lamp ${m.item.needs.craft('×4')} ${m.item.recipe}: Round lamp`);
		expect(uses).toContain(`Long bench ${m.item.needs.craft('×5')} (${m.meetsCondition}) · ${m.role.any}: Earths ${m.item.recipe}: Long bench`);
		expect(uses.some((l) => l.startsWith(`${m.preference.like}: Olda`) && l.includes(m.meetsCondition))).toBe(true);
		const lamp = await openMain('/en/items/103');
		// Said once above all of them, and not behind each.
		expect(lines(lamp)).toContain('Something earthen');
		expect(part(lamp, 'part-ways')).toMatch(new RegExp(`${m.possibleRewards} .*Something earthen`));
		expect(foldOf(lamp)).toContain(m.meetsCondition);
		expect(foldOf(lamp)).toContain(m.quantityUnknown);
		expect(part(await openMain('/en/items/104'), 'part-ways')).toMatch(new RegExp(`Earths ?×5 ${m.screen.anyOf('Earths')} Red clay Marsh reed`));
	});
	it('I02V-T: what surely gives it stands before what gives something of its group', async () => {
		const got = (quest: string, match: 'item' | 'tags') => ({ method: 'quest_reward', viaKind: 'quest', via: { state: 'resolved', ref: { type: 'quest', id: quest } }, match, level: null, quantity: { state: 'given', value: 1 }, costs: null }) as const;
		const page = (...rows: ReturnType<typeof got>[]) => openMain('/en/items/103', { ...world, entities: world.entities.map((e) => (e.type === 'item' && e.id === '103' ? { ...e, acquisition: rows } : e)) });
		const mixed = await page(got('502', 'tags'), got('503', 'item'), got('501', 'tags'), got('504', 'item'));
		const text = part(mixed, 'part-ways');
		// The one way beside the name is a sure one, and the list does not repeat it.
		expect(words(mixed)).toContain('Something earthen');
		expect(text).not.toContain('Something earthen');
		expect(text.indexOf('Reeds again')).toBeGreaterThan(0);
		expect(text.split(m.possibleRewards)).toHaveLength(2);
		expect(text.indexOf(m.possibleRewards)).toBeGreaterThan(text.indexOf('Reeds again'));
		expect(text.indexOf('Reeds for the roof')).toBeGreaterThan(text.indexOf(m.possibleRewards));
		// How many of a group one gets is not given, so no number of them is claimed.
		expect(text).not.toContain(m.oneOf);
		expect(foldOf(mixed)).toContain(m.meetsCondition);
		expect(part(await page(got('503', 'item'), got('504', 'item'), got('501', 'item')), 'part-ways')).not.toContain(m.possibleRewards);
	});
	it('I02V-T: the price to buy it and what selling it gives stand apart, each in its own words', async () => {
		const reed = await openMain('/en/items/101');
		const [buy, sell] = [foot(reed), part(reed, 'part-sell')];
		expect(buy).toMatch(new RegExp(`^${m.method.buy} ?Tin coin ?1\\b`));
		expect(buy).not.toContain('×3');
		expect(sell).toContain('Tin coin ×3');
		expect(sell).not.toContain(m.costs);
	});
	it('I02V-T: what is needed and what one gets for it are two numbers', async () => {
		const clay = lines(await openMain('/en/items/102'));
		expect(clay).toContain(`Long bench ${m.item.needs.buy('×3')} ${m.item.forPieces('×2')} ${m.item.merchant}: Merla (${m.meetsCondition})`);
		const bench = part(await openMain('/en/items/104'), 'part-ways');
		// Of a single thing that meets the condition nothing is to be chosen: it stands there itself.
		expect(bench).toMatch(new RegExp(`Merla ${m.item.gets('×2')} Red clay ×3`));
		// A number that is not given is never one.
		expect(foldOf(await openMain('/en/items/102'))).toContain(m.quantityUnknown);
		expect(words(await openMain('/en/items/102'))).not.toMatch(/×1\b/);
	});
	it('I02V-T: a limit is neither called the size of a stack nor the most a player holds', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const t = MESSAGES[locale].item;
			for (const [id, limit] of [['101', t.limit({ state: 'given', value: 50 })], ['102', t.limit({ state: 'not_given' })]] as const) {
				const page = words(await openMain(`/${locale}/items/${id}`));
				expect(page).toContain(`${limit}${MESSAGES[locale].systems.space}${t.limitOpen}`);
				expect(page.replaceAll(t.limitOpen, '')).not.toMatch(/\bstack\b|can (hold|own|carry)|スタック|所持でき/i);
			}
		}
	});
	it('I02V-T: a use that nobody has seen is an open question, not "no use"', async () => {
		const spade = await openMain('/en/items/106');
		expect(foldOf(spade)).toContain(m.nothingAbout([m.description, m.acquisition, m.uses, m.sell].join(m.search.between)));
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
				const named = use.match === 'tags' ? 'Earths' : world.texts.find((t) => t.ref.id === item.id && t.locale === 'en')!.text;
				expect(words(elements(target.body, 'main')[0]!).replace(/\s/g, '')).toContain(`${named}${amount}`.replace(/\s/g, ''));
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

	it('has a way to each of its parts, also without a script', async () => {
		const reed = await openMain('/en/items/101');
		const tabs = elements(elements(reed, 'nav').find((n) => n.attributes['aria-label'] === m.screen.tabs.label)!, 'a');
		// How to get it and what it is for come before everything else, and the details are last.
		expect(tabs.map((a) => [a.attributes.href, textOf(a)])).toEqual([['#tab-get', m.screen.tabs.get], ['#tab-use', m.screen.tabs.use], ['#tab-about', m.screen.tabs.about]]);
		const headingsIn = (id: string) => elements(tabOf(reed, id)!, 'h2').map((h) => h.attributes.id);
		expect(headingsIn('get')[0]).toBe('part-ways');
		expect(headingsIn('use')).toEqual(['part-uses', 'part-sell']);
		// All of them are there: only the script closes those that are not chosen.
		for (const { attributes } of elements(reed, 'section').filter((e) => e.attributes['data-tab-body'])) expect(attributes).not.toHaveProperty('hidden');
		const ids = elements(reed).flatMap((e) => e.attributes.id ?? []);
		for (const a of elements(reed, 'a')) if (a.attributes.href!.startsWith('#')) expect(ids).toContain(a.attributes.href!.slice(1));
	});
	it('has no tab with nothing in it', async () => {
		const spade = await openMain('/en/items/106');
		expect(elements(spade, 'section').flatMap((s) => s.attributes['data-tab-body'] ?? [])).not.toContain('use');
		for (const id of [101, 102, 103, 104, 105, 106, 107, 108]) for (const tab of elements(await openMain(`/en/items/${id}`), 'section').filter((s) => s.attributes['data-tab-body'])) expect(textOf(tab), `${id} ${tab.attributes.id}`).toMatch(/\S/);
	});
	it('leads to the lists of everything that has to do with it in the same way', async () => {
		const { find } = m.item;
		const [reed, clay, lamp, coin] = await Promise.all([101, 102, 103, 108].map((id) => openMain(`/en/items/${id}`)));
		for (const [root, words_, expected] of [
			[reed!, find.material, 'Round lamp'],
			[reed!, find.offer, m.places.merchants.nameless],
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
