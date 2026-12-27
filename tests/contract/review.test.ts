import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { GuideArticle } from '../../src/lib/contracts/articles.ts';
import { sampleArticles } from '../../src/lib/server/editorial/sample.ts';
import { fixture, withPackage } from '../fixtures/package.ts';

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
				id: 'plain', view: 'G01', place: 'village', revision: 1, sections: [],
				summary: { id: 'plain-summary', kind: 'text', confirmed: true, rests: [] },
				words: [{ locale: 'ja', revision: 1, approval: 'draft', title: 'x', titles: {}, texts: { 'plain-summary': ['x'] } }]
			};
			expect(await review(path, await fileOf([plain]))).toMatchObject({ code: 0, out: '1 articles, 0 with a mistake, 0 parts to read again.\n' });
		});
	});
	it('says which article has a mistake, and refuses what is no list of them', async () => {
		await withPackage(fixture(), async (path) => {
			const wrong = structuredClone(sampleArticles[0]!) as GuideArticle;
			wrong.place = 'moon' as never;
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
