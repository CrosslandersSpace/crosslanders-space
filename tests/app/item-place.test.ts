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
	it('has the search in one row, and all that narrows it behind one button', async () => {
		const page = await open('items', sorted);
		const form = elements(page, 'form').find((f) => f.attributes['aria-label'] === m.search.items)!;
		expect(elements(form, 'input', 'select').map((f) => f.attributes.id)).toEqual(['search-text']);
		const buttons = elements(form, 'button').flatMap((b) => b.attributes.popovertarget ?? []);
		expect(buttons.at(-1)).toBe('narrow');
		for (const id of buttons) expect(elements(page).filter((e) => e.attributes.id === id && 'popover' in e.attributes)).toHaveLength(1);
		const fields = elements(elements(page, 'div').find((e) => e.attributes.id === 'narrow')!, 'select').filter((s) => !s.attributes['data-axis'] && !('data-tile-size' in s.attributes));
		expect(fields.slice(0, 3).map((f) => f.attributes.id)).toEqual(['search-order', 'search-method', 'search-use']);
		// They stand elsewhere, and are sent with it all the same.
		for (const field of fields) expect(field.attributes.form).toBe(form.attributes.id);
		// A release that does not say what the items are has their categories instead.
		const silent = changed((copy) => {
			for (const e of copy.entities) if (e.type === 'item') {
				delete e.kind;
				if (e.classification[0]) e.classification = [{ ...e.classification[0], kind: 'clothing_part' }, { ...e.classification[0], kind: 'resource_family' }];
			}
		});
		expect(elements(await open('items', silent), 'select').map((s) => s.attributes.id).slice(0, 4)).toEqual(['search-order', 'search-kind', 'search-method', 'search-use']);
	});
	it('leads to each kind with its number of items, and then has the conditions that split it', async () => {
		const kinds = elements(elements(await open('items'), 'nav').find((n) => n.attributes['aria-label'] === m.search.type && within(n, 'main'))!, 'a');
		expect(kinds.map((a) => [a.attributes.href, textOf(a)])).toEqual([['/en/items', m.item.bag.all], ['/en/items?kind=furniture', `${m.item.kinds.furniture} 1`], ['/en/items?kind=material', `${m.item.kinds.material} 1`]]);
		const body = await open('items?kind=furniture');
		expect(tiles(body)).toHaveLength(1);
		expect(elements(body, 'input').find((i) => i.attributes.name === 'kind')!.attributes.value).toBe('furniture');
		const now = (page: Element) => elements(elements(page, 'nav').find((n) => n.attributes.id === 'kinds')!, 'a').filter((a) => a.attributes['aria-current'] === 'true').map((a) => a.attributes.href);
		expect(now(body)).toEqual(['/en/items?kind=furniture']);
		expect(now(await open('items'))).toEqual(['/en/items']);
		const many = changed((copy) => {
			const item = copy.entities.find((e): e is WebItem => e.type === 'item' && e.classification.length > 0)!;
			const labels = [...new Set(copy.labels.map((l) => l.label))].slice(0, 3);
			copy.entities.push(...Array.from({ length: 10 }, (_, i): WebItem => ({ ...item, id: String(900 + i), classification: [{ kind: 'rarity', label: { state: 'resolved', label: labels[i % 2]! } }, { kind: 'decor_size', label: { state: 'resolved', label: labels[2]! } }] })));
		});
		const own = elements(await open('items?kind=furniture', many), 'select').filter((s) => s.attributes.name === 'category' && elements(s, 'option').some((o) => / \(\d+\)$/.test(textOf(o))));
		// All of them have the one size, so it splits nothing.
		expect(own.map((s) => s.attributes.id)).toEqual(['search-rarity']);
		expect(elements(own[0]!, 'option').slice(1).every((o) => / \(\d+\)$/.test(textOf(o)))).toBe(true);
	});
	it('shows a picture where there is one and else a sign, and the name of every item', async () => {
		const all = tiles(await open('items'));
		expect(all.length).toBeGreaterThan(1);
		for (const tile of all) {
			const own = elements(tile, 'span').find((s) => s.attributes['data-record'])!.attributes['data-record'] === 'item:1';
			expect(elements(tile, 'img')).toHaveLength(own ? 1 : 0);
			// The mark for comparing is a sign too, but none of the thing.
			expect(elements(tile, 'svg').length - elements(tile, 'button').flatMap((b) => elements(b, 'svg')).length).toBe(own ? 0 : 1);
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
			...elements(body, 'select').filter((s) => s.attributes.form === form.attributes.id && s.attributes.name === 'category').flatMap((s) => elements(s, 'option').filter((o) => o.attributes.selected !== undefined).map((o) => o.attributes.value))
		];
		expect(sent.sort()).toEqual([...conditions.categories].sort());
	});
});

