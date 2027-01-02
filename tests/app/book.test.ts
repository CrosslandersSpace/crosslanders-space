import { describe, expect, it } from 'vitest';
import { bookOf, namesOf, thingsIn, type BookRow } from '../../src/lib/book/make.ts';
import { paysFor } from '../../src/lib/book/pays.ts';
import { bookWords } from '../../src/lib/book/words.ts';
import { BOOK_KINDS, bookProblems, DOES, GROUPS_OF, PARTS, SECTIONS_OF, type BookClass, type BookSource } from '../../src/lib/contracts/book.ts';
import { markIn, markOf, slotMark } from '../../src/client/book-marks.ts';
import type { Acquisition, Slot, WebCollection, WebEntity, WebItem } from '../../src/lib/contracts/web.ts';
import { NAME_GAP } from '../../src/lib/contracts/name-gap.ts';
import { dataElement } from '../../src/lib/json.ts';
import { publishedOf } from '../../src/lib/contracts/articles.ts';
import { sampleArticles } from '../../src/lib/server/editorial/sample.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { readBookList } from '../../src/lib/server/book.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import { viewName } from '../../src/lib/server/page-address.ts';
import { filesOf, openFiles, type FileName } from '../../src/lib/test-site/files.ts';
import { filesFor } from '../../src/lib/test-site/needed.ts';
import type { Compact } from '../../src/lib/test-site/compact.ts';
import type { PartRow } from '../../src/lib/test-site/parts.ts';

const source = (items: BookClass[], more: Partial<BookSource> = {}): BookSource => ({ items, faces: {}, tiles: {}, ...more });
const chair: BookClass = { id: '2', kind: 'decor', in: [['seats']], where: ['home'] };

describe('the file of the classes', () => {
	it('is fine with the words of the lists', () => {
		expect(bookProblems(source([chair, { id: '3', kind: 'decor', in: [['lights'], ['walls', 'signs']], does: ['light'], limit: 'bears', style: 'homey', size: 'small', rank: 1, of: '2', rarity: 2 }, { id: '4', kind: 'fashion', in: [['tops', 'shirts'], ['gliders']], style: 'comfy', rarity: 6 }], { faces: { seats: '2', homey: '3', gliders: '4', comfy: '4' }, tiles: { decor: [{ file: 'a-1.webp', high: 50, left: 0, low: -3 }] } }))).toEqual([]);
	});
	it.each([
		['an unknown kind', { id: '3', kind: 'boats' }],
		['recipes, which are not sorted by hand', { id: '3', kind: 'recipes' }],
		['a decoration without a section', { id: '3', kind: 'decor' }],
		['a section for what is no decoration', { id: '3', kind: 'music', in: [['seats']] }],
		['a material without a section', { id: '3', kind: 'materials' }],
		['money in a section', { id: '3', kind: 'currencies', in: [['raw']] }],
		['a line that is no ID', { id: '3', kind: 'tools', line: 'axe' }],
		['a section without its part', { id: '3', kind: 'decor', in: [['walls']] }],
		['a part of another section', { id: '3', kind: 'decor', in: [['walls', 'food']] }],
		['clothes without a section', { id: '3', kind: 'fashion' }],
		['clothes in a section of the decorations', { id: '3', kind: 'fashion', in: [['seats']] }],
		['clothes in a style of the decorations', { id: '3', kind: 'fashion', in: [['gliders']], style: 'homey' }],
		['a limit that is none', { id: '3', kind: 'decor', in: [['seats']], limit: 'monday' }],
		['a place that is none', { id: '3', kind: 'decor', in: [['seats']], where: ['moon'] }],
		['the same thing twice', { id: '2', kind: 'fashion', in: [['gliders']] }],
		['something that is no ID', { id: '../3', kind: 'fashion' }]
	])('is refused with %s', (_, wrong) => {
		expect(bookProblems(source([chair, wrong as unknown as BookClass]))).toEqual([`item ${wrong.id}`]);
	});
	it('takes the sections of the smaller kinds, and shows the dyes on things that are there', () => {
		const items: BookClass[] = [chair, { id: '3', kind: 'materials', in: [['raw']], line: '3' }, { id: '4', kind: 'quests', in: [['residents']], who: '8' }, { id: '5', kind: 'dyes', in: [['rooms', 'wallpaper']] }, { id: '6', kind: 'currencies' }];
		expect(bookProblems(source(items, { samples: { things: ['2'], 'rooms.wallpaper': ['2'] } }))).toEqual([]);
		expect(bookProblems(source(items, { samples: { things: ['9'], 'rooms.roofs': ['2'], seats: ['2'] } }))).toEqual(['samples things', 'samples rooms.roofs', 'samples seats']);
	});
	it('is refused with a face or a picture that is not there', () => {
		expect(bookProblems(source([chair, { id: '3', kind: 'tools' }], { upgrades: [{ tool: '3', grades: [{ use: 0 }, { use: 5 }], lines: [['3']] }, { tool: '2', grades: [{ use: 0 }], lines: [] }, { tool: '3', grades: [{ use: -1 }], lines: [] }], makings: { 3: 'never', 9: 'each' } }))).toEqual(['upgrade 2', 'upgrade 3', 'making 9']);
		expect(bookProblems(source([chair], { faces: { seats: '9', tops: '2' }, tiles: { decor: [{ file: '../a.webp', high: 1, left: 1, low: 1 }] } }))).toEqual(['face seats', 'face tops', 'tile decor']);
	});
});

