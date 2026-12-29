import { describe, expect, it } from 'vitest';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { beginning } from '../../src/lib/beginning.ts';
import { conceal } from '../../src/lib/contracts/conceal.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { follow, hrefs, openMain } from '../fixtures/guide-pages.ts';
import { reading, twineLike } from '../fixtures/reading.ts';
import { holdersIn } from '../../src/lib/server/read-model/outline.ts';
import { elements, foldOf, tabOf, textOf, type Element } from '../fixtures/html.ts';

const m = MESSAGES.en;
const open = (address: string, projection: WebProjection = reading) => openMain(address, projection);
const flat = (e: Element) => textOf(e).replace(/\s+/g, ' ').trim();
const all = (root: Element, ...names: string[]) => elements(root, ...names).map(flat);
const change = (edit: (copy: WebProjection) => void) => {
	const copy = structuredClone(reading);
	edit(copy);
	return copy;
};
const itemOf = (p: WebProjection, id: string) => p.entities.find((e) => e.type === 'item' && e.id === id) as Extract<WebProjection['entities'][number], { type: 'item' }>;

describe('R01 what is made with an item stands once', () => {
	const line = async (name: string, projection = reading) => elements(await open('/en/items/120', projection), 'li').find((li) => flat(li).startsWith(name))!;

	it('leads from the product to its recipe, and has no second list of the same recipes', async () => {
		const page = await open('/en/items/120');
		for (const [name, id, made] of [['Net', '121', '221'], ['Fish tray', '122', '222'], ['Rope ladder', '123', '223']] as const)
			expect(hrefs(await line(name))).toEqual([`/en/items/${id}`, `/en/guide/crafting/${made}`]);
		expect(hrefs(page).filter((h) => h.startsWith('/en/guide/crafting/')).sort()).toEqual(['221', '222', '223', '225', '226', '227'].map((id) => `/en/guide/crafting/${id}`));
		expect(flat(page)).toContain(m.item.makes(5, 1));
	});
	it('has every recipe that is in no use in a list of its own', async () => {
		const page = await open('/en/items/120');
		const heading = elements(page, 'h3').find((h) => flat(h).startsWith(m.backlinks.recipe))!;
		expect(flat(heading)).toBe(m.backlinks.recipe);
		expect(follow(page, 'Bowstring')).toBe('/en/guide/crafting/227');
		const without = await open('/en/items/120', change((p) => { p.entities = p.entities.filter((e) => e.type !== 'recipe' || e.id !== '227'); }));
		expect(flat(without)).not.toContain(m.backlinks.recipe);
	});
	it('says a condition once if all have the same, and with each recipe if not', async () => {
		const tags = `· ${m.role.all}: Earths / Grasses`;
		const page = await open('/en/items/120');
		expect(flat(page).split(tags)).toHaveLength(2);
		expect(flat(page)).toContain(m.item.sharedCondition);
		const other = change((p) => {
			const net = p.entities.find((e) => e.type === 'recipe' && e.id === '221') as Extract<WebProjection['entities'][number], { type: 'recipe' }>;
			net.options[0]!.costs = [{ ...twineLike, tags: [{ role: 'any', state: 'resolved', label: 5 }] } as typeof twineLike];
		});
		expect(flat(await line('Net', other))).toContain(`${m.role.any}: Windy days`);
		expect(flat(await line('Fish tray', other))).toContain(tags);
		expect(flat(await open('/en/items/120', other))).toContain(m.item.ownCondition);
	});
	it('says of a building how sure it is', async () => {
		const bridge = flat(await line('Rope bridge'));
		expect(bridge).toContain(m.item.building);
		expect(bridge).toContain(m.about.perhaps);
		expect(foldOf(await open('/en/items/120'))).toContain(m.systems.state.candidate);
	});
	it('keeps the recipes of things with one name apart, and invents none', async () => {
		const rug = await line('Woven rug');
		expect(hrefs(rug)).toEqual(expect.arrayContaining(['/en/items/125', '/en/items/126', '/en/guide/crafting/225', '/en/guide/crafting/226']));
		expect(hrefs(await line('Kite'))).toEqual(['/en/items/124']);
	});
	it('counts lines that differ in nothing that is shown', async () => {
		const twice = change((p) => {
			const uses = itemOf(p, '120').uses;
			uses.push({ ...uses[3]!, merchant: { state: 'unresolved' } });
		});
		expect(elements(tabOf(await open('/en/items/120', twice), 'use')!, 'li').filter((li) => flat(li).startsWith('Kite'))).toHaveLength(1);
		expect(foldOf(await open('/en/items/120', twice))).toContain(`Kite ${m.sameEntries(2)}`);
	});
});

