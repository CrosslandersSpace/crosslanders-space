/** The item catalog as a place: the search first, few conditions, pictures, and a sign where there is no picture. */
import { describe, expect, it } from 'vitest';
import { USES, type WebItem } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { searchQuery } from '../../src/lib/search-address.ts';
import type { AssetSource } from '../../src/lib/server/assets/source.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { sampleReader } from '../../src/lib/server/read-model/reader.ts';
import { sampleArticleSource } from '../../src/lib/server/editorial/sample.ts';
import { elements, textOf, within, type Element } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const m = MESSAGES.en;
const FILE = (n: number) => String(n).repeat(64);
const line = (id: string, width: number, n: number) => ({ about: { type: 'item' as const, id }, use: 'picture' as const, file: FILE(n), bytes: 9, media: 'image/webp' as const, width, height: width });
/** The first item has a picture in two sizes. */
const withPictures: AssetSource = { ...sampleAssets, index: async () => ({ ...(await sampleAssets.index()), pictures: { 'item|1': [line('1', 1024, 1), line('1', 512, 2)] } }) };
const open = async (path: string, reader = sampleReader) => (await openPage(`/en/${path}`, reader, sampleArticleSource, withPictures)).body;
/** The second item has a category of three groups; two of them say what a thing is. */
const sorted = changed((copy) => {
	const item = copy.entities.find((e): e is WebItem => e.type === 'item' && e.classification.length > 0)!;
	const { label } = item.classification[0]!;
	item.classification = [{ kind: 'rarity', label }, { kind: 'clothing_part', label }, { kind: 'resource_family', label }];
});
const tiles = (body: Element) => elements(body, 'ul').filter((l) => l.attributes['data-look'] === 'tiles').flatMap((l) => elements(l, 'li')).filter((li) => elements(li, 'span').some((s) => s.attributes['data-record']));

describe('the list of the items', () => {
	it('has the search field first, then the kind, the way and the use, and the rest folded', async () => {
		const form = elements(await open('items', sorted), 'form').find((f) => f.attributes['aria-label'] === m.search.items)!;
		const fields = elements(form, 'input', 'select');
		expect(fields[0]!.attributes.id).toBe('search-text');
		expect(fields.filter((f) => !within(f, 'details')).map((f) => f.attributes.id)).toEqual(['search-text', 'search-kind', 'search-method', 'search-use']);
		expect(elements(form, 'details')[0]!.attributes.open).toBeUndefined();
	});
	it('shows a picture where there is one and else a sign, and the name of every item', async () => {
		const all = tiles(await open('items'));
		expect(all.length).toBeGreaterThan(1);
		for (const tile of all) {
			const own = elements(tile, 'span').find((s) => s.attributes['data-record'])!.attributes['data-record'] === 'item:1';
			expect(elements(tile, 'img')).toHaveLength(own ? 1 : 0);
			expect(elements(tile, 'svg')).toHaveLength(own ? 0 : 1);
			expect(textOf(elements(tile, 'a')[0]!)).not.toBe('');
			if (own) expect(elements(tile, 'img')[0]!.attributes).toMatchObject({ width: '512', loading: 'lazy', alt: '' });
		}
	});
	it('keeps every condition of an address in the form', async () => {
		for (const use of USES) {
			const body = await open(`items?use=${use}`);
			const wanted = sample.entities.filter((e): e is WebItem => e.type === 'item' && e.uses.some((u) => u.use === use));
			expect(tiles(body), use).toHaveLength(wanted.length);
			expect(elements(body, 'option').filter((o) => o.attributes.selected !== undefined).map((o) => o.attributes.value), use).toContain(use);
			expect(elements(body, 'a').some((a) => a.attributes.href === '/en/items' && textOf(a).includes(m.use[use])), use).toBe(true);
		}
		const keys = elements(await open('items', sorted), 'select').filter((s) => s.attributes.name === 'category').flatMap((s) => elements(s, 'option').flatMap((o) => o.attributes.value || []));
		expect(keys).toHaveLength(3);
		const one = Map.groupBy(keys, (k) => k.split(':')[0]);
		const conditions = { text: '', categories: [...one.values()].map(([k]) => k!), method: null };
		const body = await open(`items${searchQuery(conditions)}`, sorted);
		const form = elements(body, 'form').find((f) => f.attributes['aria-label'] === m.search.items)!;
		const sent = [
			...elements(form, 'input').filter((i) => i.attributes.name === 'category').map((i) => i.attributes.value),
			...elements(form, 'select').filter((s) => s.attributes.name === 'category').flatMap((s) => elements(s, 'option').filter((o) => o.attributes.selected !== undefined).map((o) => o.attributes.value))
		];
		expect(sent.sort()).toEqual([...conditions.categories].sort());
	});
});

describe('the page of an item', () => {
	it('begins with the picture and the name, then how to get it, and only later the notes of the reader', async () => {
		const body = await open('items/1');
		const picture = elements(body, 'img').find((i) => i.attributes.src?.includes(FILE(1)))!;
		expect(picture.attributes.width).toBe('1024');
		const all = elements(body);
		const at = (e: Element | undefined) => all.indexOf(e!);
		const order = [elements(body, 'h1')[0], elements(body, 'dt')[0], elements(body, 'details').find((d) => !within(d, 'header') && at(d) > at(elements(body, 'main')[0])), elements(body, 'div', 'section', 'form').find((e) => e.attributes['data-records'] !== undefined && at(e) > at(elements(body, 'h1')[0]))].map(at);
		expect(order.slice(0, 2).every((n) => n > 0) && order[0]! < order[1]!).toBe(true);
		for (const later of order.slice(2)) if (later >= 0) expect(later).toBeGreaterThan(order[1]!);
	});
	it('has a sign beside the name if there is neither a picture nor a model', async () => {
		const { body } = await openPage('/en/items/1');
		expect(elements(body, 'svg').filter((s) => s.attributes['data-kind'])).toHaveLength(1);
		expect(elements(elements(body, 'main')[0]!, 'img')).toHaveLength(0);
	});
});
