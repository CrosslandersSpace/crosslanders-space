import { describe, expect, it } from 'vitest';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { CONTACT, RIGHTS_NAME, rightsPath } from '../../src/lib/messages-rights.ts';
import { unmarked } from '../../src/lib/languages/mark.ts';
import { messagesFor, MESSAGES } from '../../src/lib/messages.ts';
import { pageAddress, viewName } from '../../src/lib/server/page-address.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { openPage, withoutData } from '../fixtures/pages.ts';

const flat = (words: string) => words.replace(/\s+/g, ' ').trim();

describe('the page about rights', () => {
	it.each(LOCALES)('is linked at the end of every kind of page in %s, also where something is missing', async (locale) => {
		const m = messagesFor(locale).messages;
		for (const [path, data] of [['', undefined], ['/items', undefined], ['/items/1', undefined], ['/search', undefined], ['/items/999999', undefined], ['/items', withoutData('none')]] as const) {
			const { body } = await openPage(`/${locale}${path}`, data);
			const links = elements(elements(body, 'footer')[0]!, 'a');
			expect(links.map((a) => [a.attributes.href, flat(textOf(a))]), path).toEqual([[`/${locale}/about`, unmarked(m.aboutSite.title)], [`/${locale}/rights`, unmarked(m.rights.title)]]);
		}
	});
	it('says in Japanese on a Japanese page whose site it is, and in English where the words are not translated', async () => {
		const footer = async (locale: string) => textOf(elements((await openPage(`/${locale}/items`)).body, 'footer')[0]!);
		for (const line of [...MESSAGES.ja.footer.rights, MESSAGES.ja.footer.about]) {
			expect(line).toMatch(/[ぁ-ん]/);
			expect(await footer('ja')).toContain(line);
		}
		for (const line of MESSAGES.en.footer.rights) {
			expect(await footer('ja')).not.toContain(line);
			expect(await footer('de')).toContain(line);
		}
	});
	it('is reached without a language as well', async () => {
		expect(elements((await openPage('/xx')).body, 'a').map((a) => a.attributes.href)).toContain('/en/rights');
	});
	it.each(['en', 'ja'] as const)('says in %s that the site is unofficial and has no licence, and where to write', async (locale) => {
		const m = MESSAGES[locale];
		const { body, status, title } = await openPage(`/${locale}/rights`);
		expect(status).toBe(200);
		expect(title).toContain(m.rights.title);
		const main = elements(body, 'main')[0]!;
		const text = flat(textOf(main));
		for (const line of [m.rights.ownWords, ...m.rights.parts.flatMap((p) => p.text), ...m.rights.include, ...m.rights.handled]) expect(text).toContain(line);
		expect(elements(main, 'a').map((a) => a.attributes.href)).toEqual([`mailto:${CONTACT}`]);
		expect(m.rights.parts[1]!.text.join()).toMatch(/has not been licensed or approved|許諾や承認は受けていません/);
		// The other languages of this page are this page.
		const others = elements(elements(body, 'header')[0]!, 'a').map((a) => a.attributes.href);
		for (const other of LOCALES) expect(others).toContain(`/${other}/rights`);
	});
	it('is a page of its own for what is kept and counted', () => {
		const at = (query: string) => ({ route: '/[locale]/rights', params: { locale: 'ja' }, url: new URL(`http://localhost/ja/rights${query}`) });
		expect(viewName(at(''))).toBe('rights');
		expect(pageAddress(at(''))).toEqual({ address: '/ja/rights', release: null, articles: false });
		expect(pageAddress(at('?a=1'))).toBeNull();
	});
});

it('has one address and a name in every language, for whatever links to it', async () => {
	for (const locale of LOCALES) {
		expect(RIGHTS_NAME[locale].trim()).not.toBe('');
		expect((await openPage(rightsPath(locale))).status).toBe(200);
	}
});
