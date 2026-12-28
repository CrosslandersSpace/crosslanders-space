/** What the bag of items on the front page gets from the site. */
import { describe, expect, it } from 'vitest';
import type { ItemCard, ItemLeaf, ShelfWord } from '../../src/lib/contracts/shelves.ts';
import { ITEM_KINDS, type WebItem } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { readConditions } from '../../src/lib/search-address.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import { readItemLeaf } from '../../src/lib/server/item-shelf.ts';
import { limitedAs } from '../../src/lib/server/callers.ts';
import { sampleReader, type Reader } from '../../src/lib/server/read-model/reader.ts';
import { readItems } from '../../src/lib/server/read-model/item-page.ts';
import { GET } from '../../src/routes/[locale]/shelf/[place]/+server.ts';
import { changed } from '../fixtures/pages.ts';

const text = (words: ShelfWord[]) => words.map((w) => w.text).join('');
const ask = async <T>(locale: string, query = '', data: Reader = sampleReader): Promise<T | number> => {
	try {
		const url = new URL(`http://localhost/${locale}/shelf/items${query}`);
		return (await (await GET({ params: { locale, place: 'items' }, url, locals: { data, assets: sampleAssets } } as never)).json()) as T;
	} catch (problem) {
		return (problem as { status: number }).status;
	}
};
const leaf = async (locale: string, query = '') => (await ask<ItemLeaf>(locale, query)) as ItemLeaf;
const card = async (id: string, data?: Reader) => (await ask<ItemCard>('en', `?item=${id}`, data)) as ItemCard;

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	it.each(['?q=a', '?kind=furniture', '?use=craft'])('a leaf has what the page of the items finds, in its order: %s', async (query) => {
		const conditions = readConditions(new URLSearchParams(query));
		const page = await sampleReader.read((source) => readItems(source, conditions, locale, { page: 1, release: null }));
		const got = await leaf(locale, query);
		expect(got.items.map((i) => i.id)).toEqual(page!.results.map((r) => r.ref.id));
		expect(got).toMatchObject({ from: 1, total: page!.total, page: 1 });
		for (const item of got.items) {
			expect(item.page).toBe(`/${locale}/items/${item.id}`);
			expect(item.name.text).not.toBe('');
			expect(ITEM_KINDS).toContain(item.kind);
		}
	});
	it('a card says how to get the thing and what it is for, ways first', async () => {
		const one = (await ask<ItemCard>(locale, '?item=2')) as ItemCard;
		expect(one.rows.length).toBeGreaterThan(0);
		expect(one.rows.every((r) => r.title !== '' && (r.lines.length > 0 || r.mark))).toBe(true);
		expect(Object.values(m.method).concat(m.acquisition, m.openings.openedBy)).toContain(one.rows[0]!.title);
		expect(one.rows.flatMap((r) => r.lines).every((l) => text(l).trim() !== '')).toBe(true);
	});
});

it('what is not known about the way is said, not left out', async () => {
	const none = changed((copy) => {
		for (const e of copy.entities) if (e.type === 'item' && e.id === '2') Object.assign(e as WebItem, { acquisition: [], openedBy: [], moreSources: [], systems: undefined });
	});
	const [first] = (await card('2', none)).rows;
	expect(first!.title).toBe(MESSAGES.en.acquisition);
	expect(first!.lines.map(text).join() + (first!.mark ?? '')).not.toBe('');
});

it('a thing with a model says how it was made, and never how many bytes it has', async () => {
	const { items } = await leaf('en');
	const cards = await Promise.all(items.map((i) => card(i.id)));
	const models = cards.flatMap((c) => c.model ?? []);
	expect(models.length).toBeGreaterThan(0);
	for (const { note } of models) expect([note !== '', /\d ?[KM]B/.test(JSON.stringify(models))]).toEqual([true, false]);
});

describe('without a search or a kind', () => {
	const index = (pictured: string[]) => ({ ...sampleAssets, index: async () => ({ ...(await sampleAssets.index()), pictures: Object.fromEntries(pictured.map((id) => [`item|${id}`, [{ file: '0'.repeat(64), media: 'image/webp', width: 160, height: 160 }]])) }) }) as unknown as typeof sampleAssets;
	it('what has a picture comes first, by the order of the kinds, and nothing is left out', async () => {
		const mixed = changed((copy) => {
			const one = copy.entities.find((e) => e.type === 'item')!;
			for (const [i, kind] of ([undefined, 'song', 'clothes', 'furniture', 'song', 'furniture', undefined, 'clothes'] as const).entries()) copy.entities.push({ ...structuredClone(one), id: String(900001 + i), kind } as WebItem);
		});
		const page = await mixed.read((source) => readItems(source, readConditions(new URLSearchParams()), 'en', { page: 1, release: null }));
		const before = page!.results.map((r) => ({ id: r.ref.id, kind: r.kind ? ITEM_KINDS.indexOf(r.kind) : ITEM_KINDS.length }));
		expect(new Set(before.map((b) => b.kind)).size).toBeGreaterThan(2);
		const pictured = before.filter((_, i) => i % 2 === 1).map((b) => b.id);
		const byKind = (all: typeof before) => ITEM_KINDS.concat('' as never).flatMap((_, kind) => all.filter((b) => b.kind === kind).map((b) => b.id));
		const wanted = [...byKind(before.filter((b) => pictured.includes(b.id))), ...byKind(before.filter((b) => !pictured.includes(b.id)))];
		const got = await mixed.read((source) => readItemLeaf(source, index(pictured), readConditions(new URLSearchParams()), { page: 1, release: null }, 'en'));
		expect(got).toMatchObject({ total: page!.total, pictured: true });
		expect(got!.items.map((i) => i.id)).toEqual(wanted);
		expect(got!.items.slice(0, pictured.length).every((i) => i.picture)).toBe(true);
	});
	it('only then is the order said', async () => {
		expect(await Promise.all(['?q=a', '?kind=furniture', '?order=name'].map(async (q) => (await leaf('en', q)).pictured))).toEqual([undefined, undefined, undefined]);
	});
});

it('there is nothing but leaves and items that exist', async () => {
	expect(await Promise.all([ask('en', '?item=999999'), ask('en', '?item=a'), ask('en', '?page=99'), ask('en', '?page=0'), ask('xx')])).toEqual([404, 404, 404, 404, 404]);
	expect(await leaf('en', '?q=zzzzzz')).toMatchObject({ items: [], total: 0 });
});

it('only a search for words is counted as one', () => {
	const as = (query: string, place = 'items') => limitedAs({ route: '/[locale]/shelf/[place]', params: { locale: 'en', place }, url: new URL(`http://localhost/en/shelf/${place}${query}`) });
	expect([as('?q=a'), as('?q='), as('?kind=dye&page=2'), as('?item=2'), as('?q=a', 'songs')]).toEqual(['searches', null, null, null, null]);
});
