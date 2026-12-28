import { describe, expect, it } from 'vitest';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { aboutPath } from '../../src/lib/messages-about.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { pageAddress, viewName } from '../../src/lib/server/page-address.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const flat = (words: string) => words.replace(/\s+/g, ' ').trim();

describe('the page about this site', () => {
	it.each(['en', 'ja'] as const)('says in %s what it is, for whom, and that it is unofficial, and leads to the rights', async (locale) => {
		const { body, status, title } = await openPage(aboutPath(locale));
		const a = MESSAGES[locale].aboutSite;
		expect(status).toBe(200);
		expect(title).toContain(a.title);
		const main = elements(body, 'main')[0]!;
		for (const line of [a.slogan, a.idea, ...a.parts.flatMap((p) => p.text)]) expect(flat(textOf(main))).toContain(line);
		expect(flat(textOf(main))).toMatch(/not affiliated with Spry Fox|Spry Foxとは提携しておらず/);
		expect(elements(main, 'a').map((l) => l.attributes.href)).toEqual([`/${locale}/rights`]);
	});
	it('is there in every language, and leads to itself in the others', async () => {
		for (const locale of LOCALES) {
			const { body, status } = await openPage(aboutPath(locale));
			expect(status).toBe(200);
			const others = elements(elements(body, 'header')[0]!, 'a').map((l) => l.attributes.href);
			for (const other of LOCALES) expect(others).toContain(aboutPath(other));
		}
	});
	it('is a page of its own for what is kept and counted', () => {
		const at = (query: string) => ({ route: '/[locale]/about', params: { locale: 'ja' }, url: new URL(`http://localhost/ja/about${query}`) });
		expect(viewName(at(''))).toBe('about');
		expect(pageAddress(at(''))).toEqual({ address: '/ja/about', release: null, articles: false });
		expect(pageAddress(at('?a=1'))).toBeNull();
	});
});
