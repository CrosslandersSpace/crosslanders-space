import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assetPath, NO_ASSETS, type AssetIndex } from '../../src/lib/contracts/assets.ts';
import { conceal } from '../../src/lib/contracts/conceal.ts';
import { dialoguePath, entityPath } from '../../src/lib/contracts/links.ts';
import { LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import type { LabelRow, WebProjection } from '../../src/lib/contracts/web.ts';
import { publishedOf } from '../../src/lib/contracts/articles.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import { sampleArticles } from '../../src/lib/server/editorial/sample.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { sampleReader, type Reader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { compact, whole, type Compact } from '../../src/lib/test-site/compact.ts';
import { filesOf, openFiles, type FileName } from '../../src/lib/test-site/files.ts';
import { filesFor } from '../../src/lib/test-site/needed.ts';
import { isLater } from '../../src/lib/test-site/names.ts';
import type { PartRow } from '../../src/lib/test-site/parts.ts';
import { patiently, PAUSES, Refused, unlessRefused } from '../../src/test-site/again.ts';
import { TEST_WORDS } from '../../src/lib/test-site/words.ts';
import { filterQuery, WAYS, type Way } from '../../src/lib/filters.ts';
import { OPENINGS } from '../../src/lib/quest-address.ts';
import { hasOther } from '../../src/lib/test-site/guide.ts';
import { withShortNames } from '../../tools/test-site/build.ts';
import { internalWords, leaksIn } from '../../tools/test-site/leaks.ts';
import { deploy, goBack, passedIn, type Cloud, type Passed } from '../../tools/test-site/passed.ts';
import { openPage } from '../fixtures/pages.ts';
import { reading } from '../fixtures/reading.ts';

/** As a browser gets them: through the text of the file. */
const opened = async (projection: WebProjection, asked: FileName[] = []) => {
	const made = await filesOf(projection, sampleArticles.flatMap((a) => publishedOf(a) ?? []));
	const files = new Map([...made.files].map(([name, content]) => [name, JSON.stringify(content)]));
	const parts = made.parts.map((rows) => JSON.stringify(rows));
	return openFiles(
		async (name) => {
			asked.push(name);
			return JSON.parse(files.get(name)!) as Compact;
		},
		async (number) => JSON.parse(parts[number]!) as PartRow[]
	);
};

/** The parts of a page know the one they are in, which would go round in circles. */
const markup = (body: object) => JSON.stringify(body, (key, value) => (key === 'parent' ? undefined : value));

describe('asking again', () => {
	const none = PAUSES.map(() => 0);
	const failing = (times: number, error: Error) => {
		let asked = 0;
		return { task: async () => (asked++ < times ? Promise.reject(error) : 'came'), asked: () => asked };
	};

	it('goes on for about 20 seconds when no answer comes', async () => {
		expect(PAUSES.reduce((a, b) => a + b)).toBe(20_000);
		let dropped = 0;
		expect(await patiently(failing(PAUSES.length, new TypeError()).task, () => dropped++, none)).toBe('came');
		expect(dropped).toBe(PAUSES.length);
		await expect(patiently(failing(Infinity, new TypeError('cut')).task, undefined, none)).rejects.toThrow('cut');
	});
	it('takes a wrong answer as an answer', async () => {
		const { task, asked } = failing(1, new Error('not there'));
		await expect(patiently(task, undefined, none)).rejects.toThrow('not there');
		expect(asked()).toBe(1);
	});
	it('says that the browser refuses only when the script itself comes', async () => {
		const fine = async () => {};
		expect(await unlessRefused(failing(2, new TypeError()).task, fine)).toBe('came');
		await expect(unlessRefused(failing(Infinity, new TypeError()).task, fine)).rejects.toThrow(Refused);
		await expect(unlessRefused(failing(1, new DOMException('no', 'SecurityError')).task, fine)).rejects.toThrow(Refused);
		let told = 0;
		await unlessRefused(failing(2, new TypeError()).task, fine, undefined, () => void told++);
		expect(told).toBe(2);
		// Nothing comes at all: that is the connection.
		await expect(unlessRefused(failing(Infinity, new TypeError()).task, () => Promise.reject(new TypeError('cut')))).rejects.toThrow('cut');
	});
});

describe('the compact form', () => {
	it.each([[null], ['a'], [[]], [{}], [{ a: [1, 1, '1', null, true, { a: [1] }], b: { a: [1] }, c: [[], {}, ''] }], [[{ a: 1, b: 2 }, { b: 2, a: 1 }, { a: 1 }]]])('gives back %j', (value) => {
		expect(whole(JSON.parse(JSON.stringify(compact(value))) as Compact)).toEqual(value);
	});
});

/** Pages do not say how large a picture is. */
const withoutSize = ({ pictures }: AssetIndex) => Object.fromEntries(Object.entries(pictures).map(([key, lines]) => [key, lines.map((line) => ({ ...line, bytes: undefined }))]));

describe('the names of the files of models and pictures', () => {
	it('are short, the same in the index and beside the site, and never the same for two', () => {
		const [a, b] = ['a1', 'b2'].map((two) => two.repeat(32));
		const index = { ...NO_ASSETS, pictures: { 'item|1': [{ about: { type: 'item' as const, id: '1' }, use: 'picture' as const, file: a!, media: 'image/webp' as const, width: 160, height: 160 }] } };
		const files = [{ from: `x/${a}.webp`, to: `a1/${a}.webp` }, { from: `x/${b}.glb`, to: `b2/${b}.glb` }];
		const short = withShortNames({ index, files });
		expect(short.files).toEqual([{ from: `x/${a}.webp`, to: `a1/${'a1'.repeat(8)}.webp` }, { from: `x/${b}.glb`, to: `b2/${'b2'.repeat(8)}.glb` }]);
		expect(assetPath(short.index.pictures['item|1']![0]!)).toBe(`/assets/${short.files[0]!.to}`);
		const alike = a!.slice(0, 32) + '0'.repeat(32);
		expect(() => withShortNames({ index, files: [...files, { from: 'y', to: `a1/${alike}.webp` }] })).toThrow('short name');
	});
});

describe('the files of a release', () => {
	const addresses = (projection: WebProjection, locale: Locale) => [
		...VIEWS.filter((v) => v.entityId !== 'required').map((v) => `/${locale}/${v.path}${v.id === 'I04V' ? '?for=boards' : ''}`),
		`/${locale}/search?q=a`,
		...['help?list=controls', 'help?list=settings', 'explore?list=signs', 'social?list=chat_expressions', 'activities?list=events'].map((list) => `/${locale}/guide/${list}`),
		...projection.entities.flatMap((e) => entityPath({ type: e.type, id: e.id }, locale, e.type === 'quest' && e.errandGroup !== null) ?? []),
		...projection.dialogues.map((d) => dialoguePath(d.quest, locale))
	];
	const memory = (projection: WebProjection): Reader => {
		const source = createMemorySource(projection);
		return { read: (use) => use(source), close: async () => {} };
	};

	it.each([
		['the sample', sample, sampleReader],
		['another release', reading, memory(reading)]
	] as const)('give the same pages as %s itself, in every language', { timeout: 120_000 }, async (_, projection, direct) => {
		const files = await opened(projection as WebProjection);
		for (const locale of LOCALES)
			for (const address of addresses(projection as WebProjection, locale)) {
				const [a, b] = [await openPage(address, files.reader(locale), files.articles, sampleAssets), await openPage(address, direct, files.articles, sampleAssets)];
				expect([a.status, a.title, markup(a.body)], address).toEqual([b.status, b.title, markup(b.body)]);
			}
	});

	it('have nothing of a name that is withheld, nor a text of something that is not there', async () => {
		const copy = structuredClone(sample);
		const held = copy.entities.find((e) => !e.nameWithheld)!;
		copy.texts.push({ ref: { type: 'item', id: '987654321' }, part: null, field: 'name', locale: 'en', text: 'Of nothing at all' });
		copy.entities.push({ ...held, id: '987654322', state: 'unavailable' } as unknown as typeof held);
		const [entity] = conceal({ e: [copy.entities.at(-1)!] }).e;
		const records = whole<{ entities: typeof copy.entities }>((await filesOf(copy, [])).files.get('records') as Compact);
		expect(records.entities.at(-1)).toEqual(entity);
		expect(JSON.stringify(await filesOf(copy, []).then(({ files, parts }) => [[...files], parts]))).not.toContain('Of nothing at all');
	});

	it('have a label in the first language that has it, and in English too if a list can be narrowed by it', async () => {
		const { files } = await filesOf(sample, []);
		const languages = (file: FileName, label: number) => whole<{ labels: LabelRow[] }>(files.get(file) as Compact).labels.flatMap((l) => (l.label === label ? l.locale : []));
		const [tag, sign] = [2, 66];
		expect(languages('texts-ja', tag)).toEqual(['ja', 'en']);
		expect(languages('texts-en', tag)).toEqual(['en']);
		// It has no Japanese text.
		for (const locale of ['ja', 'de'] as const) expect(languages(`texts-${locale}`, sign)).toEqual(['en']);
	});

	it('have the articles as they are, but not on what of the game their words rest: the build has compared that, and only the English files could', async () => {
		const published = sampleArticles.flatMap((x) => publishedOf(x) ?? []);
		const found = (await opened(sample).then((site) => Promise.all([...new Set(published.map((x) => x.view))].map((view) => site.articles.articles(view))))).flat();
		expect(found.length).toBe(published.length);
		const plain = (all: unknown) => JSON.parse(JSON.stringify(all, (key, value) => (key === 'rests' ? undefined : value))) as { id: string }[];
		const inOrder = (all: unknown) => plain(all).sort((x, y) => (x.id < y.id ? -1 : 1));
		expect(inOrder(found)).toEqual(inOrder(published));
		expect(JSON.stringify(published)).toMatch(/"rests":\[\{"fact"/);
		expect(JSON.stringify(found)).not.toMatch(/"rests":\[[^\]]/);
	});

	/** A search for one letter needs all names of its kind. */
	it('open for a first visit only what the page is made from, which its address has asked for ahead', { timeout: 120_000 }, async () => {
		const projection = reading as WebProjection;
		for (const address of addresses(projection, 'ja').filter((a) => !/\?q=|songs/.test(a))) {
			const asked: FileName[] = [];
			await openPage(address, (await opened(projection, asked)).reader('ja'), undefined, sampleAssets);
			expect(asked.filter((name) => ['records', 'texts-ja'].includes(name) || name.startsWith('names')), address).toEqual([]);
			// Quests that a level lists and that are of no friendship are asked for by the page of the person itself. So is the thing that a recipe makes.
			const ahead = filesFor(new URL(address, 'https://x'), ['ja']);
			if (/\/guide\/|\/items/.test(address)) expect(asked.filter((name) => !ahead.includes(name) && !name.startsWith('assets-') && !(address.includes('/people/') && name.startsWith('quests-')) && !(address.includes('/crafting/') && name.startsWith('items-'))), address).toEqual([]);
		}
	});

	it('answer what names a thing, and a search for one letter, without the whole release', { timeout: 120_000 }, async () => {
		const projection = reading as WebProjection;
		const named = (type: string) => projection.texts.find((t) => t.ref.type === type && t.field === 'name' && t.part === null && t.locale === 'en')!.text;
const lists: [path: string, list: string | null, ways: readonly Way[]][] = [
			['crafting', null, WAYS.recipes], ['people', null, WAYS.people], ['tasks', null, WAYS.errands], ['economy', null, WAYS.shops], ['economy', 'goods', WAYS.goods],
			['living', 'buildings', WAYS.buildings], ['guild', 'offerings', WAYS.offerings], ['activities', 'tournaments', WAYS.tournaments]
		];
		const things = lists.flatMap(([path, list, ways]) => ways.flatMap((way) => [named('item'), named('character'), 'lampp'].map((text) => `/en/guide/${path}${filterQuery(list, { text, way, marks: [] })}`)));
		const quests = (['goal', 'goal_condition', 'unlock'] as const).flatMap((way) => [named('item'), named('character')].map((text) => `/en/guide/quests?q=${encodeURIComponent(text)}&by=${way}`));
		const currencies = (await memory(projection).read((source) => source.shopOutline())).flatMap((s) => s.currencies.flatMap((c) => (c.state === 'resolved' ? `/en/guide/economy?list=${c.ref.id}` : [])));
		expect(currencies.length).toBeGreaterThan(0);
		for (const address of new Set([...things, ...quests, ...currencies, `/en/guide/quests${OPENINGS}`, '/en/guide/quests?q=a'])) {
			const asked: FileName[] = [];
			const [a, b] = [await openPage(address, (await opened(projection, asked)).reader('en')), await openPage(address, memory(projection))];
			expect([a.status, markup(a.body)], address).toEqual([b.status, markup(b.body)]);
			expect(asked.filter((name) => ['records', 'texts-en', 'names-item', 'names-other'].includes(name)), address).toEqual([]);
		}
	});

	it('give the same pages of the guide when a part is out of reach', { timeout: 120_000 }, async () => {
		const { files } = await filesOf(reading as WebProjection, []);
		const cut = openFiles(async (name) => (hasOther(name) ? Promise.reject(new Error('no network')) : files.get(name)!), async () => []);
		for (const address of addresses(reading as WebProjection, 'ja').filter((a) => a.includes('/guide/'))) {
			const [a, b] = [await openPage(address, cut.reader('ja')), await openPage(address, memory(reading as WebProjection))];
			expect([a.status, markup(a.body)], address).toEqual([b.status, markup(b.body)]);
		}
	});

	it('can make a search ready before anybody searches', async () => {
		const asked: FileName[] = [];
		const files = await opened(sample, asked);
		await files.prepare('ja');
		expect(asked.splice(0).sort()).toEqual(['search', 'seen-ja']);
		await openPage('/ja/search?q=lamp', files.reader('ja'));
		expect(asked).toEqual(['release']);
	});

	it('answer a search also when the parts are out of reach', async () => {
		const { files } = await filesOf(sample, []);
		const cut = openFiles(async (name) => files.get(name)!, async () => Promise.reject(new Error('no network')));
		const { text } = sample.texts.find((t) => t.ref.type === 'item' && t.field === 'name' && t.part === null && t.locale === 'en')!;
		const query = { text, types: ['item'], categories: [], method: null, locale: 'en', offset: 0, limit: 50 } as const;
		const found = await cut.reader('en').read((source) => source.search.find({ ...query, types: [...query.types], categories: [] }));
		expect(found.total).toBeGreaterThan(0);
		expect(found).toEqual(await (await opened(sample)).reader('en').read((source) => source.search.find({ ...query, types: [...query.types], categories: [] })));
	});

	it('have the index of the models too', async () => {
		const index = await sampleAssets.index();
		const { files } = await filesOf(sample, [], index);
		expect(await openFiles(async (name) => files.get(name)!, async () => []).assets.index()).toEqual({ ...index, pictures: withoutSize(index) });
		// The page that starts the site knows what any address asks for.
		for (const address of addresses(reading as WebProjection, 'ja')) expect(filesFor(new URL(address, 'https://x'), ['ja']).filter(isLater), address).toEqual([]);
	});

	it('show an item also when its own file is out of reach, and one that is not there has no page', async () => {
		const { files } = await filesOf(sample, []);
		const asked: string[] = [];
		const cut = openFiles(async (name) => {
			asked.push(name);
			return name.startsWith('items-') ? Promise.reject(new Error('no network')) : files.get(name)!;
		}, async () => []);
		const [a, b] = [await openPage('/ja/items/1', cut.reader('ja')), await openPage('/ja/items/1', (await opened(sample)).reader('ja'))];
		expect(asked).toContain('records');
		expect([a.status, markup(a.body)]).toEqual([200, markup(b.body)]);
		expect((await openPage('/ja/items/987654321', (await opened(sample)).reader('ja'))).status).toBe(404);
	});

	it('give only the parts of the index of pictures and models that are asked for', async () => {
		const index = await sampleAssets.index();
		const { files } = await filesOf(sample, [], index);
		const asked: string[] = [];
		const { assets } = openFiles(async (name) => (asked.push(name), files.get(name)!), async () => []);
		expect((await assets.index('waystation')).waystation).toEqual(index.waystation);
		expect((await assets.index('pictures', 'poses')).poses).toEqual(index.poses);
		expect(asked).toEqual(['assets-place', 'assets-pictures', 'assets-models']);
	});

	it('are asked for once, those of other languages only with a page in them, and again after a failure', async () => {
		const asked: FileName[] = [];
		const files = await opened(sample, asked);
		// Results need little, and nothing that only other pages have.
		await Promise.all(['/ja/items', '/ja/items?q=lamp', '/ja/search?q=lamp', '/ja/search?q=none-has-this'].map((a) => openPage(a, files.reader('ja'))));
		expect(asked.splice(0).sort()).toEqual(['release', 'search', 'seen-ja', 'tiles']);
		asked.push('release', 'search', 'seen-ja');
		await openPage('/ja/items/1', files.reader('ja'));
		expect(asked.splice(3).sort()).toEqual(['around', 'items-1', 'own-ja-1', 'said-ja']);
		// Two beside each other need no more than each by itself.
		await openPage('/ja/items?compare=1,2', files.reader('ja'));
		expect(asked.splice(3).sort()).toEqual(['items-2', 'own-ja-2']);
		const first = ['release', 'assets-place', 'search', 'seen-ja'];
		const list = [...first, 'tiles', 'assets-pictures'];
		for (const [path, names] of [
			['/', ['release', 'assets-place']],
			['/ja', ['release', 'assets-place']],
			['/ja/items?q=a', list],
			['/ja/items?compare=1,65,2', [...list, 'around', 'items-1', 'items-2', 'said-ja', 'own-ja-1', 'own-ja-2']],
			['/ja/search?q=a', first],
			['/ja/items/1', [...list, 'assets-models', 'assets-songs', 'around', 'items-1', 'said-ja', 'own-ja-1']],
			['/ja/items/65', [...list, 'assets-models', 'assets-songs', 'around', 'items-1', 'said-ja', 'own-ja-1']],
			['/ja/guide/quests', [...first, 'quest-outline']],
			['/ja/guide/quests/17', [...first, 'around', 'counts', 'quests-1', 'own-ja-1', 'said-ja']],
			['/ja/items?songs=all', [...list, 'assets-songs', 'songs', 'said-ja']]
		] as const)
			expect(filesFor(new URL(path, 'https://x'), ['ja-JP', 'en']), path).toEqual(names);
		// The dialogue only with its own page.
		const { quest } = sample.dialogues[0]!;
		await openPage(dialoguePath(quest, 'ja'), files.reader('ja'));
		expect(asked.slice(3).sort()).toEqual(['counts', `dialogue-ja-${Number(quest) % 16}`, `own-ja-${Number(quest) % 8}`, `quests-${Number(quest) % 16}`]);

		let fine = false;
		const all = (await filesOf(sample, [])).files;
		const broken = openFiles(async (name) => {
			if (!fine) throw new Error('no network');
			return all.get(name)!;
		}, async () => []);
		await expect(broken.reader('en').read(async () => 1)).rejects.toThrow();
		fine = true;
		expect(await broken.reader('en').read(async () => 1)).toBe(1);
	});
});

describe('the check for internal names', () => {
	it('finds one in a file, and leaves the words of the site and of the texts alone', async () => {
		const root = await mkdtemp(join(tmpdir(), 'space-leaks-'));
		try {
			await mkdir(join(root, 'data'));
			await mkdir(join(root, 'src'));
			await writeFile(join(root, 'data/items.jsonl'), JSON.stringify({ a: 'ItemInternalKey', b: ['quest_goal', 'Said_In_Text', 'plain'] }));
			await writeFile(join(root, 'src/a.ts'), "'quest_goal'");
			const projection = { ...sample, texts: [{ ref: { type: 'item', id: '1' }, part: null, field: 'name', locale: 'en', text: 'Said_In_Text' }] } as WebProjection;
			const internal = await internalWords(root, projection);
			const files = new Map([['records', { x: ['ItemInternalKey', 'quest_goal', 'Said_In_Text', 'plain'] }]]);
			expect(await leaksIn(files, internal, join(root, 'src'))).toEqual(['records: ItemInternalKey']);
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	});
});

describe('the words of the test site', () => {
	it('are all there in every language, each in its own', () => {
		expect(Object.keys(TEST_WORDS).sort()).toEqual([...LOCALES].sort());
		for (const locale of LOCALES) {
			expect(Object.values(TEST_WORDS[locale]).every((text) => text.trim() !== '')).toBe(true);
			expect(TEST_WORDS[locale].note, locale).toContain('Spry Fox');
			if (locale !== 'en') expect(TEST_WORDS[locale].note).not.toBe(TEST_WORDS.en.note);
		}
	});
	it('are not on any other site', async () => {
		expect(markup((await openPage('/en/items')).body)).not.toContain(TEST_WORDS.en.note);
	});
});

describe('a deployment', () => {
	const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
	/** `broken`: a way back that Cloudflare refuses. */
	function imitate(first: string[] = [], broken: string[] = []) {
		let kept = first;
		let count = 100;
		const state = { live: first.at(-1) ?? null as string | null, sends: true, said: [] as string[] };
		const passed: Passed = { read: async () => [...kept], write: async (all) => void (kept = all) };
		const cloud: Cloud = {
			live: async () => state.live,
			send: async () => (state.sends ? { address: 'https://x', version: (state.live = id(++count)) } : null),
			backTo: async (version) => !broken.includes(version) && ((state.live = version), true),
			pause: async () => ((state.live = 'paused'), true)
		};
		const run = (fine: boolean) => deploy(cloud, passed, async () => fine, (words) => state.said.push(words));
		return { state, passed, cloud, run, kept: () => kept };
	}

	it('that passes is where a later one goes back to', async () => {
		const t = imitate();
		expect(await t.run(true)).toBe(true);
		expect(t.kept()).toEqual([id(101)]);
		expect(await t.run(false)).toBe(false);
		expect([t.state.live, t.kept()]).toEqual([id(101), [id(101)]]);
	});
	it('that is the first and bad pauses the site, and so does a second bad one', async () => {
		const t = imitate();
		for (let bad = 0; bad < 2; bad++) {
			expect(await t.run(false)).toBe(false);
			expect([t.state.live, t.kept()]).toEqual(['paused', []]);
		}
	});
	it('goes back to the last one that passed after two bad ones, also if the first way back failed', async () => {
		const t = imitate([id(1), id(2)]);
		// A bad one that stayed there.
		t.state.live = id(50);
		await t.run(false);
		await t.run(false);
		expect(t.state.live).toBe(id(2));
	});
	it('takes an older one that passed if Cloudflare refuses the last, and pauses if it refuses all', async () => {
		const t = imitate([id(1), id(2)], [id(2)]);
		await t.run(false);
		expect([t.state.live, t.kept()]).toEqual([id(1), [id(1)]]);
		const none = imitate([id(1)], [id(1)]);
		await none.run(false);
		expect(none.state.live).toBe('paused');
	});
	it('that did not go leaves the site alone', async () => {
		const t = imitate([id(1)]);
		t.state.sends = false;
		expect(await t.run(true)).toBe(false);
		expect([t.state.live, t.state.said[0]]).toEqual([id(1), 'Nothing was sent. Readers still have the last version that passed.']);
	});
	it('can be taken back by hand, to the one that passed before', async () => {
		const t = imitate([id(1), id(2)]);
		expect(await goBack(t.cloud, t.passed, t.state.live)).toBe(id(1));
	});
	it('is remembered in a file, which nothing else can get into', async () => {
		const root = await mkdtemp(join(tmpdir(), 'space-passed-'));
		try {
			const passed = passedIn(join(root, 'a/passed.json'));
			expect(await passed.read()).toEqual([]);
			await passed.write([id(1), '--force']);
			expect(await passed.read()).toEqual([id(1)]);
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	});
});
