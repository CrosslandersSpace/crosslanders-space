import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { conceal } from '../../src/lib/contracts/conceal.ts';
import { entityPath } from '../../src/lib/contracts/links.ts';
import { LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { publishedOf } from '../../src/lib/contracts/articles.ts';
import { sampleArticles } from '../../src/lib/server/editorial/sample.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { sampleReader, type Reader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { compact, whole, type Compact } from '../../src/lib/test-site/compact.ts';
import { filesOf, openFiles, type FileName } from '../../src/lib/test-site/files.ts';
import { TEST_WORDS } from '../../src/lib/test-site/words.ts';
import { internalWords, leaksIn } from '../../tools/test-site/leaks.ts';
import { openPage } from '../fixtures/pages.ts';
import { reading } from '../fixtures/reading.ts';

/** As a browser gets them: through the text of the file. */
const opened = (projection: WebProjection, asked: FileName[] = []) => {
	const files = new Map([...filesOf(projection, sampleArticles.flatMap((a) => publishedOf(a) ?? []))].map(([name, content]) => [name, JSON.stringify(content)]));
	return openFiles(async (name) => {
		asked.push(name);
		return JSON.parse(files.get(name)!) as Compact;
	});
};

/** The parts of a page know the one they are in, which would go round in circles. */
const markup = (body: object) => JSON.stringify(body, (key, value) => (key === 'parent' ? undefined : value));

describe('the compact form', () => {
	it.each([[null], ['a'], [[]], [{}], [{ a: [1, 1, '1', null, true, { a: [1] }], b: { a: [1] }, c: [[], {}, ''] }], [[{ a: 1, b: 2 }, { b: 2, a: 1 }, { a: 1 }]]])('gives back %j', (value) => {
		expect(whole(JSON.parse(JSON.stringify(compact(value))) as Compact)).toEqual(value);
	});
});

describe('the files of a release', () => {
	const addresses = (projection: WebProjection, locale: Locale) => [
		...VIEWS.filter((v) => v.entityId !== 'required').map((v) => `/${locale}/${v.path}`),
		`/${locale}/search?q=a`,
		...projection.entities.flatMap((e) => entityPath({ type: e.type, id: e.id }, locale, e.type === 'quest' && e.errandGroup !== null) ?? [])
	];
	const memory = (projection: WebProjection): Reader => {
		const source = createMemorySource(projection);
		return { read: (use) => use(source), close: async () => {} };
	};

	it.each([
		['the sample', sample, sampleReader],
		['another release', reading, memory(reading)]
	] as const)('give the same pages as %s itself, in every language', { timeout: 120_000 }, async (_, projection, direct) => {
		const files = opened(projection as WebProjection);
		for (const locale of LOCALES)
			for (const address of addresses(projection as WebProjection, locale)) {
				const [a, b] = [await openPage(address, files.reader(locale), files.articles), await openPage(address, direct, files.articles)];
				expect([a.status, a.title, markup(a.body)], address).toEqual([b.status, b.title, markup(b.body)]);
			}
	});

	it('have nothing of a name that is withheld, nor a text of something that is not there', () => {
		const copy = structuredClone(sample);
		const held = copy.entities.find((e) => !e.nameWithheld)!;
		copy.texts.push({ ref: { type: 'item', id: '987654321' }, part: null, field: 'name', locale: 'en', text: 'Of nothing at all' });
		copy.entities.push({ ...held, id: '987654322', state: 'unavailable' } as unknown as typeof held);
		const [entity] = conceal({ e: [copy.entities.at(-1)!] }).e;
		const records = whole<{ entities: typeof copy.entities }>(filesOf(copy, []).get('records')!);
		expect(records.entities.at(-1)).toEqual(entity);
		expect(JSON.stringify([...filesOf(copy, [])])).not.toContain('Of nothing at all');
	});

	it('have the articles as they are, but not from which texts of the game their words were written', async () => {
		const published = sampleArticles.flatMap((x) => publishedOf(x) ?? []);
		const found = (await Promise.all([...new Set(published.map((x) => x.view))].map((view) => opened(sample).articles.articles(view)))).flat();
		expect(found.length).toBe(published.length);
		const plain = (all: unknown) => JSON.parse(JSON.stringify(all, (key, value) => (key === 'rests' ? undefined : value))) as { id: string }[];
		const inOrder = (all: unknown) => plain(all).sort((x, y) => (x.id < y.id ? -1 : 1));
		expect(inOrder(found)).toEqual(inOrder(published));
		expect(JSON.stringify(found)).not.toMatch(/"rests":\[[^\]]*"text":/);
	});

	it('are asked for once, those of other languages only with a page in them, and again after a failure', async () => {
		const asked: FileName[] = [];
		const files = opened(sample, asked);
		await Promise.all(['/ja/items', '/ja/items/1'].map((a) => openPage(a, files.reader('ja'))));
		expect(asked.sort()).toEqual(['names', 'records', 'texts-ja']);

		let fine = false;
		const all = filesOf(sample, []);
		const broken = openFiles(async (name) => {
			if (!fine) throw new Error('no network');
			return all.get(name)!;
		});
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
