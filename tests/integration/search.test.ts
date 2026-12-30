import type { Dye } from '../../src/lib/contracts/details.ts';
import { SURFACES, type Surface } from '../../src/lib/contracts/systems.ts';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import {
	ACQUISITION_METHODS,
	ITEM_KINDS,
	USES,
	type EntityRef,
	type LabelRow,
	type Target,
	type TextRow,
	type WebEntity,
	type WebProjection
} from '../../src/lib/contracts/web.ts';
import { notStated, SEARCH_TYPES, type Conditions } from '../../src/lib/search-address.ts';
import { createNameSearch, type NameQuery, type NameSearch } from '../../src/lib/server/read-model/search.ts';
import { readItems } from '../../src/lib/server/read-model/item-page.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { openPostgresSource } from '../../src/lib/server/read-model/postgres.ts';
import { createStoreReader } from '../../src/lib/server/read-model/reader.ts';
import type { PageSource } from '../../src/lib/server/read-model/source.ts';
import { tilesFrom } from '../../src/lib/server/read-model/tiles.ts';
import type { CategoryCache } from '../../src/lib/server/read-model/store-search.ts';
import { filesOf, openFiles } from '../../src/lib/test-site/files.ts';
import type { SearchFile } from '../../src/lib/test-site/parts.ts';
import { importPackage, type ImportReport } from '../../tools/importer/import.ts';
import { approveRelease, loadRelease, publishRelease, readPointer, withdrawRelease } from '../../tools/importer/store.ts';
import { as, emptyDatabase, openDatabase, visitor, type TestDatabase } from '../fixtures/database.ts';
import { fixture, withPackage, withStates } from '../fixtures/package.ts';

let db: TestDatabase;
let accepted: ImportReport;
beforeAll(async () => {
	db = await openDatabase();
	accepted = (await withPackage(fixture(), (root) => importPackage(root))).report;
}, 60_000);
beforeEach(() => emptyDatabase(db));
afterAll(() => db.close());

/** The same numbers in every run. */
function numbers(seed: number) {
	return (below: number) => {
		seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
		return (seed >> 8) % below;
	};
}
const none = { state: 'not_given' } as const;
const to = (type: EntityRef['type'], id: string): Target => ({ state: 'resolved', ref: { type, id } });

const WORDS: Record<Locale, string[]> = {
	en: ['Lamp', 'lamplight', 'Reed', 'Straw 100%', 'a_b', 'C:\\Moss', "Baker's", 'A', 'Ab', '"Oak"'],
	ja: ['ランプ', 'ﾗﾝﾌﾟ', '灯', '葦の', 'ＡＢ', 'らんぷ', 'が', 'か\u3099'],
	de: ['Straße', 'STRASSE', 'Lampe', 'Größe'],
	es: ['Lámpara', 'Caña'],
	'es-ES': ['Lámpara', 'Farol'],
	fr: ['Été', 'Lampe\u00a0:', 'Œuf'],
	it: ['Lampada', 'È'],
	ko: ['등불', '갈대'],
	pl: ['Żółty', 'Lampa'],
	'pt-BR': ['Lâmpada', 'Junco'],
	tr: ['IŞIK', 'İni', 'ışık', 'Lamp', 'ISI'],
	'zh-Hans': ['灯', '芦苇'],
	'zh-Hant': ['燈', '蘆葦🏮']
};