describe('R02 merchants', () => {
	it('with a name come first over all pages, and everything leads to the right page', async () => {
		const pages = await Promise.all(['', '?page=2'].map((q) => open(`/en/guide/economy${q}`)));
		const titles = pages.map((p) => elements(p, 'h2').filter((h) => h.attributes.id?.startsWith('shop-')).map((h) => h.attributes.id));
		// 304 has no name in any language, so it stands with the others without one, in the order of the export.
		expect(titles).toEqual([['shop-2', 'shop-4'], ['shop-0', 'shop-1', 'shop-3']]);
		const own = hrefs(await open('/en/guide/people/304')).filter((h) => h.includes('#shop-'));
		expect(own).toEqual(['/en/guide/economy?page=2#shop-1']);
		expect(hrefs(await open('/en/guide/people/301')).filter((h) => h.includes('#shop-'))).toEqual(['/en/guide/economy#shop-4']);
	});
});

describe('R03 a tutorial', () => {
	it('is called by the beginning of its first text and its number, wherever it is named', async () => {
		const link = elements(await open('/en/guide/explore/703'), 'a').find((a) => a.attributes.href === '/en/guide/help/803')!;
		expect(flat(link)).toBe('“Look around slowly before you climb, and…” – Tutorial 803');
		expect(elements(link, 'span')[0]!.attributes.lang).toBe('en');
		const ja = flat(await open('/ja/guide/explore/703'));
		expect(ja).toMatch(/「登る前に[^」]+…」 – チュートリアル 803/);
		expect(flat(elements(await open('/de/guide/help/803'), 'h1')[0]!)).toContain('“Look around');
	});
	it('keeps a gap, takes the first text and has its number alone without any', async () => {
		expect(flat(elements(await open('/en/guide/help/804'), 'h1')[0]!)).toBe(`“Take [${m.systems.gap}] along.” – Tutorial 804`);
		const none = change((p) => { p.texts = p.texts.filter((t) => t.ref.type !== 'tutorial'); p.templates = p.templates.filter((t) => t.ref.type !== 'tutorial'); });
		expect(flat(elements(await open('/en/guide/help/804', none), 'h1')[0]!)).toBe('Tutorial 804');
	});
	it('is cut behind a word', () => {
		expect(beginning('One two three', 'en', 9)).toBe('One two…');
		expect(beginning('One two', 'en', 7)).toBe('One two');
		expect(beginning(' One\n two ', 'en')).toBe('One two');
		expect(beginning('Unbelievable', 'en', 5)).toBe('Unbel…');
		expect(beginning('One, two', 'en', 5)).toBe('One…');
	});
});

describe('R04 and R12 tags in a line', () => {
	it('have a name once, and those without one are counted at the end of the screen', async () => {
		const page = await open('/en/items/132');
		const line = elements(page, 'li').find((d) => flat(d).startsWith(`${m.search.kinds.decor_category}:`))!;
		expect(flat(line)).toBe(`${m.search.kinds.decor_category}: Gift ${m.sameTags(2)} / Lights`);
		expect(foldOf(page)).toContain(m.search.namelessCategories(2));
		// A mark that follows stands apart from it.
		expect(flat(await open('/en/items/120'))).not.toMatch(/\S·/);
	});
	it('have no number, which would help nobody', async () => {
		const page = await open('/en/items/132', change((p) => itemOf(p, '132').classification.splice(2, 1)));
		expect(foldOf(page)).toContain(m.search.namelessCategories(1));
		expect(flat(page)).not.toMatch(/\b7[34]\b/);
	});
});

describe('R05 a hint that names the target', () => {
	it('leads there and takes the place of the line, only if it says all of it', async () => {
		const stages = elements(await open('/en/guide/quests/520'), 'section').filter((s) => flat(s).startsWith(m.stage));
		expect(stages).toHaveLength(3);
		const has = stages.map((s) => ({ link: elements(s, 'p').filter((p) => p.attributes.class === 'hint').flatMap(hrefs), line: flat(s).includes(`${m.target}:`) }));
		expect(has[0]).toEqual({ link: ['/en/items/101'], line: false });
		expect(flat(stages[0]!)).toContain('Gather Marsh reed now. ×1');
		expect(has.slice(1)).toEqual([{ link: [], line: true }, { link: [], line: true }]);
	});
});

describe('R06 emotes', () => {
	it('without a way to get them have no line for it, and the list says what that means', async () => {
		const page = await open('/en/guide/social?list=emotes');
		const row = elements(page, 'li').find((li) => flat(li).startsWith('Slow nod'))!;
		expect(flat(row)).toBe('Slow nod');
		expect(flat(elements(page, 'li').find((li) => flat(li).startsWith('Slow bow'))!)).toContain(`${m.systems.acquisition}:`);
		expect(all(page, 'p')).toContain(m.systems.withoutLine(m.systems.acquisition));
		// With one alone nothing is said above, so the line stays.
		const alone = await open('/en/guide/social?list=emotes', change((p) => { p.entities = p.entities.filter((e) => e.id !== '131'); }));
		expect(flat(elements(alone, 'li').find((li) => flat(li).startsWith('Quick hop'))!)).toContain(`${m.systems.acquisition}:`);
		expect(all(alone, 'p')).not.toContain(m.systems.withoutLine(m.systems.acquisition));
	});
});

