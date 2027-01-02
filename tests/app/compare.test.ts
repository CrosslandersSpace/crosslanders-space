/** Two or three things beside each other: the address, the lines, and what stays quiet. */
import { describe, expect, it } from 'vitest';
import { comparedQuery, readCompared } from '../../src/lib/compare-address.ts';
import type { Acquisition, WebItem } from '../../src/lib/contracts/web.ts';
import type { ItemSystems } from '../../src/lib/contracts/systems.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import type { Reader } from '../../src/lib/server/read-model/reader.ts';
import { elements, readHtml, textOf, type Element } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const m = MESSAGES.en;
const given = (value: number) => ({ state: 'given', value }) as const;
const buy = (n: number): Acquisition => ({ method: 'buy', viaKind: 'merchant', via: { state: 'not_given' }, match: 'not_given', level: null, quantity: given(1), costs: [{ kind: 'target', target: { state: 'resolved', ref: { type: 'item', id: '1' } }, conditional: false, tags: null, quantity: given(n) }] }) as Acquisition;
const cells = (depth: number, width: number): ItemSystems => ({ footprint: { state: 'confirmed_source', reasons: [], value: { sizes: [{ depth, width, height: 1 }] } } }) as unknown as ItemSystems;
type Made = { id: string; price: number | null; size: [number, number] | null };
const made = (...things: Made[]): Reader =>
	changed((copy) => {
		const like = copy.entities.find((e): e is WebItem => e.type === 'item' && e.id === '2')!;
		for (const { id, price, size } of things) {
			const item: WebItem = { ...like, id, acquisition: price === null ? [] : [buy(price)] };
			delete (item as Partial<WebItem>).systems;
			if (size) item.systems = cells(...size);
			copy.entities.push(item);
		}
	});
const flat = (e: Element) => textOf(e).replace(/\s+/g, ' ').trim();
const open = async (query: string, reader?: Reader) => readHtml((await openPage(`/en/items${query}`, reader)).html);
const pane = (root: Element, name: string) => elements(root, 'section').find((s) => s.attributes['data-pane'] === name);
const rowsOf = (root: Element) => Object.fromEntries(elements(root, 'tbody').map((b) => [b.attributes['data-row'], b]));
const isQuiet = (b: Element) => /\bsame\b/.test(b.attributes['class'] ?? '');