/** 1: only is a dye. 2 to 4: takes one, in each of the three places. */
const dyeOf = (which: number): Dye => {
	const one = [{ things: [], tags: [] }];
	const value = { accepts: which === 2 ? one : [], accent: which === 3 ? one : [], parts: [{ part: 1, accepts: which === 4 ? one : [], first: null }], dye: which === 1 ? [] : null };
	return { settings: 1, dyeing: { state: 'confirmed_source', value, reasons: [] }, first: { state: 'not_observed', value: null, reasons: [] } };
};
/** Many entities with invented names: often alike, often missing in a language. */
function invented(seed: number, size: number): WebProjection {
	const next = numbers(seed);
	const entities: WebEntity[] = [];
	const texts: TextRow[] = [];
	const name = (ref: EntityRef) => {
		for (const locale of LOCALES) {
			if (next(3) === 0) continue;
			const words = Array.from({ length: 1 + next(2) }, () => WORDS[locale][next(WORDS[locale].length)]!);
			texts.push({ ref, part: null, field: 'name', locale, text: words.join(' ') });
		}
		texts.push({ ref, part: null, field: 'description', locale: 'en', text: 'Words outside of names' });
	};
	for (let n = 0; n < size; n++) {
		// Not in the order of the numbers, and with different lengths.
		const id = String(((n * 37) % size) + (n % 2 ? 995 : 5) * 2);
		if (entities.some((e) => e.id === id)) continue;
		const type = (['item', 'item', 'item', 'quest', 'character', 'recipe', 'progression'] as const)[next(7)]!;
		const items = entities.filter((e) => e.type === 'item');
		if (type === 'item')
			entities.push({
				type,
				id,
				// Of some the export does not say it.
				...(Number(id) % 7 > 0 && { kind: ITEM_KINDS[Number(id) % ITEM_KINDS.length]! }),
				maxStack: none,
				classification: Array.from({ length: next(4) }, () => {
					const label = 1 + next(6);
					return next(5) === 0
						? { kind: 'series', label: { state: 'unavailable' } }
						: { kind: label < 4 ? 'rarity' : 'series', label: { state: 'resolved', label } };
				}),
				acquisition: Array.from({ length: next(3) }, () => ({
					method: ACQUISITION_METHODS[next(3)]!,
					viaKind: 'not_given',
					via: none,
					match: 'not_given',
					level: null,
					quantity: none,
					costs: null
				})),
				sell: [],
				// Some have none, some have two.
				uses: USES.filter((_, i) => Number(id) % (i + 2) === 0).map((use) => ({ use, match: 'not_given', target: none, merchant: none, quantity: none, purchaseQuantity: none, preference: 'not_given' })),
				...(Number(id) % 3 > 0 && {
					systems: {
						placement: {
							state: 'candidate' as const,
							reasons: [],
							// Of an item with the number 6n + 1 the side is only inferred.
							value: [{ tags: [], surface: SURFACES[Number(id) % 4]!, surfaceState: Number(id) % 6 === 1 ? ('inferred' as const) : ('read_in_client' as const), surfaceByTag: [], settings: 1 }]
						},
						...(Number(id) % 5 > 0 && { dye: [dyeOf(Number(id) % 5)] })
					}
				})
			});
		else if (type === 'quest')
			entities.push({
				type, id, questKind: 'errand', giver: none, acceptCondition: 'unknown', repeatRule: 'unknown',
				errandGroup: null, objectives: [], completionRequires: null, progressions: [], rewards: []
			});
		else if (type === 'character') entities.push({ type, id, giftAccept: null, gifts: null, progressions: [] });
		else if (type === 'recipe')
			entities.push({
				type,
				id,
				output: items.length && next(6) ? to('item', items[next(items.length)]!.id) : { state: 'unresolved' },
				outputQuantity: none,
				options: []
			});
		else entities.push({ type, id, progressionKind: 'guild', character: none, levels: [] });
		if (type !== 'recipe' && next(12)) name({ type, id });
	}
	const used = new Set(
		entities.flatMap((e) =>
			e.type === 'item' ? e.classification.flatMap(({ label }) => (label.state === 'resolved' ? label.label : [])) : []
		)
	);
	const label = (n: number, en: string | null, ja: string): LabelRow[] => [
		...(en === null ? [] : [{ label: n, locale: 'en' as const, text: en }]),
		{ label: n, locale: 'ja', text: ja }
	];
	const labels = [
		...label(1, 'Common', '並'),
		...label(2, 'Rare Find', '珍品'),
		...label(3, null, '逸品'),
		// Two of one name, told apart by the Japanese one; the last two cannot be told apart.
		...label(4, 'Set', '月の組'),
		...label(5, 'Set', '星の組'),
		...label(6, 'Set', '星の組')
	].filter((l) => used.has(l.label));
	return {
		release: { gameVersion: '0.0' },
		entities,
		shops: [],
		texts,
		templates: [],
		labels,
		kinds: [],
		textStates: [],
		dialogues: [],
		dialogueTexts: []
	};
}