const thing = sample.entities.find((e): e is WebItem => e.type === 'item' && e.id === '2')!;
const costs = (id: string, amount: number): Slot[] => [{ kind: 'target', target: { state: 'resolved', ref: { type: 'item', id } }, conditional: false, tags: null, quantity: { state: 'given', value: amount } } as Slot];
const offer = (over: Partial<Acquisition>): Acquisition => ({ ...thing.acquisition[0]!, method: 'buy', gives: undefined, anyShop: undefined, noShopOfKind: undefined, costs: costs('1', 5), ...over }) as Acquisition;
const item = (id: string, acquisition: Acquisition[]): WebItem => ({ ...thing, id, acquisition });

describe('the rows of the book', () => {
	it('have no stand-in as what a tool is made of, and name the price of a better tool as that', () => {
		const tool = (id: string): BookClass => ({ id, kind: 'tools' });
		const craft = (id: string, n: number) => item(id, [offer({ method: 'craft', costs: costs('1', n) })]);
		const { rows } = bookOf([craft('2', 1), craft('3', 2), craft('4', 3), craft('5', 4)], source(['2', '3', '4', '5'].map(tool), { upgrades: [{ tool: '2', grades: [{ use: 0 }, { id: '3', use: 5 }], lines: [['4']] }], makings: { 2: 'never', 5: 'each' } }));
		expect(rows.map((r) => [r.id, r.craft?.costs[0]?.amount, r.better, r.other])).toEqual([['2', undefined, undefined, undefined], ['3', 2, true, undefined], ['4', 3, true, undefined], ['5', undefined, undefined, ['make']]]);
		expect(rows.flatMap((r) => r.also ?? [])).toEqual([]);
	});
	it('say what a thing costs, what its recipe costs, and that there are other prices', () => {
		const made = bookOf([item('2', [offer({}), offer({ costs: costs('1', 7) }), offer({ gives: 'recipe', costs: costs('1', 20) }), offer({ method: 'craft', costs: costs('3', 2) })])], source([chair]));
		expect(made.rows[0]).toMatchObject({ buy: { costs: [{ id: '1', amount: 5 }], others: true }, learn: { costs: [{ id: '1', amount: 20 }] }, craft: { costs: [{ id: '3', amount: 2 }] } });
		expect([...thingsIn(made)].sort()).toEqual(['1', '2', '3']);
	});
	it('leave out a price that cannot be said in full, and never guess an amount', () => {
		const open = [...costs('1', 5), { ...costs('3', 1)[0]!, quantity: { state: 'not_given' } } as unknown as Slot];
		expect(bookOf([item('2', [offer({ costs: open })])], source([chair])).rows[0]).not.toHaveProperty('buy');
	});
	it('say that one can buy or make a thing whose price is not known, and what else it is paid with', () => {
		const [open, two] = bookOf([item('2', [offer({ costs: null }), offer({ method: 'craft', costs: null })]), item('3', [offer({}), offer({ costs: costs('4', 1) }), offer({ gives: 'recipe', costs: costs('5', 1) }), offer({ gives: 'recipe', costs: costs('7', 1) }), offer({ method: 'craft', costs: costs('6', 1) })])], source([chair, { ...chair, id: '3' }])).rows;
		expect(open!.other).toEqual(['shop', 'make']);
		// A coupon that buys only the recipe is asked for by the recipe.
		expect(two).toMatchObject({ also: ['4'], learnAlso: ['7'] });
		expect([paysFor(two!), paysFor(two!, true)]).toEqual([['1', '6', '4'], ['5', '6', '7']]);
	});
	it('say where somebody saw it on sale, what makes it, and what opens it there', () => {
		const to = (type: 'character' | 'item' | 'progression' | 'quest', id: string) => ({ state: 'resolved' as const, ref: { type, id } });
		const sold: WebItem = {
			...item('2', []),
			offeredIn: [
				{ kind: 'shop', at: to('character', '3'), opening: { by: 'friend', level: 9, with: to('character', '3') } },
				{ kind: 'shop', at: to('character', '3'), opening: { by: 'friend', level: 5, with: to('character', '3') } },
				{ kind: 'shop', at: to('character', '7'), turns: true },
				{ kind: 'shop', at: { state: 'unavailable' }, machine: true, quest: to('quest', '11'), once: true },
				{ kind: 'bench', at: to('item', '4'), opening: { by: 'friend', level: 3, with: { state: 'unavailable' } } }
			],
			atLevels: [{ how: 'given', of: to('progression', '8'), level: 7, quantity: 1 }, { how: 'unlocked', of: to('progression', '9'), home: true, level: 2, quantity: null }],
			seenInGame: ['3', '6'].map((id) => ({ what: 'sold_here' as const, of: to('character', id), answers: [{ value: true, inFiles: null, state: 'confirmed_observation' as const, reported: { year: 2026, month: 1, day: 5 } }] }))
		};
		const made = bookOf([sold], source([chair]));
		expect(made.rows[0]).toMatchObject({
			// The picture adds only the one that was not read there.
			shops: [{ who: '3', opening: { friend: 5, who: '3' } }, { who: '7', turns: true }, { machine: true, quest: '11', once: true }, { who: '6' }],
			// Whose friendship it is stays open, so the level says nothing.
			benches: [{ thing: '4', opening: 'other' }],
			levels: [{ level: 2, home: true }, { level: 7, gives: true, of: '8' }]
		});
		const text = (type: 'character' | 'item' | 'progression' | 'quest', id: string) => ({ ref: { type, id }, field: 'name' as const, part: null, locale: 'ja' as const, text: `${type}${id}` }) as unknown as Parameters<typeof namesOf>[2]['texts'][number];
		const names = namesOf(made, 'ja', { texts: [text('character', '3'), text('character', '5'), text('item', '4'), text('progression', '8'), text('quest', '11'), text('quest', '12')], labels: [] });
		expect(names).toMatchObject({ people: { 3: ['character3'] }, items: { 4: ['item4'] }, levels: { 8: ['progression8'] }, quests: { 11: ['quest11'] } });
		expect(names.quests).not.toHaveProperty('12');
		expect(names.people).not.toHaveProperty('5');
	});
	it('have only what is in the release', () => {
		const made = bookOf([item('2', [])], source([chair, { ...chair, id: '77' }], { faces: { seats: '77', tables: '2' } }));
		expect([made.rows.map((r) => r.id), made.faces]).toEqual([['2'], { tables: '2' }]);
	});
	it('call the first one of the release the first of those that are the same', () => {
		const items = ['3', '4'].map((id): BookClass => ({ ...chair, id, of: '2' }));
		expect(bookOf([item('3', []), item('4', [])], source([{ ...chair, of: '2' }, ...items])).rows.map((r) => r.of)).toEqual(['3', '3']);
	});
	it('stand by rank first, and rare things by how rare they are', () => {
		const label = (id: string, number: number) => ({ ...item(id, []), classification: [{ kind: 'rarity', label: { state: 'resolved', label: number } }] }) as WebEntity;
		const made = bookOf([label('2', 8), label('3', 5)], source([{ ...chair, rank: 4, rarity: 1 }, { ...chair, id: '3', rank: 0, rarity: 3 }]));
		expect([made.rows.map((r) => r.id), made.grades]).toEqual([['3', '2'], [8, 5]]);
		expect(made.rows[0]).not.toHaveProperty('rank');
		// Common is the first step and has no star; what the data does not grade says nothing.
		expect(made.rows.map((r) => r.stars)).toEqual([2, 0]);
		expect(bookOf([item('2', [])], source([chair])).rows[0]).not.toHaveProperty('stars');
	});
	it('have every word of the game once, and a festival is called by its set', () => {
		const label = (kind: WebItem['classification'][number]['kind'], number: number) => ({ kind, label: { state: 'resolved' as const, label: number } });
		const bear = { ...item('2', []), classification: [label('series', 9), label('shown_term', 7), label('decor_utility', 8), label('season', 7), label('tier', 6)] };
		const made = bookOf([bear, { ...item('3', []), classification: [] }], source([{ ...chair, limit: 'bears' }, { ...chair, id: '3', limit: 'winter' }]));
		expect(made.rows[0]).toMatchObject({ limit: 'bears', set: 9, tags: [7, 8] });
		expect(made.rows[1]).not.toHaveProperty('tags');
		expect(made.festivals).toEqual({ bears: 9 });
		expect(Object.keys(namesOf(made, 'ja', { texts: [], labels: [6, 7, 8, 9].map((n) => ({ label: n, locale: 'ja' as const, text: `語${n}` })) }).labels)).toEqual(['7', '8', '9']);
	});
	it('take names in the language of the reader, and say the language of the others', () => {
		const made = bookOf([item('2', [])], source([chair]));
		const text = (locale: 'ja' | 'en') => ({ ref: { type: 'item' as const, id: '2' }, part: null, field: 'name' as const, locale, text: 'Chair' });
		// Of a bundle of so many coins only the game knows how many.
		expect(namesOf(made, 'ja', { texts: [{ ...text('ja'), text: `Coins: ${NAME_GAP.ja}` }], labels: [] }).items).toEqual({ 2: ['Coins'] });
		expect(namesOf(made, 'ja', { texts: [text('en')], labels: [] }).items).toEqual({ 2: ['Chair', 'en'] });
		expect(namesOf(made, 'ja', { texts: [text('ja')], labels: [] }).items).toEqual({ 2: ['Chair'] });
	});
});

