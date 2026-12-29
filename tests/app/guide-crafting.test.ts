import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { given, NONE, pay, readerOf, recipe, to, world } from '../fixtures/guide.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const m = MESSAGES.en;
const reader = readerOf(world);
const open = async (address: string) => (await openPage(address, reader)).body;
const main = (body: Element) => elements(body, 'main')[0]!;
/** The titles of the recipes of a list. */
const listed = (body: Element) => elements(main(body), 'section').filter((s) => !('data-pane' in s.attributes)).map((s) => textOf(elements(s, 'h2')[0]!));
const hrefs = (body: Element) => elements(main(body), 'a').map((a) => a.attributes.href!);
const follow = (body: Element, words: string) => {
	const link = elements(main(body), 'a').find((a) => textOf(a).includes(words));
	expect(link, words).toBeDefined();
	return link!.attributes.href!;
};

describe('G07 crafting', () => {
	it('finds a recipe by its product, in any language', async () => {
		expect(listed(await open('/en/guide/crafting?q=lamp'))).toEqual(['Recipe: Round lamp']);
		expect(listed(await open('/en/guide/crafting?q=灯り'))).toEqual(['Recipe: Round lamp']);
	});
	it('narrows by the kind of the product, in words that every language shares', async () => {
		for (const locale of ['en', 'ja', 'de']) expect(listed(await open(`/${locale}/guide/crafting?kind=decor_category:lights`))).toHaveLength(1);
		const none = await open('/en/guide/crafting?kind=decor_category:lights&q=bench');
		expect(textOf(main(none))).toContain(m.filter.nothing);
		expect(textOf(main(none))).toContain(m.search.clear);
	});
	it('says that a condition is unknown, and applies the others', async () => {
		const body = await open('/en/guide/crafting?kind=decor_category:gone&q=lamp&by=nonsense');
		expect(textOf(main(body))).toContain(m.search.ignored);
		expect(listed(body)).toEqual(['Recipe: Round lamp']);
	});

	it('G07-T: a material that only meets a condition is not among the recipes that name it', async () => {
		const direct = await open('/en/guide/crafting?q=reed&by=material');
		expect(listed(direct)).toEqual(['Recipe: Round lamp']);
		const possible = follow(direct, m.filter.ways.material_condition);
		const other = await open(possible);
		expect(listed(other)).toEqual(['Recipe: Long bench']);
		expect(textOf(main(other))).toContain(m.filter.conditionNote);
	});
	it('G07-T: how many are made and how many are needed are said apart, and an unknown number stays unknown', async () => {
		const both = readerOf({ ...world, entities: [...world.entities, recipe(204, 108, [pay(101, given(7))], { outputQuantity: given(3) }), recipe(205, 109, [pay(101)])] });
		const page = async (id: number) => main((await openPage(`/en/guide/crafting/${id}`, both)).body);
		const known = await page(204);
		expect(textOf(elements(known, 'p').find((p) => textOf(p).startsWith(m.output))!)).toBe(`${m.output}: Tin coin ×3`);
		expect(elements(known, 'li').map(textOf)).toContain('Marsh reed ×7');
		const unknown = textOf(await page(205));
		expect(unknown).toContain(`Glass coin ${m.quantityUnknown}`);
		expect(unknown).toContain(`Marsh reed ${m.quantityUnknown}`);
		expect(unknown).not.toMatch(/×1\b/);
	});
	it('G07-T: nothing promises when something can be gathered again', async () => {
		for (const list of ['resources', 'harvest'])
			for (const locale of ['en', 'ja'] as const) {
				const words = textOf(main(await open(`/${locale}/guide/crafting?list=${list}`)));
				const note = MESSAGES[locale].systems.notes[list === 'harvest' ? 'harvestSource' : 'resource'];
				expect(words).toContain(note);
				expect(words.replace(note, '')).not.toMatch(/\d+ ?(min|hour|second|day)|timer|\d+ ?(分|時間|秒|日)/i);
			}
	});
	it('G07-T: recipes that need each other show their own materials and nothing further down', async () => {
		const lamp = main(await open('/en/guide/crafting/201'));
		expect(elements(lamp, 'li').map(textOf)).toEqual(['Marsh reed ×4', 'Long bench ×1']);
		const bench = main(await open('/en/guide/crafting/202'));
		expect(textOf(bench)).toContain('Round lamp ×2');
		expect(textOf(bench)).not.toContain('×4');
		const both = await open('/en/guide/crafting?by=material&q=o');
		expect(listed(both).length).toBeLessThanOrEqual(3);
	});
	it('says of several sets of materials that nobody confirmed whether one is enough', async () => {
		const several = readerOf({
			...world,
			entities: [...world.entities, recipe(206, 108, [], { options: [0, 1].map((option) => ({ option, station: option ? to('item', 107) : NONE, costs: [pay(101 + option)] })) })]
		});
		const { body } = await openPage('/en/guide/crafting/206', several);
		expect(textOf(main(body))).toContain(m.recipeWays(2));
		// A station that is known can be chosen, and leads to its page.
		const list = (await openPage('/en/guide/crafting?kind=station:107', several)).body;
		expect(listed(list)).toEqual(['Recipe: Tin coin']);
		expect(textOf(main(list))).toContain(`${m.station}: Clay mound`);
	});

	it('narrows resources by what they are and gathering places by their tool', async () => {
		const row = (body: Element) => elements(main(body), 'li').filter((l) => elements(l, 'div').length > 0).map((l) => textOf(elements(l, 'a')[0]!));
		expect(row(await open('/en/guide/crafting?list=resources'))).toEqual(['Marsh reed', 'Red clay']);
		expect(row(await open('/en/guide/crafting?list=resources&kind=family:earths'))).toEqual(['Red clay']);
		expect(row(await open('/en/guide/crafting?list=resources&q=reed&kind=season:windy-days'))).toEqual(['Marsh reed']);
		expect(row(await open('/en/guide/crafting?list=harvest&kind=tool:106'))).toEqual(['Clay mound']);
	});
	it('leads to the things and back to the list as it was', async () => {
		const list = '/en/guide/crafting?q=lamp&kind=decor_category%3Alights';
		const recipePage = await open(follow(await open(list), 'Round lamp'));
		expect(textOf(elements(main(recipePage), 'h1')[0]!)).toBe('Recipe: Round lamp');
		const back = follow(recipePage, m.filter.back('Crafting and gathering'));
		expect(listed(await open(back))).toEqual(['Recipe: Round lamp']);
		expect(new URL(back, 'http://x').searchParams.get('kind')).toBe('decor_category:lights');
		// From the material back to its recipes, and to the list of resources.
		const reed = await open(follow(recipePage, 'Marsh reed'));
		expect(hrefs(reed)).toEqual(expect.arrayContaining(['/en/guide/crafting/201', '/en/guide/crafting/202', '/en/guide/crafting?list=resources']));
	});
	it('takes no other address for the way back', async () => {
		for (const from of ['https://elsewhere.example/?q=a', '//elsewhere.example?q=a', 'guide/crafting/201?q=a', 'nothing?q=a', 'x'.repeat(2000)]) {
			const body = await open(`/en/guide/crafting/201?from=${encodeURIComponent(from)}`);
			expect(follow(body, 'Crafting and gathering')).toBe('/en/guide/crafting');
			expect(hrefs(body).join(' ')).not.toContain('elsewhere');
		}
	});
});
