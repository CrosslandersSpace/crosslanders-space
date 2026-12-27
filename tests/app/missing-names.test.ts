import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { world } from '../fixtures/guide.ts';
import { hrefs, openMain, words } from '../fixtures/guide-pages.ts';
import { elements, textOf } from '../fixtures/html.ts';

const m = MESSAGES.en;
const without = (keep: (id: string, field: string) => boolean): WebProjection => ({ ...world, texts: world.texts.filter((t) => keep(t.ref.id, t.field)) });
const called = (id: string) => `${m.gap.no_text} ${m.systems.numberHere(id)}`;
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
			if (!/help|news/.test(address)) expect(words(bare), address).toContain(m.gap.no_text);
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
		const lamp = elements(page, 'a').find((a) => textOf(a) === '丸い灯り')!;
		expect(elements(lamp, 'span').concat(lamp).some((e) => e.attributes.lang === 'ja')).toBe(true);
		expect(words(page)).toContain('丸い灯り [ja]');
	});
});