describe('the words of the book', () => {
	it.each(['ja', 'en', 'de'] as const)('name every kind, section and part in %s', (locale) => {
		const { words, lang } = bookWords(locale);
		expect(lang).toBe(locale === 'ja' ? 'ja' : 'en');
		for (const kind of BOOK_KINDS) expect(words.kinds[kind]).toBeTruthy();
		for (const section of Object.values(SECTIONS_OF).flat()) expect(words.sections[section]).toBeTruthy();
		for (const [kind, groups] of Object.entries(GROUPS_OF)) for (const g of groups) expect(words.groups[`${kind}.${g}`], `${kind}.${g}`).toBeTruthy();
		for (const [section, parts] of Object.entries(PARTS)) for (const p of parts) expect(words.parts[`${section}.${p}`], `${section}.${p}`).toBeTruthy();
		for (const does of DOES) expect(words.doing[does]).toBeTruthy();
	});
	it('ask for the same values in both languages', () => {
		const values = (words: object) => Object.entries(words).flatMap(([key, text]) => (typeof text === 'string' ? [[key, [...text.matchAll(/\{\w\}/g)].map(String).sort()]] : []));
		expect(values(bookWords('en').words)).toEqual(values(bookWords('ja').words));
	});
});

describe('the library in the book', () => {
	const to = (type: 'item' | 'collection', id: string) => ({ state: 'resolved' as const, ref: { type, id } });
	const collection = (id: string, kind: WebCollection['kind'], more: Partial<WebCollection>): WebCollection => ({ type: 'collection', id, kind, categories: null, groups: null, members: null, items: null, rewards: null, grantCondition: 'not_given', ...more });
	const entities: WebEntity[] = [
		...['2', '3', '4'].map((id) => item(id, [])),
		collection('90', 'category', { members: [to('collection', '91')] }),
		collection('91', 'group', { members: [to('collection', '92'), { state: 'unresolved' }] }),
		collection('92', 'set', { items: [to('item', '2'), to('item', '2'), to('item', '3'), { state: 'unresolved' }], rewards: [{ target: to('item', '4'), quantity: { state: 'given', value: 2 } }, { target: { state: 'unresolved' }, quantity: { state: 'not_given' } }] as WebCollection['rewards'] })
	];
	const classes: BookClass[] = [{ id: '2', kind: 'finds', rarity: 2 }, { id: '3', kind: 'gifts', in: [['friends']] }];
	const library = { shelves: ['90'], grades: { 92: [0, 6, null, null] } };
	const made = bookOf(entities, source(classes, { library }));
	it('has its sets with a place for each grade, and says what a set gives', () => {
		expect(made.library).toEqual([{ id: '90', groups: [{ id: '91', sets: [{ id: '92', slots: [['2', 0], ['2', 6], ['3']], gets: [{ id: '4', amount: 2 }] }] }] }]);
		expect(made.rows[0]).toMatchObject({ grades: [0, 6] });
		expect(made.rows[0]).not.toHaveProperty('stars');
		expect([...thingsIn(made)].sort()).toEqual(['2', '3', '4']);
	});
	it('brings the names of its sets', () => {
		const texts = [{ ref: { type: 'collection' as const, id: '92' }, part: null, field: 'name' as const, locale: 'ja' as const, text: 'Set' }];
		expect(namesOf(made, 'ja', { texts, labels: [] }).places).toEqual({ 92: ['Set'] });
	});
	it('is refused if its grades are not those of the sets', () => {
		expect(() => bookOf(entities, source(classes, { library: { shelves: ['90'], grades: { 92: [0] } } }))).toThrow('92');
		expect(bookProblems(source(classes, { library: { shelves: ['x'], grades: { 92: [7] } } }))).toEqual(['library', 'library set 92']);
	});
	it('notes each grade for itself, and a gift where the list of gifts notes it', () => {
		const [find, gift] = made.rows as [BookRow, BookRow];
		expect(slotMark(['2', 6], find)).toMatchObject({ ref: { id: '2' }, axis: 'givenLunker' });
		expect(slotMark(['3'], gift)).toEqual(markOf(gift));
		// The first page has them in a short form.
		expect([markIn('finds', '2.6'), markIn('finds', '3.g')]).toEqual([slotMark(['2', 6], find), markOf(gift)]);
	});
});

