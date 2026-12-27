import { describe, expect, it } from 'vitest';
import { LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import { searchKey } from '../../src/lib/contracts/search-key.ts';
import type { AcquisitionMethod, LabelRow, TextRow, WebItem } from '../../src/lib/contracts/web.ts';
import {
	MAX_TEXT,
	readConditions,
	readPlace,
	readSiteConditions,
	SEARCH_TYPES,
	searchQuery,
	siteQuery,
	type SearchType
} from '../../src/lib/search-address.ts';
import { readSiteSearch } from '../../src/lib/server/read-model/site-search.ts';
import { sampleSource } from '../../src/lib/server/read-model/read.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import type { PageSource } from '../../src/lib/server/read-model/source.ts';
import { searchRows } from '../../tools/importer/store.ts';
import { readItems } from '../../src/lib/server/read-model/item-page.ts';
import { createNameSearch, type NameQuery, type NameSearch } from '../../src/lib/server/read-model/search.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage, withStates, type Fixture } from '../fixtures/package.ts';

type Names = Partial<Record<Locale, string>>;
const unknown = { state: 'not_given' } as const;
const item = (id: string, labels: number[] = [], methods: AcquisitionMethod[] = []): WebItem => ({
	type: 'item',
	id,
	maxStack: unknown,
	classification: labels.map((label) => ({ kind: label < 10 ? 'rarity' : 'series', label: { state: 'resolved', label } })),
	acquisition: methods.map((method) => ({
		method, viaKind: 'not_given', via: unknown, match: 'not_given', level: null, quantity: unknown, costs: null
	})),
	sell: [],
	uses: []
});
const named = (id: string, names: Names): TextRow[] =>
	Object.entries(names).map(([locale, text]) => ({
		ref: { type: 'item', id }, part: null, field: 'name', locale: locale as Locale, text
	}));
const label = (n: number, en: string, ja: string): LabelRow[] => [
	{ label: n, locale: 'en', text: en },
	{ label: n, locale: 'ja', text: ja }
];
const ALL: NameQuery = { types: ['item'], text: '', categories: [], method: null, locale: 'en', offset: 0, limit: 1000 };

const search = createNameSearch({
	entities: [
		item('30', [1, 11], ['buy']),
		item('4', [2, 11], ['buy', 'craft']),
		item('12', [1, 12]),
		item('100', [], ['craft']),
		item('7'),
		item('8', [2]),
		item('9')
	],
	texts: [
		...named('30', { en: 'Reed Lamp', ja: '葦のランプ', de: 'Schilfleuchte Groß', ko: '갈대 등불', 'zh-Hans': '芦苇灯' }),
		...named('4', { en: 'Lamp', ja: 'ランプ', tr: 'IŞIK İni' }),
		...named('12', { en: 'Lampwick', ja: '灯芯', fr: 'Mèche\u00a0: longue', pl: 'Żółty knot' }),
		...named('100', { en: 'Lamp', ja: 'ランプ' }),
		...named('7', { en: 'Garden Gate', ja: '庭の門', es: 'Lamp' }),
		...named('8', { ja: 'ガギグ' }),
		{ ref: { type: 'item', id: '12' }, part: null, field: 'description', locale: 'en', text: 'Burns with a secretword' },
		{ ref: { type: 'quest', id: '30' }, part: null, field: 'name', locale: 'en', text: 'Questword' }
	],
	labels: [...label(1, 'Plain', '並'), ...label(2, 'Fine Work', '上'), ...label(11, 'Shore', '岸の揃い'), ...label(12, 'Shore', '浜の揃い')]
});
const find = async (text: string, more: Partial<NameQuery> = {}) => search.find({ ...ALL, text, ...more });
const ids = async (text: string, more: Partial<NameQuery> = {}) => (await find(text, more)).hits.map((h) => h.ref.id);

describe('the search key', () => {
	it.each([
		['ＬＡＭＰ', 'lamp'],
		['ﾗﾝﾌﾟ', 'ランプ'],
		['  Reed\u3000 \tLamp ', 'reed lamp'],
		['GROSS', 'groß'],
		['ΛΟΓΟΣ', 'λογος'],
		['가', '\u1100\u1161']
	])('makes %j and %j equal', (a, b) => expect(searchKey(a)).toBe(searchKey(b)));

	it.each([
		['ランプ', 'らんぷ'],
		['ガ', 'カ'],
		['灯', '燈'],
		['Mèche', 'Meche'],
		['żółty', 'zolty'],
		['国', '國']
	])('keeps %j and %j apart', (a, b) => expect(searchKey(a)).not.toBe(searchKey(b)));

	it('follows Turkish for Turkish names only', () => {
		expect(searchKey('IŞIK İni', 'tr')).toBe('ışık ini');
		expect(searchKey('ILI')).toBe('ili');
	});
});

describe('the item search', () => {
	it('puts the whole name first, then its beginning, then a part, and each by ID', async () => {
		expect(await ids('lamp')).toEqual(['4', '7', '100', '12', '30']);
		expect(await ids('LAMP')).toEqual(await ids('ｌａｍｐ'));
	});

	it.each([
		['葦の', '30'], ['갈대', '30'], ['芦苇', '30'], ['gross', '30'], ['żół', '12'], ['mèche : l', '12'], ['ışık', '4'], ['IŞIK', '4'], ['ini', '4']
	])('finds %j in its script', async (text, id) => expect(await ids(text)).toEqual([id]));

	it('finds the same item from every language and says which name it was', async () => {
		for (const locale of LOCALES) {
			const { hits } = await find('芦苇', { locale });
			expect(hits).toEqual([
				{ ref: { type: 'item', id: '30' }, twin: false, match: locale === 'zh-Hans' ? null : { locale: 'zh-Hans', text: '芦苇灯' } }
			]);
		}
		// The reader sees "Garden Gate"; the Spanish name is the one that is found.
		expect((await find('lamp')).hits[1]).toMatchObject({ ref: { id: '7' }, match: { locale: 'es', text: 'Lamp' } });
		// What a Turkish reader sees is found by the Turkish rule and needs no word about it.
		expect((await find('ini', { locale: 'tr' })).hits).toEqual([{ ref: { type: 'item', id: '4' }, match: null, twin: false }]);
	});

	it('marks items that share the name the reader sees', async () => {
		const twins = async (locale: Locale) =>
			(await find('', { locale })).hits.filter((h) => h.twin).map((h) => h.ref.id);
		expect(await twins('en')).toEqual(['4', '100']);
		expect(await twins('es')).toEqual(['4', '7', '100']);
	});

	it('finds only names of items, and everything without a condition, what has no name last', async () => {
		expect(await ids('secretword')).toEqual([]);
		expect(await ids('questword')).toEqual([]);
		expect(await ids('')).toEqual(['4', '7', '8', '12', '30', '100', '9']);
		expect(await ids(' \u3000 ')).toHaveLength(7);
		// Its number finds what has no name, and nothing else.
		expect([await ids('9'), await ids('30'), await ids('９')]).toEqual([['9'], [], ['9']]);
		// Without a category it is found like any other.
		expect(await ids('garden')).toEqual(['7']);
	});

	it('narrows by categories and by the way to get an item', async () => {
		expect((await search.categories()).map((c) => c.key)).toEqual([
			'rarity:plain', 'rarity:fine-work', 'series:shore~岸の揃い', 'series:shore~浜の揃い'
		]);
		expect(await ids('', { categories: ['rarity:plain'] })).toEqual(['12', '30']);
		expect(await ids('', { categories: ['rarity:plain', 'series:shore~岸の揃い'] })).toEqual(['30']);
		expect(await ids('lamp', { method: 'craft' })).toEqual(['4', '100']);
		expect(await ids('lamp', { method: 'craft', categories: ['rarity:fine-work'] })).toEqual(['4']);
		expect(await ids('', { categories: ['rarity:nothing'] })).toEqual([]);
	});

	it('gives every hit once over all pages', async () => {
		const many = createNameSearch({
			entities: Array.from({ length: 137 }, (_, i) => item(String(((i * 50) % 137) + 1))),
			texts: Array.from({ length: 137 }, (_, i) => named(String(i + 1), { en: i % 3 ? `Pebble ${i}` : 'Pebble' })).flat(),
			labels: []
		});
		const pages = [];
		for (let offset = 0; offset < 160; offset += 20) pages.push(await many.find({ ...ALL, text: 'pebble', offset, limit: 20 }));
		expect(new Set(pages.map((p) => p.total))).toEqual(new Set([137]));
		const seen = pages.flatMap((p) => p.hits.map((h) => h.ref.id));
		expect(seen).toHaveLength(137);
		expect(new Set(seen).size).toBe(137);
		expect(seen).toEqual((await many.find({ ...ALL, text: 'pebble' })).hits.map((h) => h.ref.id));
	});
});

describe('withheld texts', () => {
	const load = async (change: (f: Fixture) => void) => {
		const f = fixture();
		withStates(f);
		change(f);
		const { projection } = await withPackage(f, (root) => importPackage(root));
		return createNameSearch(projection!);
	};
	const rename = (f: Fixture, locale: string, text: string, more = {}) =>
		Object.assign(f.datasets[`localization/${locale}`]!.find((t) => t.id === 12 && t.field === 'name')!, { key: 'IntKey_Sign', text }, more);
	const total = async (s: Awaited<ReturnType<typeof load>>, text: string) => (await s.find({ ...ALL, text })).total;

	it('are not found: unfinished, internal, internal names', async () => {
		const plain = await load((f) => (rename(f, 'en', 'Reedy Signpost'), rename(f, 'ja', '葦の道しるべ')));
		expect([await total(plain, 'reedy'), await total(plain, '道しるべ')]).toEqual([1, 1]);
		for (const s of [
			await load((f) => (rename(f, 'en', '[TEMP] Reedy Signpost'), rename(f, 'ja', '葦の道しるべ'))),
			await load((f) => (rename(f, 'en', 'Reedy Signpost', { display_state: 'internal_text' }), rename(f, 'ja', '葦の道しるべ')))
		])
			expect([await total(s, 'reedy'), await total(s, 'temp'), await total(s, '道しるべ')]).toEqual([0, 0, 0]);
		for (const word of ['int_', 'IntKey', 'int_lamp', 'int_tag']) expect(await total(plain, word), word).toBe(0);
	});
});

describe('the conditions in an address', () => {
	const read = (query: string) => readConditions(new URLSearchParams(query));

	it('are read and written without a change', () => {
		const conditions = { text: '葦 & lamp', categories: ['rarity:plain', 'series:shore~岸'], method: 'craft' } as const;
		const query = searchQuery({ ...conditions, categories: [...conditions.categories] }, 3);
		expect(read(query)).toEqual({ ...conditions, tooLong: false, ignored: false });
		expect(new URLSearchParams(query).get('page')).toBe('3');
		expect(searchQuery({ text: '', categories: [], method: null })).toBe('');
	});

	it('take empty fields as no condition and keep one category of each group', () => {
		expect(read('q=&category=&method=')).toEqual({ text: '', categories: [], method: null, tooLong: false, ignored: false });
		expect(read('category=rarity:a&category=series:b&category=rarity:c').categories).toEqual(['rarity:c', 'series:b']);
	});

	it('leave out what is unknown and say so', () => {
		for (const query of ['method=steal', 'category=int_tag', 'category=nothing:x', `category=rarity:${'x'.repeat(300)}`, 'category=constructor:x'])
			expect(read(query), query).toMatchObject({ categories: [], method: null, ignored: true });
	});

	it('limit the text by characters', () => {
		expect(read(`q=${'灯'.repeat(MAX_TEXT)}`).tooLong).toBe(false);
		expect(read(`q=${encodeURIComponent('🏮'.repeat(MAX_TEXT))}`).tooLong).toBe(false);
		expect(read(`q=${'x'.repeat(MAX_TEXT + 1)}`)).toMatchObject({ tooLong: true, text: 'x'.repeat(MAX_TEXT) });
		expect(read(`q=${'x'.repeat(100_000)}`).text).toHaveLength(MAX_TEXT);
		expect(read('q=%E0%A4%A').tooLong).toBe(false);
		expect(read('q=%00%20%0A').text).toBe('');
	});
});

describe('the page of items', () => {
	const read = (query: string, page = 1, locale: Locale = 'en') =>
		readItems(sampleSource, readConditions(new URLSearchParams(query)), locale, { page, release: null });

	it('shows all items without a condition, and names only', async () => {
		const content = (await read(''))!;
		expect(content).toMatchObject({ total: 2, unnamed: 0, ignored: false, paging: { page: 1, pages: 1 } });
		expect(content.texts.texts.every((t) => t.field === 'name' && t.ref.type === 'item')).toBe(true);
		expect(JSON.stringify(content)).not.toMatch(/unavailable|An invented lantern/);
	});

	it('finds by another language and by category', async () => {
		expect((await read('q=灯り'))!.results).toMatchObject([
			{ ref: { type: 'item', id: '2' }, match: { locale: 'ja' }, categories: [{ label: 1 }], methods: null }
		]);
		expect((await read('category=rarity:sample-grade', 1, 'ja'))!.results.map((r) => r.ref.id)).toEqual(['2']);
	});

	it('has an empty result, no page behind the last, and no search for a text that is too long', async () => {
		expect(await read('q=zzz')).toMatchObject({ total: 0, results: [], unnamed: 0, paging: { pages: 1 } });
		expect(await read('', 2)).toBeNull();
		expect(await read('q=zzz', 2)).toBeNull();
		expect(await read(`q=${'x'.repeat(500)}`)).toMatchObject({ tooLong: true, total: 0, results: [] });
		expect(await read('category=rarity:no-such-thing')).toMatchObject({ ignored: true, total: 2, conditions: { categories: [] } });
	});
});

describe('the common search', () => {
	const quest = sample.entities.find((e) => e.type === 'quest')!;
	const person = sample.entities.find((e) => e.type === 'character')!;
	const recipe = sample.entities.find((e) => e.type === 'recipe')!;
	const other = (type: 'quest' | 'character' | 'progression', id: string, names: Names): TextRow[] =>
		named(id, names).map((t) => ({ ...t, ref: { type, id } }));
	const projection = {
		entities: [
			{ ...recipe, id: '6', output: { state: 'resolved', ref: { type: 'item', id: '20' } } } as typeof recipe,
			{ ...recipe, id: '7', output: { state: 'unresolved' } } as typeof recipe,
			item('20', [], ['craft']),
			{ ...quest, id: '5' },
			{ ...quest, id: '9' },
			{ ...person, id: '8' }
		],
		texts: [
			...named('20', { en: 'Lamp', ja: 'ランプ', de: 'Straßenlicht', tr: 'IŞIK İni' }),
			...other('quest', '5', { en: 'Light a Lamp', ja: '灯をともす', tr: 'Işıltı' }),
			...other('quest', '9', { en: 'Light a Lamp', ja: '灯をともす', fr: 'ÉTÉ :\u00a0fin' }),
			...other('character', '8', { en: 'Lampwright', ja: 'ﾗﾝﾌﾟ屋', ko: '등불지기', 'zh-Hant': '燈匠' }),
			...other('progression', '11', { en: 'Lamp Friendship' })
		],
		labels: []
	};
	const names = createNameSearch(projection);
	const look = async (text: string, types: readonly SearchType[] = SEARCH_TYPES, locale: Locale = 'en') =>
		(await names.find({ ...ALL, text, types, locale })).hits;

	it('finds every type with a page, in one order, and a recipe by its product', async () => {
		expect((await look('lamp')).map((h) => `${h.ref.type} ${h.ref.id}`)).toEqual([
			'recipe 6', 'item 20', 'character 8', 'quest 5', 'quest 9'
		]);
		expect((await look('straßen')).map((h) => h.ref.id)).toEqual(['6', '20']);
		expect((await look('lamp', ['quest'])).map((h) => h.ref.id)).toEqual(['5', '9']);
		// Only another one of the same type is confused with it: the type is shown.
		expect((await look('lamp')).filter((h) => h.twin).map((h) => h.ref.id)).toEqual(['5', '9']);
	});

	it('gives what a database finds with the entries the importer writes', async () => {
		const entries = searchRows(projection.texts);
		// Each language is written by its own rule, whichever language shows the name.
		for (const e of entries) expect(e.key).toBe(searchKey(e.name, e.writtenIn));
		expect(new Set(entries.map((e) => e.locale))).toEqual(new Set(LOCALES));
		const rankOf = (key: string, text: string) => (key === text ? 0 : key.startsWith(text) ? 1 : key.includes(text) ? 2 : 3);
		for (const text of ['LAMP', 'ｌａｍｐ', 'ランプ', 'ﾗﾝﾌﾟ', 'STRASSE', 'straße', 'IŞIK', 'ışıl', 'ini', 'İni', 'été : fin', '등불', '燈', '灯', 'i', 'zzz'])
			for (const locale of LOCALES) {
				const best = new Map<string, number>();
				for (const e of entries) {
					if (!['item', 'quest', 'character'].includes(e.ref.type)) continue;
					if (!entries.some((s) => s.locale === locale && s.ref.id === e.ref.id)) continue;
					const rank = rankOf(e.key, searchKey(text, e.writtenIn));
					if (rank < 3) best.set(e.ref.id, Math.min(rank, best.get(e.ref.id) ?? 3));
				}
				const expected = [...best].sort((a, b) => a[1] - b[1] || Number(a[0]) - Number(b[0])).map(([id]) => id);
				expect((await look(text, ['item', 'quest', 'character'], locale)).map((h) => h.ref.id), `${text} ${locale}`).toEqual(expected);
			}
	});

	const read = (query: string, page = 1, locale: Locale = 'en') =>
		readSiteSearch(sampleSource, readSiteConditions(new URLSearchParams(query)), locale, { page, release: null });

	it('answers for the page, with the errands marked and names only', async () => {
		const content = (await read('q=sample'))!;
		expect(content.results.map((r) => `${r.ref.type} ${r.ref.id}`)).toEqual([
			'item 1', 'item 2', 'character 3', 'quest 4', 'quest 5', 'recipe 7', 'landmark 15', 'tournament 16', 'tournament 17'
		]);
		expect(content.texts.errands).toEqual(['4']);
		expect(content.results.find((r) => r.ref.id === '4')).toMatchObject({ quest: { questKind: 'errand', giver: null } });
		// The words for the kind come along.
		expect(content.texts.kinds.map((k) => k.questKind)).toContain('errand');
		expect(content.texts.texts.every((t) => t.field === 'name')).toBe(true);
		expect(JSON.stringify(content)).not.toContain('unavailable');
		expect((await read('q=灯り&type=recipe'))!.results).toMatchObject([{ ref: { id: '7' }, match: { locale: 'ja' } }]);
	});

	it('searches for nothing without a text or with one that is too long', async () => {
		for (const query of ['', 'q=', 'q=%20', 'type=quest', `q=${'x'.repeat(MAX_TEXT + 1)}`]) {
			expect(await read(query), query).toMatchObject({ total: 0, results: [] });
			expect(await read(query, 2), query).toBeNull();
		}
		expect(await read('q=zzz')).toMatchObject({ total: 0, tooLong: false, ignored: false });
		expect(await read('q=sample&type=progression')).toMatchObject({ total: 9, ignored: true, conditions: { type: null } });
	});

	it('keeps its conditions in the address', () => {
		const conditions = { text: '灯 & lamp', type: 'quest' } as const;
		expect(readSiteConditions(new URLSearchParams(siteQuery(conditions, 2)))).toEqual({ ...conditions, tooLong: false, ignored: false });
		expect(siteQuery({ text: '', type: null })).toBe('');
	});
});

describe('a list over a change of release', () => {
	/** 120 results; the numbers only say which place of the list was asked for. */
	const asked: number[] = [];
	const searchOf = (release: string, total = 120): NameSearch => ({
		release,
		find: async ({ offset }) => {
			asked.push(offset);
			return { total, hits: [{ ref: { type: 'item', id: offset === 0 ? '1' : '2' }, match: null, twin: false }] };
		},
		categories: async () => []
	});
	const sourceOf = (search: NameSearch): PageSource => ({ ...sampleSource, search });
	const open = (query: string, search: NameSearch) => {
		const params = new URLSearchParams(query);
		return readSiteSearch(sourceOf(search), readSiteConditions(params), 'en', readPlace(params)!);
	};

	it('goes on within the release', async () => {
		const first = (await open('q=lamp', searchOf('1')))!;
		expect(first).toMatchObject({ release: '1', restarted: false, paging: { page: 1, pages: 3 } });
		const next = siteQuery(first.conditions, 2, first.release);
		expect(next).toBe('?q=lamp&page=2&release=1');
		expect(await open(next, searchOf('1'))).toMatchObject({ restarted: false, paging: { page: 2 }, results: [{ ref: { id: '2' } }] });
	});

	it('starts again and says so in another release, even if that has fewer pages', async () => {
		for (const total of [120, 1]) {
			asked.length = 0;
			const content = await open('q=lamp&page=3&release=1', searchOf('2', total));
			expect(content).toMatchObject({ release: '2', restarted: true, paging: { page: 1 }, results: [{ ref: { id: '1' } }] });
			expect(asked).toEqual([0]);
		}
		const params = new URLSearchParams('page=2&release=1');
		expect(await readItems(sourceOf(searchOf('2')), readConditions(params), 'en', readPlace(params)!)).toMatchObject({ restarted: true });
	});

	it('is a usual first page or a missing page otherwise', async () => {
		expect(await open('q=lamp&release=1', searchOf('2'))).toMatchObject({ restarted: false });
		expect(await open('q=lamp&page=4&release=2', searchOf('2'))).toBeNull();
		expect(siteQuery({ text: 'lamp', type: null }, 1, '2')).toBe('?q=lamp');
		for (const page of ['0', '-1', '1.5', 'x', '123456']) expect(readPlace(new URLSearchParams({ page }))).toBeNull();
	});
});
