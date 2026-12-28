/** What a visitor can do from a page that says that there is nothing, without the back button. */
import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { refusedReader } from '../../src/lib/server/callers.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { openPage, withoutData } from '../fixtures/pages.ts';

/** The links of the page itself, without those in its header and footer. */
async function links(address: string, ...rest: [Parameters<typeof openPage>[1]?]) {
	const { status, body } = await openPage(address, ...rest);
	const main = elements(body, 'main')[0]!;
	return { status, links: elements(main, 'a').map((a) => [a.attributes.href, textOf(a)]), sought: elements(body, 'input').map((i) => i.attributes.value ?? '') };
}

describe('a page that is not there', () => {
	it.each(['ja', 'en'] as const)('leads on in %s: to the list of the address, or home', async (locale) => {
		const m = MESSAGES[locale];
		const items = locale === 'ja' ? 'アイテム図鑑' : 'Item catalog';
		const quests = locale === 'ja' ? 'クエスト一覧' : 'Quests';
		expect(await links(`/${locale}/items/999999`)).toMatchObject({ status: 404, links: [[`/${locale}/items`, m.filter.toList(items)]] });
		expect((await links(`/${locale}/items/abc`)).links).toEqual((await links(`/${locale}/itmes`)).links);
		expect((await links(`/${locale}/guide/quests/999999`)).links).toEqual([[`/${locale}/guide/quests`, m.filter.toList(quests)]]);
		expect((await links(`/${locale}/items?page=999`)).links).toEqual([[`/${locale}/items`, m.filter.toList(items)]]);
		expect(await links(`/${locale}/itmes`)).toMatchObject({ status: 404, links: [[`/${locale}`, m.home]] });
	});
	it('leads back to the search that named it, as the page would have done', async () => {
		const from = `?from=${encodeURIComponent('items?q=lamp')}`;
		expect((await links(`/en/items/999999${from}`)).links).toEqual([['/en/items?q=lamp', MESSAGES.en.filter.back('Item catalog')]]);
		// Only ever to a list of this site.
		expect((await links('/en/items/999999?from=https%3A%2F%2Fexample.com%3Fq')).links).toEqual([['/en/items', MESSAGES.en.filter.toList('Item catalog')]]);
	});
	it('names no list while there is no data for it', async () => {
		expect(await links('/en/items/11', withoutData('failed'))).toMatchObject({ status: 503, links: [] });
	});
});

describe('a search that has no answer', () => {
	it('keeps what was typed in the field of the header', async () => {
		for (const [address, reader, status] of [
			['/en/search?q=lamp', withoutData('failed'), 503],
			['/en/search?q=lamp', refusedReader, 429],
			['/en/items?q=lamp', withoutData('withdrawn'), 503],
			['/en/search?q=lamp&page=999', undefined, 404]
		] as const)
			expect(await links(address, reader), address).toMatchObject({ status, sought: ['lamp'] });
	});
	it('puts nothing there on a page that is there', async () => {
		const { status, body } = await openPage('/en/items?q=lamp');
		expect(status).toBe(200);
		const header = elements(body, 'header')[0]!;
		expect(elements(header, 'input').map((i) => i.attributes.value ?? '')).toEqual(['']);
	});
});