describe('the book on the test site', () => {
	const open = async (book?: BookSource) => {
		const made = await filesOf(sample, sampleArticles.flatMap((a) => publishedOf(a) ?? []), undefined, undefined, book);
		return { names: [...made.files.keys()], site: openFiles(async (name) => made.files.get(name) as Compact, async (number) => made.parts[number] as PartRow[], book !== undefined) };
	};
	it('is not there without its file', async () => {
		const { names, site } = await open();
		expect([site.book, names.filter((n) => n.startsWith('book'))]).toEqual([null, []]);
	});
	it('gives a list only its own things, with their names', async () => {
		const { site } = await open(source([chair, { id: '1', kind: 'currencies' }]));
		const book = await site.book!('en');
		expect((await readBookList(book, sampleAssets, 'currencies')).rows.map((r) => r.id)).toEqual(['1']);
		const all = await readBookList(book, sampleAssets, 'all');
		expect(all.rows.map((r) => r.id)).toEqual(['2', '1']);
		expect(all.names.items['2']![0]).toBe(sample.texts.find((t) => t.ref.type === 'item' && t.ref.id === '2' && t.field === 'name' && t.part === null && t.locale === 'en')!.text);
	});
	it('asks for its files with the page, and each page of it has the rules of the book', () => {
		const files = (path: string): FileName[] => filesFor(new URL(path, 'http://localhost'), []);
		expect(files('/ja/book')).toContain('book');
		expect(files('/ja/book/decor')).toEqual(expect.arrayContaining(['book', 'book-ja', 'assets-pictures']));
		expect(files('/ja/items')).not.toContain('book');
		// The page of one thing needs what the list does, and all about the thing.
		expect(files('/ja/book/decor/2')).toEqual(expect.arrayContaining([...files('/ja/book/decor'), ...files('/ja/items/2').filter((f) => f.startsWith('item'))]));
		expect(files('/ja/book/whole/2')).toEqual(expect.arrayContaining(files('/ja/book/decor/2')));
		expect([files('/ja/book/dyes'), files('/ja/book/music')]).toEqual([expect.arrayContaining(['assets-dyes']), expect.arrayContaining(['assets-songs'])]);
		for (const route of ['/[locale]/book', '/[locale]/book/[kind]/[[id]]', '/[locale]/book/look/[id]', '/[locale]/book/whole/[id]']) expect(viewName({ route, params: { locale: 'ja' }, url: new URL('http://localhost/ja/book') })).toBe('book');
	});
	it('puts data into a page that nothing in it can end', () => {
		expect(dataElement('a', { x: '</script><b>' }).match(/<\/script>/g)).toHaveLength(1);
	});
});