/** The same with offers: in two currencies, for something to choose, for a recipe, and of merchants that share a name or have none. */
function withOffers(projection: WebProjection): WebProjection {
	const ids = (type: EntityRef['type']) => projection.entities.filter((e) => e.type === type).map((e) => e.id);
	const [currencies, sellers] = [ids('item').slice(0, 2), ids('character').slice(0, 4)];
	const cost = (id: string, value: number) => ({ kind: 'target' as const, target: to('item', id), conditional: false, tags: null, quantity: { state: 'given' as const, value } });
	const entities = projection.entities.map((e): WebEntity => {
		if (e.type !== 'item') return e;
		const n = Number(e.id);
		const costs = [[cost(currencies[0]!, n % 9)], [cost(currencies[1]!, n % 5)], [cost(currencies[1]!, 1), cost(currencies[0]!, n % 9)], [{ kind: 'choice' as const, options: 1, items: [to('item', currencies[0]!)], quantity: none }], null];
		const offers = Array.from({ length: n % 4 }, (_, i) => ({
			method: 'buy' as const, viaKind: 'merchant' as const, via: (n + i) % 3 === 0 ? none : to('character', sellers[(n + i) % sellers.length]!), match: 'not_given' as const, level: null,
			quantity: none, costs: costs[(n + 2 * i) % costs.length]!, ...(n % 11 === 0 && { gives: 'recipe' as const }), ...((n + i) % 3 === 0 && { anyShop: true as const, ...(n % 11 === 1 && { noShopOfKind: true as const }) })
		}));
		return { ...e, acquisition: [...e.acquisition, ...offers] };
	});
	const names = new Map([[sellers[0]!, 'Invented Seller'], [sellers[1]!, 'Invented Seller'], [sellers[2]!, null]]);
	const texts = projection.texts
		.filter((t) => !(t.ref.type === 'character' && t.field === 'name' && names.get(t.ref.id) === null))
		.map((t) => (t.ref.type === 'character' && t.field === 'name' ? { ...t, text: names.get(t.ref.id) ?? t.text } : t));
	return { ...projection, entities, texts, labels: projection.labels.map((l) => (l.label === 2 && l.locale === 'en' ? { ...l, text: 'Rare' } : l)) };
}

async function load(projection: WebProjection, fingerprint: string): Promise<string> {
	const projectedRecords: Record<string, number> = {};
	for (const { type } of projection.entities) projectedRecords[type] = (projectedRecords[type] ?? 0) + 1;
	await as(db, 'space_importer');
	const report = { ...accepted, fingerprint: fingerprint.repeat(64), projectedRecords };
	return (await loadRelease(db, { report, projection })).release;
}
async function publish(release: string) {
	await as(db, 'space_operator');
	await approveRelease(db, release);
	await publishRelease(db, release, (await readPointer(db, 'public')).generation);
	await as(db, 'anon');
}

const ALL: NameQuery = { types: SEARCH_TYPES, text: '', categories: [], method: null, locale: 'en', offset: 0, limit: 50 };
/** Of the release that is published now. */
const openSearch = async () => (await openPostgresSource(async () => visitor(db))).search;

