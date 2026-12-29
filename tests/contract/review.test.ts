import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { GuideArticle } from '../../src/lib/contracts/articles.ts';
import { seenIn } from '../../src/lib/server/editorial/show.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { sampleArticles } from '../../src/lib/server/editorial/sample.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

const review = (...args: string[]) =>
	new Promise<{ code: number; out: string; err: string }>((resolve) =>
		execFile(process.execPath, ['tools/editorial/review.ts', ...args], (error, out, err) => resolve({ code: Number(error?.code ?? 0), out, err }))
	);
let directory: string;
beforeAll(async () => void (directory = await mkdtemp(join(tmpdir(), 'articles-'))));
afterAll(() => rm(directory, { recursive: true, force: true }));
const fileOf = async (content: unknown) => {
	const file = join(directory, 'articles.json');
	await writeFile(file, typeof content === 'string' ? content : JSON.stringify(content));
	return file;
};

// Each run is a process of its own, which takes long on a busy machine.
describe('the list for the editors', { timeout: 60_000 }, () => {
	it('names the parts that an export does not carry, and nothing of their words', async () => {
		await withPackage(fixture(), async (path) => {
			const { code, out } = await review(path);
			expect(code).toBe(1);
			expect(out).toMatch(/^sample-garden sample-garden-gone: gone /m);
			expect(out).toMatch(/^sample-garden sample-garden-first: name_gone /m);
			expect(out).not.toMatch(/sample-tale-open|sample-garden-summary-|見本|Nobody/);
		});
	});
	it('is empty for an article that rests on nothing', async () => {
		await withPackage(fixture(), async (path) => {
			const plain: GuideArticle = {
				id: 'plain', view: 'G01', subject: 'friendship', revision: 1, sections: [],
				summary: { id: 'plain-summary', kind: 'text', confirmed: true, rests: [] },
				words: [{ locale: 'ja', revision: 1, approval: 'draft', title: 'x', titles: {}, texts: { 'plain-summary': ['x'] } }]
			};
			expect(await review(path, await fileOf([plain]))).toMatchObject({ code: 0, out: '1 articles, 0 with a mistake, 0 parts to read again.\n' });
		});
	});
	it('finds a text, a price and goods that are other ones in the next export, or withheld, and rewrites nothing', async () => {
		const first = fixture();
		first.datasets.shops![0]!.character_id = 21;
		first.datasets.shops![0]!.stock.push({ ...first.datasets.shops![0]!.stock[0], option: 1, quantity: 5 });
		const rests = await withPackage(first, async (path) => {
			const { projection, texts } = await importPackage(path);
			const refs = [
				{ text: { key: 'IntTerm', locale: 'ja' } },
				{ text: { key: 'IntKey_5', locale: 'en' } },
				{ fact: { about: { type: 'item', id: '12' }, field: 'item.acquisition' } },
				{ fact: { about: { type: 'character', id: '21' }, field: 'character.shop' } }
			] as const;
			const seen = await seenIn(createMemorySource(projection!), texts!, [...refs]);
			return refs.map((r, i) => ({ ...r, seen: seen[i]! }));
		});
		const article: GuideArticle = {
			id: 'plain', view: 'G01', subject: 'friendship', revision: 1,
			summary: { id: 'plain-summary', kind: 'text', confirmed: true, rests: [] },
			sections: [{ id: 'plain-one', blocks: rests.map((r, i) => ({ id: `plain-block-${i}`, kind: 'text', confirmed: true, rests: [r] })) }],
			words: [{ locale: 'ja', revision: 1, approval: 'draft', title: 'x', titles: {}, texts: {} }]
		};
		const content = JSON.stringify([article]);
		// The words of the game are in none of it.
		expect(content).not.toMatch(/Term\(|Bring a lamp/);
		const file = await fileOf(content);
		const next = (over: (f: Fixture) => void) => {
			const f = structuredClone({ datasets: first.datasets });
			const release = { ...first, ...f };
			over(release);
			return withPackage(release, async (path) => (await review(path, file)).out.split('\n').flatMap((l) => /^plain (plain-block-\d): (\w+) /.exec(l)?.slice(1).join(' ') ?? []));
		};
		const text = (f: Fixture, locale: string, key: string) => f.datasets[`localization/${locale}`]!.find((t) => t.key === key)!;
		expect(await next(() => {})).toEqual([]);
		expect(await next((f) => (text(f, 'ja', 'IntTerm').text = 'Another'))).toEqual(['plain-block-0 text_changed']);
		// It was written from the Japanese text.
		expect(await next((f) => (text(f, 'en', 'IntTerm').text = 'Another'))).toEqual([]);
		expect(await next((f) => (text(f, 'en', 'IntTerm').text = '[TEMP] Term'))).toEqual(['plain-block-0 text_gone']);
		expect(await next((f) => (text(f, 'ja', 'IntTerm').text_state = 'unfinished'))).toEqual(['plain-block-0 text_gone']);
		expect(await next((f) => (f.datasets['localization/en'] = f.datasets['localization/en']!.filter((t) => t.key !== 'IntKey_5')))).toEqual(['plain-block-1 text_gone']);
		expect(await next((f) => (f.datasets.items![1]!.acquisition[1].quantity = 4))).toEqual(['plain-block-2 changed']);
		expect(await next((f) => (f.datasets.shops![0]!.stock[1].quantity = 6))).toEqual(['plain-block-3 changed']);
		// Nothing was said of this one, so the part stays.
		expect(await next((f) => (f.datasets.shops![0]!.stock[0].quantity = 2))).toEqual(['plain-block-3 new_information']);
		expect(await next((f) => (f.datasets.shops![0]!.character_id = null))).toEqual(['plain-block-3 changed']);
		first.datasets.shops![0]!.stock[0].quantity = 2;
		const more = await withPackage(first, (path) => review(path, file));
		expect(more).toMatchObject({ code: 0, out: expect.stringMatching(/\n {2}source 1 new: value\.set\.stock\.quantity\.state, value\.set\.stock\.quantity\.value\n1 articles, 0 with a mistake, 0 parts to read again\. New information only: 1 parts\.\n$/) });
		expect(await readFile(file, 'utf8')).toBe(content);
	});
	it('says which article has a mistake, and refuses what is no list of them', async () => {
		await withPackage(fixture(), async (path) => {
			const wrong = structuredClone(sampleArticles[0]!) as GuideArticle;
			wrong.subject = 'moon' as never;
			expect(await review(path, await fileOf([wrong]))).toMatchObject({ code: 1, out: expect.stringContaining('sample-garden: unknown_place') });
			for (const content of ['secret words', '{}', '[1]']) {
				const { code, out, err } = await review(path, await fileOf(content));
				expect({ code, out, err }).toEqual({ code: 1, out: '', err: 'Refused: the file has no list of articles.\n' });
			}
		});
	});
	it('refuses what is no accepted package, and a wrong use', async () => {
		expect((await review(directory)).code).toBe(2);
		expect((await review()).code).toBe(64);
	});
});