describe('things beside each other', () => {
	it('are two or three numbers in the address, each once', () => {
		const read = (query: string) => readCompared(new URLSearchParams(query));
		expect(read('compare=12,34')).toEqual(['12', '34']);
		expect(read('compare=12,12,34,56,78')).toEqual(['12', '34', '56']);
		for (const none of ['', 'compare=', 'compare=12', 'compare=12,12', 'compare=x,0,-1,12']) expect(read(none), none).toEqual([]);
		expect(comparedQuery('?kind=quest&page=2', ['12', '34'])).toBe('?kind=quest&page=2&compare=12,34');
		expect(comparedQuery('?q=a&compare=12,34', ['12'])).toBe('?q=a');
		expect(comparedQuery('', ['12', '34'])).toBe('?compare=12,34');
		expect(comparedQuery('?compare=1,2', [])).toBe('');
	});

	it('stand in one card, and what is the same for all is quiet', async () => {
		const root = await open('?compare=900,901', made({ id: '900', price: 5, size: [1, 2] }, { id: '901', price: 5, size: [2, 3] }));
		const card = pane(root, 'facts')!;
		expect(card.attributes['data-key']).toBe('compare:900,901');
		expect(pane(root, 'thing')).toBeUndefined();
		expect(elements(root, 'h1').map(flat)).toEqual([m.compare.title]);
		const rows = rowsOf(card);
		expect(isQuiet(rows['price']!)).toBe(true);
		expect(flat(rows['price']!)).toContain(m.compare.same);
		expect(isQuiet(rows['cells']!)).toBe(false);
		// The sizes on one ground, to one scale.
		const ground = elements(card, 'svg').find((s) => s.attributes['aria-label']?.startsWith(m.compare.ground))!;
		const [a, b] = elements(ground, 'rect').map((r) => [Number(r.attributes['width']), Number(r.attributes['height'])]);
		expect([b![0]! / a![0]!, b![1]! / a![1]!]).toEqual([1.5, 2]);
	});

	it('say "not known" of one, and leave out what is known of none', async () => {
		const card = pane(await open('?compare=900,901', made({ id: '900', price: 5, size: null }, { id: '901', price: null, size: null })), 'facts')!;
		const rows = rowsOf(card);
		expect(isQuiet(rows['price']!)).toBe(false);
		expect(flat(rows['price']!)).toContain(m.compare.nothing);
		expect(rows['cells']).toBeUndefined();
		expect(elements(card, 'rect')).toEqual([]);
	});

	it('say what is not proven, and keep what a thing is made of', async () => {
		const reader = changed((copy) => {
			const like = copy.entities.find((e): e is WebItem => e.type === 'item' && e.id === '2')!;
			const footprint = { state: 'candidate', reasons: [], value: { sizes: [{ depth: 1, width: 2, height: 1 }] } };
			delete like.seenInGame;
			copy.entities.push({ ...like, id: '900', acquisition: [{ ...buy(5), method: 'craft', viaKind: 'recipe' } as Acquisition], systems: { footprint } as unknown as ItemSystems }, { ...like, id: '901', acquisition: [buy(5)], systems: cells(1, 2) });
		});
		const rows = rowsOf(pane(await open('?compare=900,901', reader), 'facts')!);
		expect(flat(rows['cells']!)).toContain(m.about.perhaps);
		// One of them is not proven, so they are not the same.
		expect(isQuiet(rows['cells']!)).toBe(false);
		const [made, bought] = elements(rows['way']!, 'td');
		const things = (e: Element) => elements(e, 'a').filter((a) => a.attributes['data-mention'] !== undefined).length;
		// The price of the one that is sold has a line of its own.
		expect([things(made!), things(bought!)]).toEqual([1, 0]);
	});

	it('are taken out by plain links, down to the list alone', async () => {
		const outOf = (root: Element) => elements(root, 'a').flatMap((a) => (a.attributes['data-compare-out'] ? [a.attributes['href']] : []));
		const reader = made({ id: '900', price: 5, size: null }, { id: '901', price: 6, size: null }, { id: '902', price: 7, size: null });
		expect(outOf(await open('?order=name&compare=900,901,902', reader))).toEqual(['/en/items?order=name&compare=901,902', '/en/items?order=name&compare=900,902', '/en/items?order=name&compare=900,901']);
		expect(outOf(await open('?compare=900,901', reader))).toEqual(['/en/items', '/en/items']);
	});

	it('leave the list as it is, and are none where fewer than two can be shown', async () => {
		const [alone, both, wrong] = await Promise.all([open(''), open('?compare=1,2'), open('?compare=1,99999999')]);
		const key = (root: Element) => pane(root, 'list')!.attributes['data-key'];
		expect(key(both)).toBe(key(alone));
		expect(pane(wrong, 'facts')).toBeUndefined();
		// No score and no word that one is better.
		expect(flat(pane(both, 'facts')!)).not.toMatch(/better|best|worse|score|win/i);
	});

	it('can be laid aside from each tile, but only with a script', async () => {
		const root = await open('');
		const marks = elements(root, 'button').filter((b) => b.attributes['data-compare']);
		expect(marks.length).toBeGreaterThan(1);
		expect(marks.every((b) => b.attributes['hidden'] !== undefined && b.attributes['aria-label'])).toBe(true);
		expect(elements(root, 'div').find((d) => d.attributes['data-compare-bar'] !== undefined)!.attributes['hidden']).toBeDefined();
	});
});
