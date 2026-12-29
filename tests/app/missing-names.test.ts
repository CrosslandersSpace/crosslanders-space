import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { world } from '../fixtures/guide.ts';
import { hrefs, openMain, words } from '../fixtures/guide-pages.ts';
import { elements, textOf } from '../fixtures/html.ts';

const m = MESSAGES.en;
const without = (keep: (id: string, field: string) => boolean): WebProjection => ({ ...world, texts: world.texts.filter((t) => keep(t.ref.id, t.field)) });
const called = (_: string) => m.nameless;
/** Others have no name either. */
const namelessIn = (page: Awaited<ReturnType<typeof openMain>>) => words(page).split(m.nameless).length;
/** Every language has a name for these, and none of them can be shown. */
const withheld = (...ids: string[]): WebProjection => ({
	...without((id) => !ids.includes(id)),
	entities: world.entities.map((e) => (ids.includes(e.id) ? { ...e, nameWithheld: true as const } : e))
});
/** Where a link leads, whatever way back it carries. */
const targets = async (address: string, projection: WebProjection) => new Set(hrefs(await openMain(address, projection)).map((h) => h.split(/[?#]/)[0]!));

describe('a thing without a name in any language', () => {
	it.each([
		['103', '/en/items/103'],
		['601', '/en/guide/activities/601'],
		['701', '/en/guide/explore/701'],
		['201', '/en/guide/crafting/201'],
		['301', '/en/guide/people/301']
	])('%s has its page, with everything else that is known', async (id, address) => {
		// A recipe is called by its product.
		const nameless = without((other) => other !== (id === '201' ? '103' : id));
		const page = await openMain(address, nameless);
		expect(textOf(elements(page, 'h1')[0]!)).toBe(called(id));
		const [before, after] = [await targets(address, world), await targets(address, nameless)];
		// The lists that are asked by a name are the only links that can be missing.
		expect([...before].filter((h) => !after.has(h) && /\/\d+$/.test(h))).toEqual([]);
	});
	it('loses no row, no link and no count on the pages that name it', async () => {
		const nothing: WebProjection = { ...world, texts: [] };
		for (const address of [
			'/en/items/101', '/en/items/108', '/en/guide/people/301', '/en/guide/tasks', '/en/guide/economy', '/en/guide/economy?list=sales',
			'/en/guide/crafting', '/en/guide/crafting?list=resources', '/en/guide/crafting?list=harvest', '/en/guide/living', '/en/guide/living?list=buildings',
			'/en/guide/living?list=houses', '/en/guide/guild', '/en/guide/guild?list=offerings', '/en/guide/activities', '/en/guide/activities?list=tournaments',
			'/en/guide/explore', '/en/guide/explore?list=mounts', '/en/guide/social', '/en/guide/help', '/en/guide/news'
		]) {
			const [named, bare] = [await openMain(address), await openMain(address, nothing)];
			const things = (root: typeof named) => hrefs(root).map((h) => h.split(/[?#]/)[0]!).filter((h) => /\/\d+$/.test(h)).sort();
			expect(things(bare), address).toEqual(things(named));
			expect(elements(bare, 'h2').length, address).toBe(elements(named, 'h2').length);
			// Tutorials and announcements are called by their number.
			if (!/help|news/.test(address)) expect(words(bare).toLowerCase(), address).toContain(m.gap.no_text);
		}
	});
	it('can be found by a kind without a name, and says that it has one', async () => {
		const list = await openMain('/en/guide/living?list=buildings');
		const option = elements(list, 'option').find((o) => o.attributes.value === 'decor_category:no_text')!;
		expect(textOf(option)).toBe(`${m.gap.no_text} (1)`);
		const found = await openMain('/en/guide/living?list=buildings&kind=decor_category:no_text');
		expect(hrefs(found).some((h) => h.startsWith('/en/items/112?'))).toBe(true);
		expect(hrefs(found).some((h) => h.startsWith('/en/items/111?'))).toBe(false);
		expect(words(await openMain('/en/guide/crafting?list=resources'))).toContain(m.gap.no_text);
	});
	it('is said to be in another language if it has a name there', async () => {
		const japanese: WebProjection = { ...world, texts: world.texts.filter((t) => t.ref.id !== '103' || t.locale === 'ja') };
		const page = await openMain('/en/items/104', japanese);
		const lamp = elements(page, 'a').find((a) => textOf(a).startsWith('丸い灯り'))!;
		expect(elements(lamp, 'span').concat(lamp).some((e) => e.attributes.lang === 'ja')).toBe(true);
		expect(words(page)).toMatch(/丸い灯り\s\[shown in\s日本語\]/);
	});
	it('leads from an item to the lists by its number, and they find what they find by its name', async () => {
		const nameless = without((id) => id !== '103');
		const asked = (root: Awaited<ReturnType<typeof openMain>>) => hrefs(root).filter((h) => h.includes('?q='));
		const [byName, byNumber] = [asked(await openMain('/en/items/103')), asked(await openMain('/en/items/103', nameless))];
		expect(byNumber).toHaveLength(3);
		expect(byNumber.map((h) => h.replace('q=103', 'q=Round+lamp'))).toEqual(byName);
		const things = (root: Awaited<ReturnType<typeof openMain>>) => hrefs(root).map((h) => h.split(/[?#]/)[0]!).filter((h) => /\/\d+$/.test(h)).sort();
		for (const [i, address] of byNumber.entries())
			expect(things(await openMain(address.split('#')[0]!, nameless)), address).toEqual(things(await openMain(byName[i]!.split('#')[0]!)));
	});
});

describe('a thing with a name that every language withholds', () => {
	const NAMING: Record<string, string[]> = {
		'103': ['/en/items', '/en/items/101', '/en/items/104', '/en/items/108', '/en/guide/people/301', '/en/guide/tasks', '/en/guide/economy', '/en/guide/crafting', '/en/guide/living', '/en/guide/activities'],
		'301': ['/en/items/101', '/en/items/103', '/en/guide/people', '/en/guide/people?kind=role:gifts'],
		'501': ['/en/guide/people/301', '/en/guide/people/302', '/en/guide/quests', '/en/guide/quests?map=501'],
		'601': ['/en/items/103', '/en/guide/activities?list=tournaments'],
		'701': ['/en/guide/explore']
	};
	it.each(Object.entries(NAMING))('%s gets no link from the lists, the drawing and the pages that name it', async (id, addresses) => {
		const leads = async (address: string, projection: WebProjection) => hrefs(await openMain(address, projection)).filter((h) => h.split(/[?#]/)[0]!.endsWith(`/${id}`)).length;
		for (const address of addresses) {
			expect(await leads(address, without((other) => other !== id)), address).toBeGreaterThan(0);
			// The friendship with a person is a thing with a name of its own.
			expect(elements(await openMain(address, withheld(id)), 'a').filter((a) => a.attributes.href!.split(/[?#]/)[0]!.endsWith(`/${id}`) && !textOf(a).startsWith('Friendship')), address).toEqual([]);
			// A condition that nobody meets any more is left out, and then the list has all that it has without it.
			const [full] = address.split('?kind=');
			expect(namelessIn(await openMain(address, withheld(id))), address).toBe(namelessIn(await openMain(full!)));
		}
	});
	it('is not found by its number, and its page leads to no list by it', async () => {
		const found = async (projection: WebProjection) => hrefs(await openMain('/en/items?q=103', projection)).filter((h) => h.startsWith('/en/items/103'));
		expect(await found(without((id) => id !== '103'))).toHaveLength(1);
		expect(await found(withheld('103'))).toEqual([]);
		expect(await targets('/en/guide/people?q=103&by=liked', withheld('103'))).not.toContain('/en/guide/people/301');
		const own = await openMain('/en/items/103', withheld('103'));
		expect(hrefs(own).filter((h) => h.includes('?q='))).toEqual([]);
		expect(namelessIn(own)).toBe(namelessIn(await openMain('/en/items/103')));
	});
	it('keeps its row and the link of its number in the list of resources, as before', async () => {
		const list = await openMain('/en/guide/crafting?list=resources', withheld('101'));
		expect(elements(list, 'a').filter((a) => a.attributes.href!.startsWith('/en/items/101')).map(textOf)).toEqual([m.systems.numberHere('101')]);
	});
});
