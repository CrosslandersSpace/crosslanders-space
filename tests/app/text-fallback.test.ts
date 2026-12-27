import { describe, expect, it } from 'vitest';
import { entityPath } from '../../src/lib/contracts/links.ts';
import { languagesFor, LOCALES } from '../../src/lib/contracts/locales.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { hrefs, openMain, words } from '../fixtures/guide-pages.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';
import { patchy } from '../fixtures/languages.ts';

const m = MESSAGES.en;
const open = (address: string) => openMain(address, patchy);
const text = (root: Element) => words(root).replaceAll('\u00a0', ' ');
/** The language of the element that says exactly this. */
const languageOf = (root: Element, said: string) => elements(root).filter((e) => textOf(e) === said && e.attributes.lang).at(-1)?.attributes.lang;
const mark = (language: string, locale: 'en' | 'ja' = 'en') => `[${MESSAGES[locale].shownIn} ${language}]`;

describe('a text that is not there in the language of the reader', () => {
	it('is looked for in English, then in all others in one order', () => {
		expect(languagesFor('ja')).toEqual(['ja', 'en', 'de', 'es', 'es-ES', 'fr', 'it', 'ko', 'pl', 'pt-BR', 'tr', 'zh-Hans', 'zh-Hant']);
		for (const locale of LOCALES) {
			const order = languagesFor(locale);
			expect(order.slice(0, 2)).toEqual(locale === 'en' ? ['en', 'ja'] : [locale, 'en']);
			expect([...order].sort()).toEqual([...LOCALES].sort());
		}
	});
	it('is chosen for each field, and its language is said in words and in the markup', async () => {
		const page = await open('/ja/items/2');
		expect(languageOf(page, 'Patchy Lantern')).toBe('en');
		// French comes before Turkish in the order, not in the data.
		expect(languageOf(page, 'Une lanterne inventée.')).toBe('fr');
		expect(text(page)).toContain(mark('Français', 'ja'));
		expect(text(page)).not.toContain('Uydurma');
		const own = await open('/tr/items/2');
		expect(languageOf(own, 'Uydurma bir fener.')).toBe('tr');
		expect(text(own)).not.toContain('Türkçe]');
	});
	it('is a name in a third language where English has none', async () => {
		for (const locale of ['ja', 'en', 'fr']) {
			const page = await open(`/${locale}/guide/people`);
			expect(languageOf(page, 'Erfundener Nachbar'), locale).toBe('de');
			expect(text(page)).toContain('Deutsch]');
		}
		expect(languageOf(await open('/ko/guide/people'), '지어낸 이웃')).toBe('ko');
	});
	it('is a hint, finished or with gaps, whichever is in the better language', async () => {
		const english = await open('/en/guide/tasks/4');
		expect(languageOf(english, 'Gather')).toBe('en');
		expect(text(english)).not.toContain('Raccogli');
		const italian = await open('/it/guide/tasks/4');
		expect(languageOf(italian, 'Raccogli le canne.')).toBe('it');
		expect(languageOf(italian, 'Gather')).toBeUndefined();
	});
	it('is a line of a tutorial', async () => {
		const page = await open(entityPath({ type: 'tutorial', id: '18' }, 'ja')!);
		expect(languageOf(page, 'Możesz szybować.')).toBe('pl');
		expect(text(page)).toContain(mark('Polski', 'ja'));
	});
});

describe('a record without a name in any language', () => {
	it('is in its list after the others, with its number, and opens with all else that is known', async () => {
		const list = await open('/en/items');
		expect(hrefs(list).filter((h) => /\/items\/\d+$/.test(h))).toEqual(['/en/items/2', '/en/items/1']);
		expect(words(list)).toContain(m.nameless('1'));
		expect(words(list)).toContain(m.unnamed(1));
		const page = await open('/en/items/1');
		expect(textOf(elements(page, 'h1')[0]!)).toBe(m.nameless('1'));
		expect(words(page)).toContain('Mount');
		expect(textOf(elements(await open('/ja/items/1'), 'h1')[0]!)).toBe(MESSAGES.ja.nameless('1'));
	});
	it('is linked from a page that names it', async () => {
		expect(hrefs(await open('/en/guide/crafting/7')).some((h) => /^\/en\/items\/1(\?|$)/.test(h))).toBe(true);
	});
	it('is found by its number and never by the words that stand for its name', async () => {
		const results = async (query: string) => hrefs(await open(`/en/search?${query}&type=item`)).filter((h) => /\/items\/\d+/.test(h));
		expect(await results('q=1')).toHaveLength(1);
		expect(await results('q=%EF%BC%91')).toHaveLength(1);
		expect(await results('q=confirmed')).toEqual([]);
		// What has a name is found by it only.
		expect(await results('q=2')).toEqual([]);
	});
});

it('the search finds a name in any language and says which it was', async () => {
	const page = text(await open('/ja/search?q=flicken'));
	expect(page).toContain('Patchy Lantern');
	expect(page).toContain('Flickenlaterne');
	expect(text(await open('/en/search?q=%E8%99%9A%E6%9E%84'))).toContain('虚构邻居');
});
