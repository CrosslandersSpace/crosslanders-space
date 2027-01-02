import { describe, expect, it } from 'vitest';
import { entityPath } from '../../src/lib/contracts/links.ts';
import { languagesFor, LOCALES } from '../../src/lib/contracts/locales.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { hrefs, openMain, words } from '../fixtures/guide-pages.ts';
import { elements, foldOf, textOf, type Element } from '../fixtures/html.ts';
import { patchy } from '../fixtures/languages.ts';

const m = MESSAGES.en;
const open = (address: string) => openMain(address, patchy);
const text = (root: Element) => words(root).replaceAll('\u00a0', ' ');
/** The language of the element that says exactly this. */
const languageOf = (root: Element, said: string) => elements(root).filter((e) => textOf(e) === said && e.attributes.lang).at(-1)?.attributes.lang;
/** Where the rows of the list lead. */
const rowsOf = (root: Element) => elements(elements(root, 'ul').find((u) => 'data-look' in u.attributes && u.attributes['data-part'] === undefined)!, 'a').map((a) => a.attributes.href!.split('?')[0]).filter((h) => /\/items\/\d+$/.test(h!));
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
		// Nothing of the English hint. Outside it `Gather` can be a word of ours that is not translated.
		const hints = elements(italian).filter((e) => /(^| )hint( |$)/.test(e.attributes.class ?? ''));
		expect(hints.length).toBeGreaterThan(0);
		expect(hints.map(textOf).join(' ')).not.toContain('Gather');
	});
	it('is the description of a level or the hint about gifts', async () => {
		const page = await open('/ja/guide/people/3');
		expect(languageOf(page, 'Invented words of a level.')).toBe('en');
		expect(languageOf(page, 'Il faut')).toBe('fr');
		expect(languageOf(page, 'Ama una luce inventata.')).toBe('it');
		expect(text(page)).toContain(mark('Italiano', 'ja'));
		expect(text(page).split(MESSAGES.ja.systems.template)).toHaveLength(2);
		const own = await open('/tr/guide/people/3');
		expect(languageOf(own, 'Uydurma seviye.')).toBe('tr');
		expect(text(own)).not.toContain('Türkçe]');
	});
	it('is a line of a tutorial', async () => {
		const page = await open(entityPath({ type: 'tutorial', id: '18' }, 'ja')!);
		expect(languageOf(page, 'Możesz szybować.')).toBe('pl');
		expect(text(page)).toContain(mark('Polski', 'ja'));
	});
});

describe('a record without a name in any language', () => {
	it('is in its list after the others, and opens with all else that is known', async () => {
		const list = await open('/en/items');
		expect(rowsOf(list)).toEqual(['/en/items/2', '/en/items/1']);
		expect(words(list)).toContain(m.nameless);
		expect(words(list)).toContain(m.unnamed(1));
		const page = await open('/en/items/1');
		expect(textOf(elements(page, 'h1')[0]!)).toBe(m.nameless);
		expect(words(page)).toContain('Mount');
		expect(textOf(elements(await open('/ja/items/1'), 'h1')[0]!)).toBe(MESSAGES.ja.nameless);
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

describe('a record whose name is not for readers', () => {
	const links = async (address: string) => hrefs(await open(address)).map((h) => h.split('?')[0]!);
	const said = async (address: string) => {
		const page = await open(address);
		// Also not by its number, which nothing on the page has.
		return elements(page).flatMap((e) => Object.values(e.attributes)).filter((v) => /[/:]4[0-3](\D|$)/.test(v));
	};
	it('is in no list of names; the list says only that something is not in it', async () => {
		for (const [address, id] of [['/en/items', 'items/40'], ['/en/guide/quests', 'guide/quests/41'], ['/en/guide/people', 'guide/people/42'], ['/en/guide/people/3', 'guide/quests/41']] as const) {
			expect(await links(address), address).not.toContain(`/en/${id}`);
			expect(await said(address), address).toEqual([]);
			expect(words(await open(address)), address).toContain(m.notListed(1));
		}
		expect(words(await open('/ja/items'))).toContain(MESSAGES.ja.notListed(1));
	});
	it('is not found, also not by its number, in the search or in a filter', async () => {
		for (const id of ['40', '41', '42', '43']) {
			expect((await links(`/en/search?q=${id}`)).filter((h) => h.endsWith(`/${id}`)), id).toEqual([]);
			expect(words(await open(`/en/search?q=${id}`)), id).toContain(m.search.nothing);
		}
		for (const address of ['/en/items?q=40', '/en/guide/people?q=42', '/en/guide/crafting?q=43', '/en/guide/crafting?q=40&by=material'])
			expect((await links(address)).filter((h) => /\/4[0-3]$/.test(h)), address).toEqual([]);
		// In the same places what simply has no name is found.
		expect(words(await open('/en/guide/crafting?q=1&by=material'))).toContain(m.nameless);
	});
	it('is not linked from another page, where the one without a name is', async () => {
		const page = await open('/en/guide/crafting/43');
		const items = hrefs(page).filter((h) => /\/items\/\d+/.test(h)).map((h) => h.split('?')[0]);
		expect(items).toContain('/en/items/1');
		expect(items).not.toContain('/en/items/40');
		expect(await said('/en/guide/crafting/43')).toEqual([]);
	});
});

describe('a label without a name', () => {
	it('has no number anywhere, for it would help nobody, and is no choice if it could be taken for another one', async () => {
		expect(foldOf(await open('/en/items/1'))).toContain(m.search.namelessCategories(2));
		expect(words(await open('/en/guide/crafting/43'))).toContain(m.namelessLabel);
		for (const address of ['/en/items', '/en/items?category=series%3A~1']) {
			expect(words(await open(address)), address).toContain(m.namelessLabel);
			expect(words(await open(address)), address).not.toMatch(/label \d/);
		}
		const items = await open('/en/items');
		const options = elements(items, 'option').map((o) => o.attributes.value ?? '');
		expect(options.filter((o) => o.startsWith('series:~'))).toEqual([]);
		expect(words(items)).toContain(m.alikeLabels(2));
		// The address goes on working, and says what is chosen.
		const found = await open('/en/items?category=series%3A~1');
		expect(rowsOf(found)).toEqual(['/en/items/1']);
	});
});

it('the search finds a name in any language and says which it was', async () => {
	const page = text(await open('/ja/search?q=flicken'));
	expect(page).toContain('Patchy Lantern');
	expect(page).toContain('Flickenlaterne');
	expect(text(await open('/en/search?q=%E8%99%9A%E6%9E%84'))).toContain('虚构邻居');
});
