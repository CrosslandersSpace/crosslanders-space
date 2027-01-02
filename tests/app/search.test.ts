import { describe, expect, it } from 'vitest';
import { LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import { isUnspaced, plainKey, searchKey } from '../../src/lib/contracts/search-key.ts';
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
import { readBack } from '../../src/lib/back.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import type { Reader } from '../../src/lib/server/read-model/reader.ts';
import { readSiteSearch } from '../../src/lib/server/read-model/site-search.ts';
import { sampleSource } from '../../src/lib/server/read-model/read.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import type { PageSource } from '../../src/lib/server/read-model/source.ts';
import { searchRows } from '../../tools/importer/store.ts';
import { readItems } from '../../src/lib/server/read-model/item-page.ts';
import { createNameSearch, type NameQuery, type NameSearch } from '../../src/lib/server/read-model/search.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { fixture, withPackage, withStates, type Fixture } from '../fixtures/package.ts';
import { openPage } from '../fixtures/pages.ts';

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
		['가', '\u1100\u1161'],
		['ランプ', 'らんぷ'],
		['葦のランプ', '葦の ランプ'],
		['ライト・ランプ', 'ライトランプ'],
		['ラーメン', 'ラ−メン'],
		['Mèche', 'Meche'],
		['żółty', 'zolty'],
		['IŞIK İni', 'isik ini'],
		['Œuf', 'oeuf'],
		['Baker’s “Oak”', 'baker\'s "oak"'],
		['Night‑Lamp', 'night-lamp']
	])('makes %j and %j equal', (a, b) => expect(searchKey(a)).toBe(searchKey(b)));

	it.each([
		['ガ', 'カ'],
		// They tell words apart.
		['ブーツ', 'ブツ'],
		['キャラ', 'キヤラ'],
		['灯', '燈'],
		['reed lamp', 'reedlamp'],
		['국', '굳'],
		['国', '國']
	])('keeps %j and %j apart', (a, b) => expect(searchKey(a)).not.toBe(searchKey(b)));

	it('is never empty for a text, does not change when made twice, and leaves the addresses of categories as they are', () => {
		for (const text of ['・', '·', '゛', '́', '%', "'"]) expect(searchKey(text), text).not.toBe('');
		for (const text of ['Été : fin', 'IŞIK', '葦の・ランプ ＡＢ', 'ﾗｰﾒﾝ', 'Straße', '등불'])
			expect(searchKey(searchKey(text)), text).toBe(searchKey(text));
		expect(plainKey('  Mèche・らんぷ ’')).toBe('mèche・らんぷ ’');
		expect([isUnspaced('ランプ'), isUnspaced('灯'), isUnspaced('lamp'), isUnspaced('등불')]).toEqual([true, true, false, false]);
	});
});