describe('the search in the store', () => {
	/** The same questions to the index, to the store and to the parts of the test site, on the same invented things. */
	const compared = async () => {
		const projection = invented(7, 160);
		await publish(await load(projection, 'a'));
		const memory = createNameSearch(projection);
		const store = await openSearch();
		// Few names, so that a pair is soon a common one here.
		const { files, parts: cut } = await filesOf(projection, [], undefined, 5);
		expect((files.get('search') as SearchFile).common.length).toBeGreaterThan(10);
		const site = openFiles(async (name) => files.get(name), async (number) => cut[number]!);
		/** In the language of the page, as a reader searches. */
		const inParts = <T>(locale: Locale, use: (search: NameSearch) => Promise<T>) => site.reader(locale).read((source) => use(source.search));
		const next = numbers(11);
		const names = projection.texts.filter((t) => t.field === 'name');
		const parts = Array.from({ length: 25 }, () => {
			const letters = [...names[next(names.length)]!.text];
			const start = next(letters.length);
			return letters.slice(start, start + 1 + next(6)).join('');
		});
		const texts = [
			...['', ' ', 'lamp', 'LAMP', 'ｌａｍｐ', 'lamp lamp', 'ランプ', 'ﾗﾝﾌﾟ', 'らんぷ', '灯', '燈', 'が', 'ab', 'a', 'strasse', 'straße'],
			...['i', 'I', 'ı', 'İ', 'ışık', 'IŞIK', 'isi', 'été', 'ete', 'lampe :', '등불', '🏮', 'œ', 'zzz', 'a '.repeat(50)],
			...['%', '_', '\\', '\\\\', '%%', 'a_', 'l%p', '100%', 'c:\\m', '\\%', "'", "'; select 1 --", '"', '$1', '?', '.*', '[a-z]', '\n'],
			...parts,
			...parts.map((p) => p.toUpperCase())
		];
		const seen = { found: 0, suggested: 0 };
		const same = async (query: NameQuery) => {
			const expected = await memory.find(query);
			seen.found += expected.hits.length;
			expect(await store.find(query), JSON.stringify(query)).toEqual(expected);
			expect(await inParts(query.locale, (search) => search.find(query)), `parts: ${JSON.stringify(query)}`).toEqual(expected);
			const bare = { total: expected.total, hits: expected.hits.map(({ ref }) => ({ ref, match: null, twin: false })) };
			if (query.locale === 'ja') for (const search of [memory, store]) expect(await search.find({ ...query, bare: true }), JSON.stringify(query)).toEqual(bare);
			const near = await memory.near(query);
			seen.suggested += near.length;
			expect(await store.near(query), JSON.stringify(query)).toEqual(near);
			expect(await inParts(query.locale, (search) => search.near(query)), `parts: ${JSON.stringify(query)}`).toEqual(near);
		};
		return { memory, store, inParts, next, texts, seen, same, categories: await store.categories() };
	};
	// The questions are divided so that each part has time enough on a busy computer.
	const LANGUAGES = [LOCALES.slice(0, 4), LOCALES.slice(4, 8), LOCALES.slice(8)].map((locales) => ({ named: locales.join(', '), locales }));

	it('has the categories, kinds, sides and dyes of the index in memory', async () => {
		const { memory, store, inParts, categories } = await compared();
		for (const what of ['categories', 'kinds', 'sides', 'dyes'] as const) expect(await inParts('ja', (search) => search[what]() as Promise<unknown>), what).toEqual(await memory[what]());
		expect(categories).toEqual(await memory.categories());
		expect(categories.map((c) => c.key)).toContain('series:set~星の組');
		const kinds = await store.kinds();
		expect(kinds).toEqual(await memory.kinds());
		expect(kinds.length).toBeGreaterThan(3);
		expect(kinds.some((k) => Object.keys(k.categories).length > 1)).toBe(true);
		// Not every side is there.
		const sides = await store.sides();
		expect(sides).toEqual(await memory.sides());
		expect(sides.length).toBeGreaterThan(0);
		expect(sides).not.toContain('corner');
		expect([await store.dyes(), await memory.dyes()]).toEqual([true, true]);
	});

	it.each(LANGUAGES)('answers as the index in memory in $named', async ({ locales }) => {
		const { texts, seen, same } = await compared();
		for (const text of texts) for (const locale of locales) await same({ ...ALL, text, locale });
		expect(seen.found).toBeGreaterThan(5000);
	}, 120_000);

	it.each(LANGUAGES)('suggests as the index in memory what is written wrongly in $named', async ({ locales }) => {
		const { seen, same } = await compared();
		// With kana of the other size and without long marks too.
		for (const text of ['lmap', 'lampligt', 'stasse', 'strazse', 'lampda', 'lánpara', 'ランブ', 'らンプー', 'ランフ', 'lamp lmap', 'żółyt', 'caña caño'])
			for (const locale of locales) for (const types of [SEARCH_TYPES, ['item'], ['recipe'], ['quest', 'character']] as const) await same({ ...ALL, text, locale, types });
		expect(seen.suggested).toBeGreaterThan(300);
	}, 120_000);

	it('finds by categories and ways as the index in memory', async () => {
		const { next, same, categories } = await compared();
		const pairs = categories.flatMap((a) => [[a.key], ...categories.map((b) => [a.key, b.key])]);
		for (const wanted of [...pairs, ['rarity:nothing'], ['nonsense']])
			for (const method of [null, 'buy', 'craft'] as const)
				await same({ ...ALL, types: ['item'], categories: wanted, method, text: next(2) ? '' : 'a', locale: 'ja' });
	}, 120_000);

	it('finds by the side as the index in memory, and nothing on one that is not there', async () => {
		const { seen, same, categories } = await compared();
		for (const side of SURFACES)
			for (const text of ['', 'l'])
				for (const category of [[], [categories[0]!.key]]) for (const method of [null, 'buy'] as const) for (const locale of ['en', 'ja'] as const) await same({ ...ALL, side, text, categories: category, method, locale });
		expect(seen.found).toBeGreaterThan(0);
	}, 120_000);

	it.each(['', 'l', 'ランプ', 'é'])('finds by use, kind, dye and in the order of the names as the index in memory: "%s"', async (text) => {
		const { memory, same, categories } = await compared();
		const [all, dyed] = [await memory.find({ ...ALL, types: ['item'] }), await memory.find({ ...ALL, types: ['item'], dyed: true })];
		expect(dyed.total).toBeGreaterThan(0);
		expect(dyed.total).toBeLessThan(all.total);
		for (const locale of LOCALES)
			for (const conditions of [...USES.map((use) => ({ use })), ...ITEM_KINDS.map((kind) => ({ kind })), { kind: 'clothes', use: 'quest', order: 'name' }, { use: 'craft', method: 'buy', order: 'name' }, { dyed: true }, { order: 'name' }, { dyed: true, order: 'name', side: 'wall' }, { order: 'name', categories: [categories[0]!.key], method: 'buy' }, { order: 'name', offset: 7, limit: 9 }, { order: 'kind' }, { order: 'kind', offset: 7, limit: 9 }, { order: 'kind', kind: 'clothes' }] satisfies Partial<NameQuery>[])
				await same({ ...ALL, types: ['item'], text, locale, ...conditions });
	}, 120_000);

	it('finds what a kind of category is not stated for as the index in memory', async () => {
		const { seen, same, categories } = await compared();
		const none = [...new Set(categories.map((c) => c.kind))].map(notStated);
		expect(none.length).toBeGreaterThan(1);
		for (const text of ['', 'l'])
			for (const wanted of [...none.map((n) => [n]), none.slice(0, 2), [none[0]!, categories[0]!.key], [none[0]!, categories.at(-1)!.key]])
				for (const kind of [undefined, 'furniture'] as const) await same({ ...ALL, types: ['item'], categories: wanted, text, locale: 'ja', ...(kind && { kind }) });
		expect(seen.found).toBeGreaterThan(0);
	}, 120_000);

	it('finds things of every type as the index in memory', async () => {
		const { same } = await compared();
		// By name too, although no page asks for it.
		await same({ ...ALL, order: 'name', limit: 500 });
		await same({ ...ALL, order: 'kind', limit: 500 });
		for (const method of ACQUISITION_METHODS) await same({ ...ALL, method, text: 'l' });
		for (const types of [['quest'], ['recipe'], ['character', 'recipe'], []] as const)
			for (const text of ['', 'l', 'ランプ']) for (const locale of LOCALES) await same({ ...ALL, types, text, locale });
	}, 120_000);

	it('puts items in order by price and rarity, and by shop, as from memory', async () => {
		const projection = withOffers(invented(7, 160));
		await publish(await load(projection, 'a'));
		const memory = createMemorySource(projection);
		const store = await openPostgresSource(async () => visitor(db));
		const { files, parts } = await filesOf(projection, [], undefined, 5);
		const site = openFiles(async (name) => files.get(name)!, async (number) => parts[number]!);
		const { shops } = tilesFrom(await memory.tiles());
		expect(shops.length).toBeGreaterThan(0);
		for (const locale of ['en', 'ja'] as const)
			for (const text of ['', 'l'])
				for (const more of [{ order: 'price' }, { order: 'price-down' }, { order: 'rarity' }, { order: 'name', shop: shops[0]!.key }, { shop: shops[0]!.key }, { order: 'price', shop: shops.at(-1)!.key, dyed: true }, { method: 'buy' }, { method: 'buy', kind: 'quest' }] satisfies Partial<Conditions>[])
					for (const page of [1, 2]) {
						const read = (source: PageSource) => readItems(source, { text, categories: [], method: null, ...more, tooLong: false, ignored: false }, locale, { page, release: null });
						const plain = (content: Awaited<ReturnType<typeof read>>) => content && { ...content, release: null, texts: null };
						const expected = plain(await read(memory));
						expect(plain(await read(store)), JSON.stringify([text, more, page])).toEqual(expected);
						expect(plain(await site.reader(locale).read(read)), JSON.stringify([text, more, page])).toEqual(expected);
					}
	}, 120_000);

	it('knows by which ways a thing can be had as from memory, without prices that nobody asks', async () => {
		const projection = withOffers(invented(7, 160));
		for (const e of projection.entities) if (e.type === 'item' && Number(e.id) % 5 === 0) e.kind = 'quest';
		await publish(await load(projection, 'c'));
		const [memory, store] = [createMemorySource(projection), await openPostgresSource(async () => visitor(db))];
		const ways = async (source: PageSource) => (await source.itemMethods()).map(({ id, methods }) => [id, [...methods!].sort()]);
		expect(await ways(store)).toEqual(await ways(memory));
		const items = projection.entities.filter((e) => e.type === 'item');
		const refs = items.map(({ type, id }) => ({ type, id }));
		const facts = async (source: PageSource) => (await source.resultFacts(refs)).map(({ ref, methods }) => [ref.id, [...methods].sort()]).sort();
		expect(await facts(store)).toEqual(await facts(memory));
		const has = (method: string) => items.filter((e) => e.acquisition.some((a) => a.method === method)).length;
		expect((await ways(memory)).filter(([, methods]) => methods!.includes('buy')).length).toBeLessThan(has('buy'));
		const outline = async (source: PageSource) => (await source.outline('goods')).map((r) => JSON.stringify(r));
		expect((await outline(store)).sort()).toEqual((await outline(memory)).sort());
	}, 120_000);

	it('suggests for a side only names of things on that side', async () => {
		const projection = invented(7, 160);
		await publish(await load(projection, 'a'));
		const memory = createMemorySource(projection);
		const store = await openPostgresSource(async () => visitor(db));
		const near = async (source: PageSource, text: string, locale: Locale, side?: Surface) => {
			const content = (await readItems(source, { text, categories: [], method: null, ...(side && { side }), tooLong: false, ignored: false }, locale, { page: 1, release: null }))!;
			expect(content).toMatchObject({ total: 0, results: [], ignored: false });
			return content.near;
		};
		const sides = await store.search.sides();
		let suggested = 0;
		let leftOut = 0;
		for (const text of ['lampligt', 'strazse', 'lánpara', 'lapmada', 'ランブ', 'żółyt'])
			for (const locale of ['en', 'ja', 'de'] as const) {
				const anywhere = await near(store, text, locale);
				for (const side of sides) {
					const names = await near(store, text, locale, side);
					expect(names, `${text} ${locale} ${side}`).toEqual(await near(memory, text, locale, side));
					for (const { text: name } of names)
						expect((await store.search.find({ ...ALL, types: ['item'], text: name, side, locale })).total, `${name} ${side}`).toBeGreaterThan(0);
					suggested += names.length;
					leftOut += anywhere.filter((a) => !names.some((n) => n.text === a.text)).length;
				}
			}
		expect(suggested).toBeGreaterThan(0);
		expect(leftOut).toBeGreaterThan(0);
	}, 120_000);

	it('has pages without repeats or gaps', async () => {
		const projection = invented(3, 160);
		await publish(await load(projection, 'a'));
		const store = await openSearch();
		const whole = await store.find({ ...ALL, text: 'a', limit: 1000 });
		const pages = [];
		for (let offset = 0; offset < whole.total + 7; offset += 7)
			pages.push(await store.find({ ...ALL, text: 'a', offset, limit: 7 }));
		expect(pages.length).toBeGreaterThan(5);
		expect(pages.flatMap((p) => p.hits)).toEqual(whole.hits);
		expect(new Set(whole.hits.map((h) => h.ref.id)).size).toBe(whole.total);
		// Behind the last page the total is still there.
		expect(pages.at(-1)).toEqual({ total: whole.total, hits: [] });
	});

	it('finds only what is published now', async () => {
		// Shared by all requests, as in the server.
		const cache: CategoryCache = {};
		const find = async (text: string) => {
			const reader = createStoreReader(async () => visitor(db), cache);
			try {
				return await reader.read(async ({ search }) => {
					await search.categories();
					return { release: search.release, ...(await search.find({ ...ALL, text })) };
				});
			} finally {
				await reader.close();
			}
		};
		await expect(find('')).rejects.toMatchObject({ outage: 'none' });

		const one = (text: string): WebProjection => {
			const projection = invented(5, 40);
			const person = projection.entities.find((e) => e.type === 'character')!;
			const ref = { type: 'character' as const, id: person.id };
			const others = projection.texts.filter((t) => t.ref.id !== person.id);
			return { ...projection, texts: [...others, { ref, part: null, field: 'name', locale: 'en', text }] };
		};
		const first = await load(one('Quillwort'), 'a');
		await expect(find('quillwort')).rejects.toMatchObject({ outage: 'none' });
		await publish(first);
		expect(await find('quillwort')).toMatchObject({ release: first, total: 1, hits: [{ twin: false }] });

		// In the preview only: neither found nor counted as another one of the same name.
		const second = await load(one('Quillwort Major'), 'b');
		expect((await find('major')).total).toBe(0);
		expect(await find('quillwort')).toMatchObject({ total: 1, hits: [{ twin: false }] });

		await publish(second);
		expect(await find('quillwort')).toMatchObject({ release: second, total: 1 });
		expect(cache.current).toMatchObject({ release: second });
		await as(db, 'space_operator');
		await withdrawRelease(db, second, 'test');
		await expect(find('quillwort')).rejects.toMatchObject({ outage: 'withdrawn' });
		// Not even remembered.
		expect(cache.current).toBeUndefined();
	});

	it('never finds a withheld text', async () => {
		const f = fixture();
		withStates(f);
		f.datasets['localization/en']![1]!.text = '[TEMP] int_lamp';
		const result = await withPackage(f, (root) => importPackage(root));
		expect(result.projection!.textStates).not.toEqual([]);
		await as(db, 'space_importer');
		await publish((await loadRelease(db, result)).release);
		const search = await openSearch();
		expect((await search.find(ALL)).total).toBeGreaterThan(0);
		for (const locale of LOCALES)
			for (const text of ['int_lamp', 'temp', '[', '_'])
				expect((await search.find({ ...ALL, text, locale })).total, text).toBe(0);
		for (const text of ['int_lmap', 'itn_lamp', '[tepm] int']) expect(await search.near({ ...ALL, text }), text).toEqual([]);
		for (const { ref } of (await search.find({ ...ALL, limit: 1000 })).hits)
			expect(result.projection!.entities.some((e) => e.type === ref.type && e.id === ref.id)).toBe(true);
	});

	it('uses the labels of the release it answers from', async () => {
		const before = invented(7, 160);
		// The same categories under other numbers.
		const moved = (n: number) => (n % 6) + 1;
		const after: WebProjection = {
			...before,
			entities: before.entities.map((e) =>
				e.type === 'item'
					? {
							...e,
							classification: e.classification.map((c) =>
								c.label.state === 'resolved' ? { ...c, label: { ...c.label, label: moved(c.label.label) } } : c
							)
						}
					: e
			),
			labels: before.labels.map((l) => ({ ...l, label: moved(l.label) }))
		};
		const old = await load(before, 'a');
		const present = await load(after, 'b');
		await publish(old);
		const query: NameQuery = { ...ALL, types: ['item'], categories: ['rarity:common'] };
		const expected = await createNameSearch(after).find(query);
		expect(expected.total).toBeGreaterThan(0);

		let asked = 0;
		const reader = createStoreReader(async () =>
			visitor(db, async (sql) => {
				// After the question for the categories, before the one for the names.
				if (sql.includes('best as') && ++asked === 1) await publish(present);
			})
		);
		const found = await reader.read(async ({ search }) => ({ release: search.release, ...(await search.find(query)) }));
		await reader.close();
		expect(found).toEqual({ release: present, ...expected });
		expect(asked).toBe(2);
	});
});