describe('what is not stated', () => {
	const label = sample.entities.find((e): e is WebItem => e.type === 'item' && e.classification.length > 0)!.classification[0]!.label;
	/** All are of one kind; the first has a part, of the second nothing is said. */
	const some = changed((copy) => copy.entities.filter((e): e is WebItem => e.type === 'item').forEach((e, i) => Object.assign(e, { kind: 'clothes', classification: i === 0 ? [{ kind: 'clothing_part', label }] : [] })));
	const total = sample.entities.filter((e) => e.type === 'item').length;
	it('is a choice of its own with its number, and finds these items', async () => {
		const last = elements(elements(await open('items?kind=clothes&category=clothing_part%3A~none', some), 'select').find((s) => s.attributes.id === 'search-clothing_part')!, 'option').at(-1)!;
		expect([textOf(last), last.attributes.selected !== undefined]).toEqual([`${m.search.notStated} (${total - 1})`, true]);
		expect(tiles(await open('items?kind=clothes&category=clothing_part%3A~none', some))).toHaveLength(total - 1);
	});
	it('stays in the form without a kind, and is nothing where no item has such a category', async () => {
		const body = await open('items?category=clothing_part%3A~none', some);
		expect(elements(body, 'input').filter((i) => i.attributes.name === 'category').map((i) => i.attributes.value)).toEqual(['clothing_part:~none']);
		expect(tiles(await open('items?category=series%3A~none', some))).toHaveLength(total);
	});
});

describe('the page of an item', () => {
	it('has a small picture beside a thing that it names, if there is one made for it', async () => {
		const mini = async (width: number) => {
			const assets: AssetSource = { ...sampleAssets, index: async () => ({ ...(await sampleAssets.index()), pictures: Object.fromEntries(sample.entities.flatMap((e) => (e.type === 'item' ? [[`item|${e.id}`, [line(e.id, width, 3)]]] : []))) }) };
			const { body } = await openPage('/en/items/1', sampleReader, sampleArticleSource, assets);
			return elements(body, 'img').filter((i) => within(i, 'a') && i.parent?.attributes['data-mention'] !== undefined).length;
		};
		expect(await mini(160)).toBeGreaterThan(0);
		expect(await mini(512)).toBe(0);
	});
	it('begins with the picture and the name, then how to get it, and only later the notes of the reader', async () => {
		const body = await open('items/1');
		const picture = elements(body, 'img').find((i) => i.attributes.src?.includes(FILE(1)))!;
		expect(picture.attributes.width).toBe('1024');
		const all = elements(body);
		const at = (e: Element | undefined) => all.indexOf(e!);
		const order = [elements(body, 'h1')[0], elements(body, 'dt')[0], elements(body, 'section').find((s) => s.attributes['data-tab-body']), elements(body, 'div', 'section', 'form').find((e) => e.attributes['data-records'] !== undefined && at(e) > at(elements(body, 'h1')[0]))].map(at);
		expect(order.every((n) => n > 0)).toBe(true);
		expect(order).toEqual(order.toSorted((a, b) => a - b));
	});
	it('has a sign in the middle if there is neither a picture nor a model', async () => {
		const { body } = await openPage('/en/items/1');
		const middle = elements(body, 'section').find((s) => s.attributes['data-pane'] === 'thing')!;
		expect(elements(middle, 'svg').filter((s) => s.attributes['data-kind'])).toHaveLength(1);
		expect(elements(elements(body, 'main')[0]!, 'img')).toHaveLength(0);
	});
});
