/**
 * Taking in a release from start to end, in one go. With invented packages always, in the CI also on a server.
 * `npm run rehearse` runs only the second part, with packages of this machine; see tools/rehearse.ts.
 */
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GuideArticle } from '../../src/lib/contracts/articles.ts';
import { deltaOf, state, withPackages } from '../fixtures/delta.ts';
import type { Fixture } from '../fixtures/package.ts';
import { rehearse, type Rehearsed } from '../fixtures/rehearsal.ts';

const GIVEN = process.env.REHEARSAL;

const today = state(1, 'a');
const change = (f: Fixture) => {
	f.datasets.items![0]!.max_stack = 5;
	f.datasets['localization/en']![0]!.text = 'Another pebble';
};
const tomorrow = state(2, 'b', change);

/** An article about a thing that no package has. */
const article: GuideArticle = {
	id: 'invented', view: 'G01', subject: 'friendship', revision: 1, sections: [],
	summary: { id: 'invented-summary', kind: 'text', confirmed: true, rests: [{ fact: { about: { type: 'item', id: '999' }, field: 'item.acquisition' }, seen: 'x' }] },
	words: [{ locale: 'ja', revision: 1, approval: 'draft', title: 'x', titles: {}, texts: { 'invented-summary': ['x'] } }]
};

describe.skipIf(GIVEN)('taking in a release', () => {
	it('as a list of changes: into an empty store, broken and repeated, public, back and forward', async () => {
		const folder = await mkdtemp(join(tmpdir(), 'space-articles-'));
		try {
			const articles = join(folder, 'articles.json');
			await writeFile(articles, JSON.stringify([article]));
			await withPackages([today, tomorrow, deltaOf(today, tomorrow)], async (previous, next, list) => {
				const said: string[] = [];
				const { forAPerson, otherPages, difference } = await rehearse({ previous: previous!, next: next!, list, articles, say: (line) => said.push(line) });
				expect(said.filter((line) => /^\d\. /.test(line)).map((line) => line[0]).join('')).toBe('123456789');
				expect(difference.item).toMatchObject({ added: [], removed: [] });
				// The new name in the lists: else “the same pages” would prove nothing.
				expect(otherPages).toBeGreaterThan(0);
				expect(difference.item!.changed.length).toBeGreaterThan(0);
				expect(forAPerson).toContainEqual(expect.stringMatching(/^articles: 1 articles, 0 with a mistake, 1 parts to read again/));
				expect(said.join('\n')).not.toMatch(/pebble|invented|item\/\d/i);
			});
		} finally {
			await rm(folder, { recursive: true, force: true });
		}
	}, 300_000);

	it('as a full package that has lost records, which a person has to look at', async () => {
		const more = state(1, 'a', (f) => {
			f.datasets.items!.push({ ...f.datasets.items![0]!, id: 13, config_names: ['int_leaf'] });
			for (const language of ['en', 'ja']) f.datasets[`localization/${language}`]!.push({ dataset: 'items', id: 13, field: 'name', key: 'IntKey_9', text: 'Leaf' });
		});
		await withPackages([more, tomorrow], async (previous, next) => {
			const { forAPerson, difference } = await rehearse({ previous: previous!, next: next! });
			expect(difference.item).toMatchObject({ removed: ['13'] });
			// Both packages lack the same languages, which is no news.
			expect(forAPerson).toEqual(['1 records of the type item are gone']);
		});
	}, 300_000);

	it('by its command, which says how it is used if it is asked for something else', async () => {
		const rehearsal = (...args: string[]) =>
			new Promise<{ code: number; out: string; err: string }>((resolve) =>
				execFile(process.execPath, ['tools/rehearse.ts', ...args], (error, out, err) => resolve({ code: Number(error?.code ?? 0), out, err }))
			);
		await withPackages([today], async (root) => {
			for (const wrong of [[], [root!], [root!, `${root}-missing`], [root!, root!, '--onto', root!], [root!, root!, '--articles', `${root}-missing`]])
				expect(await rehearsal(...wrong), wrong.slice(2).join(' ')).toMatchObject({ code: 64, err: expect.stringMatching(/^Usage: npm run rehearse/) });
			// The same package twice: the second load is no new release, so it is no rehearsal.
			expect(await rehearsal(root!, root!)).toMatchObject({ code: 1, out: expect.stringMatching(/^4\. \d+ pages of it were looked at/m) });
		});
	}, 120_000);
});

describe.runIf(GIVEN)('the packages of this machine', () => {
	it('are taken in', async () => {
		const { result, ...packages } = JSON.parse(GIVEN!) as Rehearsed & { result: string };
		const outcome = await rehearse({ ...packages, say: (line) => console.log(line) });
		await writeFile(result, JSON.stringify(outcome));
	}, 3_600_000);
});