describe('the item search', () => {
	it('puts the whole name first, then its beginning, then a word of it, and what the reader sees before another language', async () => {
		expect(await ids('lamp')).toEqual(['4', '100', '7', '12', '30']);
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
		expect((await find('lamp')).hits[2]).toMatchObject({ ref: { id: '7' }, match: { locale: 'es', text: 'Lamp' } });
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

	it('puts a part of a word last, and a name of the reader before one in English before all others', async () => {
		const dyes = createNameSearch({
			entities: ['1', '2', '3', '4', '5', '6', '7'].map((id) => item(id)),
			texts: [
				...named('1', { en: 'Plain Tile', tr: 'Kadyel Karo' }),
				...named('2', { en: 'Meadyear Tile', ja: '草の板' }),
				...named('3', { en: 'Old Dye-Vat', ja: '古い桶' }),
				...named('4', { en: 'Bench', ja: '長椅子', fr: 'Dyeing' }),
				...named('5', { en: 'Dyer', ja: '染物屋' }),
				...named('6', { en: 'Dye', ja: '染料' }),
				...named('7', { en: 'Pot', ja: 'Dye の鉢' })
			],
			labels: []
		});
		const order = async (text: string, locale: Locale) => (await dyes.find({ ...ALL, text, locale })).hits.map((h) => `${h.ref.id} ${h.match?.locale ?? ''}`.trim());
		expect(await order('dye', 'en')).toEqual(['6', '5', '3', '4 fr', '7 ja', '2', '1 tr']);
		// The same things for a reader of Japanese. Each says in which language it was found.
		expect(await order('dye', 'ja')).toEqual(['6 en', '7', '5 en', '3 en', '4 fr', '2 en', '1 tr']);
	});

	it('takes any part of a name for a word where words are not written apart', async () => {
		const lamps = createNameSearch({
			entities: [item('1'), item('2'), item('3')],
			texts: [...named('1', { en: 'A', 'zh-Hans': '灯笼' }), ...named('2', { en: 'B', ja: '石の灯' }), ...named('3', { en: 'C', ja: '灯台' })],
			labels: []
		});
		expect((await lamps.find({ ...ALL, text: '灯', locale: 'ja' })).hits.map((h) => h.ref.id)).toEqual(['3', '2', '1']);
	});

	it('calls two things namesakes only if their names look the same', async () => {
		const kana = createNameSearch({
			entities: [item('1'), item('2'), item('3')],
			texts: [...named('1', { ja: 'ばら' }), ...named('2', { ja: 'バラ' }), ...named('3', { ja: 'バラ' })],
			labels: []
		});
		expect((await kana.find({ ...ALL, text: 'ばら', locale: 'ja' })).hits.map((h) => [h.ref.id, h.twin])).toEqual([['1', false], ['2', true], ['3', true]]);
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

describe('names that are nearly what was typed', () => {
	const shop = createNameSearch({
		entities: ['1', '2', '3', '4', '5'].map((id) => item(id, [], id === '1' ? ['buy'] : [])),
		texts: [
			...named('1', { en: 'Garden Whistler', ja: 'スピーカー', de: 'Lautsprecher' }),
			...named('2', { en: 'Shortcake', ja: 'ショートケーキ' }),
			...named('3', { en: 'Whistler', ja: '小さなスピーカー' }),
			...named('4', { ja: 'ローブ', de: 'Robe' }),
			...named('5', { en: 'Whistler', ja: 'スピーカーの箱' })
		],
		labels: []
	});
	const near = async (text: string, locale: Locale = 'en', more: Partial<NameQuery> = {}) => (await shop.near({ types: ['item'], text, locale, ...more })).map((n) => n.text);

	it.each([
		['two letters swapped', 'whitsler', 'en', ['Whistler', 'Garden Whistler']],
		['the only pairs of a short word spoiled', 'rboe', 'de', ['Robe']],
		['a letter missing', 'whisler', 'en', ['Whistler', 'Garden Whistler']],
		['a letter too many', 'shorttcake', 'en', ['Shortcake']],
		['a wrong letter', 'lautsprexher', 'en', ['Lautsprecher']],
		['large kana for small ones', 'シヨートケーキ', 'ja', ['ショートケーキ']],
		['no long-vowel marks, in hiragana', 'すぴか', 'ja', ['スピーカー', 'スピーカーの箱', '小さなスピーカー']],
		['a wrong kana', 'ショートケール', 'ja', ['ショートケーキ']]
	] as const)('suggests for %s', async (_, text, locale, names) => {
		expect((await shop.find({ ...ALL, text, locale })).total).toBe(0);
		expect(await near(text, locale)).toEqual(names);
	});

	it('says nothing for a short text, for one that is like nothing, and for one that is written right', async () => {
		for (const text of ['', 'q', 'zz', 'ロブ', 'xylophone', '%%%%', ' \u3000 ']) expect(await near(text), text).toEqual([]);
		expect(await near('whistler')).toEqual([]);
		expect(await near('whitsler', 'en', { types: ['quest'] })).toEqual([]);
	});

	it('is on the page as a suggestion, never as a result, and leads to a search for the name alone', async () => {
		const source: PageSource = { ...sampleSource, search: shop };
		const conditions = readConditions(new URLSearchParams('q=whitsler&method=buy'));
		expect(await readItems(source, conditions, 'en', { page: 1, release: null })).toMatchObject({
			total: 0, results: [], near: [{ locale: 'en', text: 'Whistler' }, { locale: 'en', text: 'Garden Whistler' }]
		});
		// The text is right, and only the way to get it does not fit.
		expect(await readItems(source, readConditions(new URLSearchParams('q=shortcake&method=buy')), 'en', { page: 1, release: null })).toMatchObject({ total: 0, near: [] });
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

	it('have the side on which a thing is placed', () => {
		expect(read(searchQuery({ text: '', categories: [], method: null, side: 'air' }))).toMatchObject({ side: 'air', ignored: false });
		expect(read('side=below')).toMatchObject({ ignored: true });
		expect(read('side=below')).not.toHaveProperty('side');
		expect(read('side=')).not.toHaveProperty('side');
	});

	it('have what takes a dye, and the order', () => {
		const query = searchQuery({ text: 'a', categories: [], method: null, dyed: true, order: 'name' }, 2);
		expect(query).toBe('?q=a&dye=stated&order=name&page=2');
		expect(read(query)).toMatchObject({ dyed: true, order: 'name', ignored: false });
		expect(readBack(new URLSearchParams({ from: `items${query}` }))).toMatchObject({ path: 'items', query });
		// One dye in the place of any.
		expect(searchQuery({ text: '', categories: [], method: null, takes: '12' })).toBe('?dye=12');
		expect(read('dye=12')).toMatchObject({ takes: '12', ignored: false });
		expect(read('dye=12')).not.toHaveProperty('dyed');
		for (const wrong of ['dye=yes', 'dye=0', 'dye=-1', 'order=size', 'order=constructor']) {
			expect(read(wrong), wrong).toMatchObject({ ignored: true });
			for (const field of ['dyed', 'takes', 'order']) expect(read(wrong), wrong).not.toHaveProperty(field);
		}
		expect(read('dye=&order=')).toEqual({ text: '', categories: [], method: null, tooLong: false, ignored: false });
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
			{ ref: { type: 'item', id: '2' }, match: { locale: 'ja' }, categories: [{ label: 1 }, { label: 72 }], methods: null }
		]);
		for (const category of ['rarity:sample-grade', 'shown_term:sample-shown-word']) expect((await read(`category=${category}`, 1, 'ja'))!.results.map((r) => r.ref.id)).toEqual(['2']);
	});

	it('can be narrowed by the side only where the release has it', async () => {
		// In the sample a side is only inferred.
		expect(await read('side=ceiling')).toMatchObject({ sides: [], total: 2, ignored: true });
		const placed = structuredClone(sample);
		const lamp = placed.entities.find((e) => e.type === 'item' && e.id === '2');
		if (lamp?.type !== 'item') throw new Error('no item');
		lamp.systems!.placement!.value![1]!.surfaceState = 'read_in_client';
		const source = createMemorySource(placed);
		const found = (query: string) => readItems(source, readConditions(new URLSearchParams(query)), 'en', { page: 1, release: null });
		expect(await found('side=ceiling')).toMatchObject({ sides: ['ceiling'], total: 1, ignored: false, conditions: { side: 'ceiling' }, results: [{ ref: { id: '2' } }] });
		expect(await found('side=wall')).toMatchObject({ total: 2, ignored: true });
		// A name written wrongly: only that of a thing on this side, and the link keeps the side.
		const nameOf = (id: string) => placed.texts.find((t) => t.ref.type === 'item' && t.ref.id === id && t.field === 'name' && t.locale === 'en')!.text;
		const other = placed.entities.find((e) => e.type === 'item' && e.id !== '2')!.id;
		const [here, elsewhere] = [nameOf('2'), nameOf(other)];
		const wrong = (name: string) => `q=${encodeURIComponent(`${name.slice(0, -1)}~`)}`;
		expect(await found(wrong(elsewhere))).toMatchObject({ total: 0, near: [{ text: elsewhere }] });
		expect(await found(`${wrong(elsewhere)}&side=ceiling`)).toMatchObject({ total: 0, near: [] });
		expect(await found(`${wrong(here)}&side=ceiling&method=buy`)).toMatchObject({ total: 0, near: [{ text: here }] });
		const misspelled = await openPage(`/en/items?${wrong(here)}&side=ceiling&method=buy`, { read: <T>(ask: (s: PageSource) => Promise<T>) => ask(source), close: async () => {} } as Reader);
		expect(elements(misspelled.body, 'a').map((l) => l.attributes.href)).toContain(`/en/items${searchQuery({ text: here, categories: [], method: null, side: 'ceiling' })}#found`);
		for (const locale of ['en', 'ja'] as const) {
			const m = MESSAGES[locale];
			const reader = { read: <T>(ask: (s: PageSource) => Promise<T>) => ask(source), close: async () => {} };
			const { body } = await openPage(`/${locale}/items?side=ceiling`, reader as Reader);
			const text = textOf(body).replace(/\s+/g, ' ');
			expect(text).toContain(`${m.search.remove}: ${m.search.side} – ${m.systems.surface.ceiling}`);
			expect(elements(body, 'select').some((s) => s.attributes.name === 'side')).toBe(true);
			expect(elements((await openPage(`/${locale}/items`)).body, 'select').some((s) => s.attributes.name === 'side')).toBe(false);
		}
	});

	it('can be narrowed to what takes a dye, only where the release has it', async () => {
		// The other one is a dye itself.
		expect(await read('dye=stated')).toMatchObject({ dyes: true, total: 1, ignored: false, unnamed: 0, conditions: { dyed: true }, results: [{ ref: { id: '2' } }] });
		const plain = structuredClone(sample);
		for (const e of plain.entities) if (e.type === 'item') delete e.systems?.dye;
		const without = createMemorySource(plain);
		expect(await readItems(without, readConditions(new URLSearchParams('dye=stated')), 'en', { page: 1, release: null })).toMatchObject({ dyes: false, total: 2, ignored: true });
		for (const locale of ['en', 'ja'] as const) {
			const m = MESSAGES[locale].search;
			const { body } = await openPage(`/${locale}/items?dye=stated&order=name`);
			expect(textOf(body).replace(/\s+/g, ' ')).toContain(`${m.remove}: ${m.dye} – ${m.dyeStated}`);
			// Taking the condition away keeps the order.
			expect(elements(body, 'a').map((l) => l.attributes.href)).toContain(`/${locale}/items?order=name`);
			const bare = await openPage(`/${locale}/items`, { read: <T>(ask: (s: PageSource) => Promise<T>) => ask(without), close: async () => {} } as Reader);
			expect(elements(bare.body, 'select').map((s) => s.attributes.name)).not.toContain('dye');
		}
	});

	it('can be in the order of the names, and what has none stays last', async () => {
		const named = structuredClone(sample);
		const [first] = named.entities.filter((e) => e.type === 'item');
		const names = ['b lamp', 'Éclair', 'a lamp', '𠮷', '\ue000', null, 'B lamp', 'lamp'];
		named.entities.push(...names.map((_, i) => ({ ...(first as WebItem), id: String(900 - i) })));
		for (const [i, text] of names.entries()) if (text) named.texts.push({ ref: { type: 'item', id: String(900 - i) }, part: null, field: 'name', locale: 'en', text });
		const source = createMemorySource(named);
		const ids = async (query: string) => (await readItems(source, readConditions(new URLSearchParams(query)), 'en', { page: 1, release: null }))!.results.flatMap(({ ref }) => (Number(ref.id) > 800 ? ref.id : []));
		// Equal names by number; a character of two halves comes after all others.
		expect(await ids('order=name')).toEqual(['898', '894', '900', '899', '893', '896', '897', '895']);
		expect(await ids('')).toEqual(['893', '894', '896', '897', '898', '899', '900', '895']);
		// The best match does not come first.
		expect(await ids('q=lamp')).toEqual(['893', '894', '898', '900']);
		expect(await ids('q=lamp&order=name')).toEqual(['898', '894', '900', '893']);
	});

	it('says of the order by name that characters do not tell how they are read, where there are such', async () => {
		for (const [address, said] of [['/ja/items?order=name', true], ['/ja/items', false], ['/en/items?order=name', false]] as const)
			expect(textOf((await openPage(address)).body).includes(MESSAGES[address.startsWith('/ja') ? 'ja' : 'en'].search.orderNote), address).toBe(said);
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
		for (const e of entries) expect(e.key).toBe(searchKey(e.name));
		expect(new Set(entries.map((e) => e.locale))).toEqual(new Set(LOCALES));
		// In the words of the README: first by how a name fits, then by whose language it is.
		const order = ['whole seen', 'whole en', 'whole other', 'beginning seen', 'word seen', 'beginning en', 'word en', 'beginning other', 'word other', 'part seen', 'part en', 'part other'];
		const fit = (key: string, text: string) =>
			key === text ? 'whole' : key.startsWith(text) ? 'beginning' : /^[ァ-ヶ\p{Script=Han}]/u.test(text) || key.split(/[ :]+/).some((word) => word.startsWith(text)) ? 'word' : 'part';
		for (const text of ['LAMP', 'ｌａｍｐ', 'ランプ', 'ﾗﾝﾌﾟ', 'STRASSE', 'straße', 'IŞIK', 'ışıl', 'ini', 'İni', 'été : fin', '등불', '燈', '灯', 'i', 'zzz'])
			for (const locale of LOCALES) {
				const best = new Map<string, number>();
				for (const e of entries) {
					if (!['item', 'quest', 'character'].includes(e.ref.type)) continue;
					if (!entries.some((s) => s.locale === locale && s.ref.id === e.ref.id)) continue;
					if (!e.key.includes(searchKey(text))) continue;
					const whose = e.locale === locale ? 'seen' : e.writtenIn === 'en' ? 'en' : 'other';
					const place = order.indexOf(`${fit(e.key, searchKey(text))} ${whose}`);
					best.set(e.ref.id, Math.min(place, best.get(e.ref.id) ?? order.length));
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
			'item 1', 'item 2', 'character 3', 'quest 4', 'quest 5', 'recipe 7', 'landmark 15', 'tournament 16', 'tournament 17',
			'shared_goal 61', 'shared_goal 62', 'bounty 63'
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
		expect(await read('q=sample&type=progression')).toMatchObject({ total: 12, ignored: true, conditions: { type: null } });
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
		sides: async () => [],
		dyes: async () => false,
		kinds: async () => [],
		find: async ({ offset }) => {
			asked.push(offset);
			return { total, hits: [{ ref: { type: 'item', id: offset === 0 ? '1' : '2' }, match: null, twin: false }] };
		},
		near: async () => [],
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