describe('R10 experience for gifts', () => {
	it('is one table, and a number that is not there is not stated', async () => {
		const table = elements(await open('/en/guide/people/305'), 'table')[0]!;
		const gap = m.systems.mark.not_observed;
		expect(elements(table, 'tr').map((tr) => all(tr, 'th', 'td'))).toEqual([
			[m.details.giftXpTag, m.details.giftXpBase, m.details.giftXpFavorite],
			['Earths', '4', gap],
			['Grasses', '7', '25'],
			['Lights', gap, '30']
		]);
	});
});

describe('an item that an objective names beside its target', () => {
	const stages = async (projection = reading) => elements(await open('/en/guide/quests/530', projection), 'section').filter((s) => flat(s).startsWith(m.stage));
	it('has a line, says that handing out is only possible, and is named once', async () => {
		const [first, second, third, fourth, last] = (await stages()).map(flat);
		expect(first).toContain(`${m.namedAs.counterpart}: Old gate`);
		expect(first).toContain(`${m.namedAs.handed_out}: Odd box / Net (${m.meetsCondition})`);
		// What it is done with is what it is about.
		for (const words of [m.systems.aimUnknown, m.objectiveNothingMark]) expect(first).not.toContain(words);
		expect(second).toContain(`${m.namedAs.counterpart}: ${m.withoutPage}`);
		expect(second).toContain(`${m.namedAs.handed_out}: Fish tray`);
		expect(third).toContain(`${m.target}: Olda`);
		// Nobody learns that something is not published.
		expect(third).toContain(`${m.namedAs.handed_out}: ${m.withoutPage}`);
		// Named once already, as what is used.
		expect(fourth).toContain(`${m.valueSlot.item}: Slow nod`);
		expect(fourth).not.toContain(m.namedAs.counterpart);
		expect(last).toContain(m.objectiveNothingMark);
	});
	it('leads back to the quest, once for each way, and not where its uses do already', async () => {
		const back = async (id: number) => {
			const page = await open(`/en/items/${id}`);
			return elements(page, 'h3').map(flat).filter((h) => h.startsWith(m.backlinks.quest_counterpart) || h.startsWith(m.backlinks.quest_handed_out));
		};
		expect(await back(131)).toEqual([]);
		expect(await back(133)).toEqual([m.backlinks.quest_counterpart]);
		expect(await back(132)).toEqual([m.backlinks.quest_handed_out]);
		expect(await back(122)).toEqual([m.backlinks.quest_handed_out]);
		const net = await open('/en/items/121');
		expect(follow(net, 'Door and key')).toBe('/en/guide/quests/530');
		expect(flat(elements(net, 'li').find((li) => flat(li).startsWith('Door and key'))!)).toBe(`Door and key (${m.meetsCondition})`);
	});
	it('finds the quest by what it is done with, not by what it may hand out', async () => {
		const found = (id: string) => holdersIn('quest_goal', [id], conceal(reading)).map((h) => h.id);
		expect(found('133')).toEqual(['530']);
		expect(found('132')).toEqual([]);
	});
});

describe('R13 quests of a festival with one name', () => {
	it.each(['en', 'ja'] as const)('%s share a line, stay apart behind it, and lead to their own pages', async (locale) => {
		const t = MESSAGES[locale];
		const page = await open(`/${locale}/guide/activities`);
		const group = elements(page, 'details').find((d) => all(d, 'summary')[0]!.startsWith('One of many'))!;
		expect(all(group, 'summary')[0]).toContain(t.recorded.sameName(3));
		expect(hrefs(group).filter((h) => h.includes('/quests/'))).toEqual([540, 541, 542].map((id) => `/${locale}/guide/quests/${id}`));
		const rows = all(group, 'li');
		for (const [i, id] of ['540', '541', '542'].entries()) expect(rows[i]).toContain(t.systems.numberHere(id));
		expect(rows[0]).toContain(`${t.giver}: ${locale === 'ja' ? 'オルダ' : 'Olda'}`);
		expect(rows[1]).toContain(`${t.giver}: ${t.nameless}`);
		expect(rows[2]).not.toContain(t.giver);
		const text = flat(page);
		expect(text.split(t.recorded.sameNameNote)).toHaveLength(2);
		expect(elements(page, 'li').map(flat).filter((l) => l.startsWith('Alone'))).toHaveLength(1);
	});
	it('are still found one by one', async () => {
		const found = hrefs(await open('/en/guide/quests?q=One+of+many')).filter((h) => /quests\/54\d/.test(h));
		expect(found).toHaveLength(3);
	});
	it('need no words for it if no name is there twice', async () => {
		const page = flat(await open('/en/guide/activities', change((p) => { p.entities = p.entities.filter((e) => e.id !== '540' && e.id !== '541'); })));
		expect(page).toContain('One of many');
		expect(page).not.toContain(m.recorded.sameNameNote);
	});
});
