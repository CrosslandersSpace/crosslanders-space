import { describe, expect, it } from 'vitest';
import type { FoundIndex, FoundWord } from '../../src/lib/contracts/found.ts';
import { LOCALE_NAMES, LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import type { Slot, WebItem, WebProjection } from '../../src/lib/contracts/web.ts';
import { setFirst } from '../../src/lib/same-name.ts';
import { unmarked } from '../../src/lib/languages/mark.ts';
import { messagesFor } from '../../src/lib/messages.ts';
import type { OwnRecord } from '../../src/lib/records/model.ts';
import { fitting, type Wish } from '../../src/lib/records/overview.ts';
import type { Reader } from '../../src/lib/server/read-model/reader.ts';
import type { Tile } from '../../src/lib/server/read-model/tiles.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { GET } from '../../src/routes/[locale]/found/+server.ts';
import { readerOf } from '../fixtures/guide.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { patchy } from '../fixtures/languages.ts';
import { longReader, openPage } from '../fixtures/pages.ts';

const askFor = async (data: Reader, locale: Locale, query: string) => {
	const url = new URL(`http://localhost/${locale}/found${query}`);
	const answer = await (GET as unknown as (event: unknown) => Promise<Response>)({ params: { locale }, url, locals: { data, assets: { index: async () => ({ pictures: {} }) } } });
	return (await answer.json()) as FoundIndex;
};
/** Without spaces, and without the places where a line may end inside a word. */
const plain = (text: string) => text.replace(/[\s\u00ad]/g, '');
/** What a row says, from the answer for the script. */
function rowsOf({ language, categories, between, items }: FoundIndex, locale: Locale) {
	const { messages: m } = messagesFor(locale);
	expect(language).toBe(locale);
	const withMark = (word: FoundWord) => word.text + (word.language ? `[${m.shownIn}${LOCALE_NAMES[word.language]}]` : '');
	return items.map(({ id, name, categories: own, match, same }) =>
		plain(unmarked([`/${locale}/items/${id}`, name ? withMark(name) : m.nameless, match ? match.words + match.text : '', [...own.map((i) => withMark(categories[i]!)), ...(same ? [same] : [])].join(between)].join('')))
	);
}
/** What all pages of the site say, one after the other. */
async function rowsOfPages(data: Reader, locale: Locale, query: string) {
	const rows: string[] = [];
	let total = 0;
	for (let page = 1; ; page++) {
		const { body, status, data: { content } } = await openPage(`/${locale}/items?${new URLSearchParams([...new URLSearchParams(query), ...(page > 1 ? [['page', String(page)]] : [])])}`, data);
		if (status === 404) return { rows, total };
		total = (content as { total: number }).total;
		const results = elements(body).find((e) => e.name === 'ul' && e.attributes.class === 'results' && e.attributes['data-part'] === undefined);
		for (const li of results?.children ?? []) {
			if (!('name' in li)) continue;
			const link = elements(li).find((e) => e.name === 'a')!;
			rows.push(plain(link.attributes.href!.split('?')[0]! + textOf(li)));
		}
	}
}

const lantern = sample.entities.find((e): e is WebItem => e.type === 'item' && e.id === '2')!;
/** Two with the same name, that can be told apart only by how they are obtained. */
const twins: WebProjection = {
	...sample,
	entities: [...sample.entities, { ...lantern, id: '900', acquisition: [] }],
	texts: [...sample.texts, { ref: { type: 'item', id: '900' }, part: null, field: 'name', locale: 'en', text: 'Sample Lantern' }]
};

describe('all results of a search for items', () => {
	const cases: [string, Reader, Locale[], string[]][] = [
		['texts in some languages only', readerOf(patchy), [...LOCALES], ['', '?q=lantern', '?q=flicken', '?q=1', '?q=40', '?category=series:~1', '?method=craft', '?q=a&dye=stated&order=name', '?q=none-has-this']],
		['two of the same name', readerOf(twins), ['en', 'ja', 'de'], ['', '?q=sample+l', '?q=サンプル', '?category=rarity:sample-grade', '?category=rarity:unknown&method=nonsense']],
		['several pages', longReader(), ['en', 'ko'], ['', '?q=long', '?q=LONG+100', '?q=1']]
	];
	it.each(cases)('are those of the pages of the site, in their order and in the same words: %s', async (_, data, locales, queries) => {
		let most = 0;
		for (const locale of locales)
			for (const query of queries) {
				const { rows, total } = await rowsOfPages(data, locale, query);
				const all = rowsOf(await askFor(data, locale, query), locale);
				expect(all, `${locale} ${query}`).toEqual(rows);
				expect(all.length).toBe(total);
				expect(new Set(all).size).toBe(all.length);
				most = Math.max(most, all.length);
			}
		expect(most).toBeGreaterThan(1);
	}, 60_000);

	it('say what a thing costs, how rare it is, and what it is where it has no picture', async () => {
		const pay = (amount: number): Slot => ({ kind: 'target', target: { state: 'resolved', ref: { type: 'item', id: '1' } }, conditional: false, tags: null, quantity: { state: 'given', value: amount } });
		const offer = lantern.acquisition.find((a) => a.method === 'buy' && !a.gives)!;
		const priced = readerOf({ ...sample, entities: sample.entities.map((e) => (e === lantern ? { ...lantern, acquisition: [{ ...offer, costs: [pay(1200), pay(3)] }] } : e)) });
		const { items, coins, grades } = await askFor(priced, 'en', '');
		const { data } = await openPage('/en/items', priced);
		const { tiles } = data.content as { tiles: Record<string, Tile> };
		const nameOf = (id: string) => sample.texts.find((t) => t.ref.type === 'item' && t.ref.id === id && t.field === 'name' && t.locale === 'en')?.text;
		for (const { id, costs = [], grade, kind } of items) {
			const { price, rarity } = tiles[id]!;
			expect(costs.map(([coin, amount]) => [coins[coin]!.name, amount])).toEqual((price?.costs ?? []).map((c) => [nameOf(c.target.ref.id), c.amount]));
			expect(grade === undefined ? 0 : grades[grade]!.step).toBe(rarity.length === 1 ? (rarity[0]!.step ?? 0) : 0);
			expect(kind).toBeDefined();
		}
		expect(items.some((i) => i.costs)).toBe(true);
	});

	it('have nothing of what has a withheld name', async () => {
		for (const query of ['', '?q=40', '?q=sample'])
			expect((await askFor(readerOf(patchy), 'en', query)).items.map((i) => i.id)).not.toContain('40');
	});
});

describe('the results narrowed by what is noted', () => {
	const at = '2030-01-07T10:00:00.000Z';
	const mine = [
		{ type: 'item', id: '3', owned: false, obtained: true, changed: at },
		{ type: 'item', id: '1', owned: true, changed: at },
		{ type: 'recipe', id: '2', learned: false, changed: at },
		{ type: 'item', id: '5', favorite: true, changed: at }
	] as OwnRecord[];
	const items = ['5', '3', '2', '1'].map((id) => ({ id }));
	const ids = (...wishes: Wish[]) => fitting(mine, wishes, items).map((i) => i.id);
	it('I01V-T: have what nothing is noted about never among what the reader has said no to', () => {
		expect(ids({ axis: 'owned', answer: 'no' })).toEqual(['3']);
		expect(ids({ axis: 'owned', answer: 'yes' })).toEqual(['1']);
		expect(ids({ axis: 'owned', answer: 'none' })).toEqual(['5', '2']);
		expect(ids({ axis: 'obtained', answer: 'no' })).toEqual([]);
	});
	it('fit every answer that was asked for, in the order of the search', () => {
		expect(ids({ axis: 'owned', answer: 'no' }, { axis: 'obtained', answer: 'yes' })).toEqual(['3']);
		expect(ids({ axis: 'owned', answer: 'yes' }, { axis: 'obtained', answer: 'yes' })).toEqual([]);
		expect(ids()).toEqual(['5', '3', '2', '1']);
	});
});

it('things of one name are told apart by their set first', () => {
	const [a, b, c] = [1, 2, 3].map((label) => ({ state: 'resolved', label }) as const);
	expect(setFirst([a!, b!, c!], [{ ...c! }])).toEqual([c, a, b]);
	expect(setFirst([a!, b!])).toEqual([a, b]);
});
