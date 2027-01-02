import { execFile } from 'node:child_process';
import { mkdir, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GuideArticle } from '../../src/lib/contracts/articles.ts';
import { ArticlesUnavailable } from '../../src/lib/server/editorial/source.ts';
import { contentOf, openArticles, shownOf, type Decision, type StoredArticle, type StoredRevision } from '../../src/lib/server/editorial/stored.ts';
import { folderStore } from '../../tools/editorial/folder.ts';
import { approval, folderPlace, invented, PLACES, publication, publish, sentencesOf, withdrawal, type Place } from '../fixtures/article-store.ts';
import { fixture, withPackage } from '../fixtures/package.ts';

const ID = 'kept-one';

describe.each(PLACES)('a store of articles %s', (_, open) => {
	let place: Place;
	beforeEach(async () => void (place = await open()));
	afterEach(() => place.remove());

	const read = async () => (await place.store.read()).articles;
	/** What a new request gets. */
	const shown = () => openArticles(place.store).articles('G01');
	const mark = () => openArticles(place.store).mark();

	it('gives back what is in it, drafts and decisions too, in the order of the decisions', async () => {
		expect(await place.store.read()).toEqual({ articles: [], faults: [] });
		const [one, two] = [invented(1, 'First', ['ja', 'pt-BR']), invented(2, 'Second')];
		await place.keep(ID, one);
		await place.keep(ID, two);
		const decisions = [await approval(ID, one, 'ja'), await publication(ID, one), withdrawal(1, 'ja'), withdrawal(1)];
		for (const d of decisions) await place.decide(ID, d);
		await place.keep('kept-two', one);
		const byId = new Map((await read()).map((a) => [a.id, a]));
		expect([...byId.keys()].sort()).toEqual([ID, 'kept-two']);
		const got = byId.get(ID)!;
		expect(got.decisions).toEqual(decisions);
		expect(got.revisions.sort((a, b) => a.revision - b.revision)).toEqual([one, two]);
		expect(byId.get('kept-two')).toEqual({ id: 'kept-two', revisions: [one], decisions: [] });
	});
	it('remembers nothing between two readings', async () => {
		await publish(place, ID, invented(1, 'First'));
		expect(await shown()).toHaveLength(1);
		await place.decide(ID, withdrawal(1));
		expect(await shown()).toEqual([]);
	});
	it('fails when it cannot be reached, and never answers with nothing', async () => {
		await publish(place, ID, invented(1, 'First'));
		const before = await mark();
		await place.lose();
		await expect(place.store.read()).rejects.toThrow();
		await expect(shown()).rejects.toBeInstanceOf(ArticlesUnavailable);
		await expect(mark()).rejects.toBeInstanceOf(ArticlesUnavailable);
		await place.mend();
		expect(await mark()).toBe(before);
	});
	it('shows an article only with the approval of its original and its publication', async () => {
		const one = invented(1, 'First');
		await place.keep(ID, one);
		expect(await shown()).toEqual([]);
		await place.decide(ID, await publication(ID, one));
		expect(await shown()).toEqual([]);
		await place.decide(ID, await approval(ID, one, 'ja'));
		const [article] = await shown();
		expect(article).toMatchObject({ id: ID, view: 'G01', subject: 'friendship', revision: 1, outdated: [] });
		expect(sentencesOf(article!)).toEqual(['First (ja)']);
		expect(await openArticles(place.store).articles('G14')).toEqual([]);
	});
	it('goes on showing the published revision while the next one is written and approved', async () => {
		const [one, two] = [invented(1, 'First', ['ja', 'en']), invented(2, 'Second')];
		await publish(place, ID, one);
		const before = await mark();
		await place.keep(ID, two);
		await place.decide(ID, await approval(ID, two, 'ja'));
		expect(sentencesOf((await shown())[0]!)).toEqual(['First (ja)', 'First (en)']);
		// What nobody sees does not make other pages either.
		expect(await mark()).toBe(before);
		await place.decide(ID, await publication(ID, two));
		const [article] = await shown();
		expect(sentencesOf(article!)).toEqual(['Second (ja)']);
		expect(article!.outdated).toEqual(['en']);
		expect(await mark()).not.toBe(before);
	});
	it('ties a translation to the revision and to the original that it was made from', async () => {
		const one = invented(1, 'First', ['ja', 'en']);
		await place.keep(ID, one);
		await place.decide(ID, await approval(ID, one, 'ja'), await publication(ID, one));
		expect(sentencesOf((await shown())[0]!)).toEqual(['First (ja)']);
		await place.decide(ID, await approval(ID, one, 'en'));
		expect((await shown())[0]!.words.map((w) => w.locale)).toEqual(['ja', 'en']);
		// The original is corrected in the same revision, approved and published again. Nobody has read the translation since.
		const corrected: StoredRevision = { ...one, words: [invented(1, 'Corrected').words[0]!, one.words[1]!] };
		await place.keep(ID, corrected);
		await place.decide(ID, await approval(ID, corrected, 'ja'), await publication(ID, corrected));
		expect(sentencesOf((await shown())[0]!)).toEqual(['Corrected (ja)']);
	});
	it('does not show what was changed after the decision', async () => {
		const one = invented(1, 'First', ['ja', 'en']);
		await publish(place, ID, one);
		// A translation goes alone, the original and the structure take all with them.
		await place.keep(ID, { ...one, words: [one.words[0]!, invented(1, 'Other', ['en']).words[0]!] });
		expect(sentencesOf((await shown())[0]!)).toEqual(['First (ja)']);
		for (const changed of [
			{ ...one, words: [invented(1, 'Other').words[0]!, one.words[1]!] },
			{ ...one, structure: { ...one.structure, subject: 'together' } } as StoredRevision
		]) {
			await place.keep(ID, changed);
			expect(await shown()).toEqual([]);
			expect((await shownOf((await read())[0]!)).because).toBe('changed');
		}
		await place.keep(ID, one);
		expect(await shown()).toHaveLength(1);
	});
	it.each([['publication', undefined], ['approval of the original', 'ja']] as const)(
		'shows nothing after the withdrawal of the %s, and no older revision instead',
		async (_, locale) => {
			await publish(place, ID, invented(1, 'First'));
			const two = invented(2, 'Second');
			await publish(place, ID, two);
			await place.decide(ID, withdrawal(2, locale));
			expect(await shown()).toEqual([]);
			expect((await shownOf((await read())[0]!)).because).toBe('withdrawn');
			await place.decide(ID, locale ? await approval(ID, two, locale) : await publication(ID, two));
			expect(sentencesOf((await shown())[0]!)).toEqual(['Second (ja)']);
		}
	);
	it('takes one translation away with its own withdrawal, and does not call it out of date', async () => {
		await publish(place, ID, invented(1, 'First', ['ja', 'en']));
		await place.decide(ID, withdrawal(1, 'en'));
		expect((await shown())[0]).toMatchObject({ words: [{ locale: 'ja' }], outdated: [] });
	});
	it('has a mark that is the same for the same articles and another one after every visible change', async () => {
		const marks = [await mark()];
		await publish(place, ID, invented(1, 'First', ['ja', 'en']));
		marks.push(await mark());
		await publish(place, 'kept-two', invented(1, 'Two'));
		marks.push(await mark());
		await place.decide(ID, withdrawal(1, 'en'));
		marks.push(await mark());
		await place.decide(ID, withdrawal(1));
		marks.push(await mark());
		expect(new Set(marks).size).toBe(marks.length);
		expect(await mark()).toBe(marks.at(-1));
		for (const m of marks) expect(m).toMatch(/^[0-9a-f]{64}$/);
	});
	it('is of one moment for one request, until that asks again', async () => {
		await publish(place, ID, invented(1, 'First'));
		const request = openArticles(place.store);
		const before = await request.mark();
		expect(await request.unchanged()).toBe(true);
		await place.decide(ID, withdrawal(1));
		expect(await request.articles('G01')).toHaveLength(1);
		expect(await request.mark()).toBe(before);
		expect(await request.unchanged()).toBe(false);
		// It must not go on with what is withdrawn.
		expect(await request.articles('G01')).toEqual([]);
	});
});

describe('an article that is kept', () => {
	const one = invented(1, 'First');
	const stored = async (over: Partial<StoredArticle> = {}, revision = one): Promise<StoredArticle> => ({
		id: ID,
		revisions: [revision],
		decisions: [await approval(ID, revision, 'ja'), await publication(ID, revision)],
		...over
	});
	const because = async (article: StoredArticle) => (await shownOf(article)).because;

	it('says why it is not shown', async () => {
		expect(await because(await stored())).toBeNull();
		expect(await because(await stored({ decisions: null }))).toBe('decisions_not_readable');
		expect(await because(await stored({ decisions: [] }))).toBe('not_published');
		expect(await because(await stored({ decisions: [await publication(ID, one)] }))).toBe('not_approved');
		// The newest published one is gone: the one before it is no answer.
		expect(await because(await stored({ decisions: [...(await stored()).decisions!, { ...(await publication(ID, one)), revision: 2 } as Decision] }))).toBe('revision_missing');
	});
	it('is not shown with a mistake, whatever was decided', async () => {
		const over = (change: (r: StoredRevision) => void) => {
			const copy = structuredClone(one);
			change(copy);
			return copy;
		};
		for (const [problem, revision] of [
			['unknown_place', over((r) => ((r.structure as GuideArticle).subject = 'moon' as never))],
			['words_missing', over((r) => (r.words[0]!.title = ' '))],
			['not_an_article', over((r) => delete (r.structure as { sections?: unknown }).sections)],
			['not_an_article', over((r) => delete (r.structure.summary as { rests?: unknown }).rests)]
		] as const)
			expect(await shownOf(await stored({}, revision))).toEqual({ id: ID, article: null, because: 'mistake', problems: [problem] });
	});
	it('has the same content whatever the order of its fields, and another one under another name', async () => {
		const turned = { words: one.words.map((w) => Object.fromEntries(Object.entries(w).reverse())), structure: one.structure, revision: 1 } as unknown as StoredRevision;
		expect(await contentOf(ID, turned, 'ja')).toBe(await contentOf(ID, one, 'ja'));
		expect(await contentOf('other', one, 'ja')).not.toBe(await contentOf(ID, one, 'ja'));
		expect(await contentOf(ID, { ...one, revision: 2 }, 'ja')).not.toBe(await contentOf(ID, one, 'ja'));
		expect(await contentOf(ID, one, 'en')).toBeNull();
	});
	it('gives out no words but the approved ones', async () => {
		const two = invented(2, 'Second', ['ja', 'de']);
		const old = invented(1, 'First', ['ja', 'en']);
		const { article } = await shownOf({
			id: ID,
			revisions: [old, two],
			decisions: [await approval(ID, old, 'en'), await approval(ID, two, 'ja'), await publication(ID, two)]
		});
		expect(article!.outdated).toEqual(['en']);
		expect(JSON.stringify(article)).not.toMatch(/First|\(de\)/);
	});
});

describe('a folder of articles', () => {
	let place: Awaited<ReturnType<typeof folderPlace>>;
	const at = (...path: string[]) => join(place.folder, ...path);
	const one = invented(1, 'First', ['ja', 'en']);
	beforeEach(async () => {
		place = await folderPlace();
		await publish(place, ID, one);
	});
	afterEach(() => place.remove());
	const shown = async () => (await openArticles(place.store).articles('G01')).map((a) => a.words.map((w) => w.locale).join());
	const codes = async () => (await place.store.read()).faults.map((f) => f.code);

	it('is refused in a repository, however deep', async () => {
		await mkdir(at('..', '.git'));
		await expect(place.store.read()).rejects.toThrow('repository');
		// As in a worktree, where it is a file.
		await rm(at('..', '.git'), { recursive: true });
		await writeFile(at('..', '.git'), 'gitdir: x');
		await expect(place.store.read()).rejects.toThrow('repository');
		await expect(folderStore('tests').read()).rejects.toThrow('repository');
	});
	it.each([
		['is broken off', '{"revision":1,"about":"publi'],
		['has a word that is not known', JSON.stringify({ ...withdrawal(1), unless: 'x' })],
		['is about something else', JSON.stringify({ revision: 1, about: 'rights', given: false })],
		['is about a language that does not exist', JSON.stringify({ revision: 1, about: 'approval', locale: 'xx', given: false })],
		['is given for nothing', JSON.stringify({ revision: 1, about: 'publication', given: true })],
		['is no object', '1']
	])('shows nothing of an article when a decision %s', async (_, line) => {
		await writeFile(at(ID, 'decisions.jsonl'), line, { flag: 'a' });
		expect(await shown()).toEqual([]);
		expect(await codes()).toEqual(['decisions_not_readable']);
	});
	it.each(['decisions (1).jsonl', 'Decisions-copy.jsonl', 'decisions.jsonl.tmp'])('nor with a second list of decisions (%s)', async (name) => {
		await writeFile(at(ID, name), '');
		expect(await shown()).toEqual([]);
	});
	it('reads what editors on Windows write, with the time and the name of who decided', async () => {
		await writeFile(at(ID, 'decisions.jsonl'), `\r\n${JSON.stringify({ ...withdrawal(1, 'en'), at: '2026-12-27', by: 'x' })}\r\n`, { flag: 'a' });
		await writeFile(at(ID, '1', 'article.json'), `\uFEFF${JSON.stringify(one.structure, null, 2)}`);
		expect(await shown()).toEqual(['ja']);
	});
	it('leaves out what it cannot read and says so, without its words', async () => {
		await writeFile(at(ID, '1', 'words.en.json'), 'secret');
		await writeFile(at(ID, '1', 'words.xx.json'), '{}');
		await writeFile(at(ID, '1', 'words.fr.json'), JSON.stringify({ title: 'x', titles: {}, texts: { 'kept-summary': 'no list' } }));
		await writeFile(at(ID, 'secret notes.txt'), 'x');
		await mkdir(at('Not An ID'));
		await mkdir(at(ID, '02'));
		await mkdir(at(ID, '3'));
		expect(await shown()).toEqual(['ja']);
		const { faults } = await place.store.read();
		expect(faults.map((f) => f.code).sort()).toEqual(
			['no_structure', 'not_an_article', 'unknown_file', 'unknown_file', 'unknown_file', 'words_not_readable', 'words_not_readable'].sort()
		);
		expect(JSON.stringify(faults)).not.toMatch(/secret|Not An/);
	});
	it.each(['id', 'revision', 'words', 'approval', 'locale'])('believes no file that says its own %s', async (key) => {
		await writeFile(at(ID, '1', 'article.json'), JSON.stringify({ ...one.structure, [key]: 1 }));
		expect(await shown()).toEqual([]);
	});
	it('follows no link', async () => {
		await rename(at(ID), at('..', 'elsewhere'));
		await symlink(at('..', 'elsewhere'), at(ID), 'junction');
		expect(await shown()).toEqual([]);
		expect(await codes()).toEqual(['not_an_article']);
	});
	it('is only read', async () => {
		const before = await readdir(place.folder, { recursive: true });
		await shown();
		expect(await readdir(place.folder, { recursive: true })).toEqual(before);
	});

	// Each run is a process of its own, which takes long on a busy machine.
	describe('for its editors', { timeout: 60_000 }, () => {
		const run = (tool: string, ...args: string[]) =>
			new Promise<{ code: number; out: string; err: string }>((resolve) =>
				execFile(process.execPath, [`tools/editorial/${tool}.ts`, ...args], (error, out, err) => resolve({ code: Number(error?.code ?? 0), out, err }))
			);
		it('is listed with what can be decided about, and without a word of it', async () => {
			const two = invented(2, 'Second');
			await place.keep(ID, two);
			const { code, out } = await run('list', place.folder);
			expect(code).toBe(0);
			expect(out.split('\n')).toEqual([
				`${ID}: revision 1 is shown, in ja en`,
				`  1 approval ja: given ${await contentOf(ID, one, 'ja')}`,
				`  1 approval en: given ${await contentOf(ID, one, 'en')}`,
				`  1 publication: given ${await contentOf(ID, one, 'ja')}`,
				`  2 approval ja: none ${await contentOf(ID, two, 'ja')}`,
				`  2 publication: none ${await contentOf(ID, two, 'ja')}`,
				'1 articles, 0 with something wrong.',
				''
			]);
			await place.decide(ID, withdrawal(1));
			await writeFile(at(ID, 'secret.txt'), 'x');
			const after = await run('list', place.folder);
			expect(after.code).toBe(1);
			expect(after.out).toContain(`${ID}: not shown, withdrawn`);
			expect(after.out).toContain(`${ID}: unknown_file`);
			expect(after.out).not.toMatch(/secret|First|Title/);
		});
		it('is refused without its path when it cannot be read', async () => {
			expect((await run('list')).code).toBe(64);
			const { code, out, err } = await run('list', at('nowhere'));
			expect({ code, out }).toEqual({ code: 1, out: '' });
			expect(err).not.toContain('nowhere');
		});
		it('is compared with an export as far as readers see it', async () => {
			await withPackage(fixture(), async (path) => {
				const quest = { id: 'kept-gone', kind: 'fact', fact: { about: { type: 'quest', id: '999' }, field: 'quest.giver' }, seen: 'given' } as const;
				const two = invented(1, 'Two');
				two.structure.sections = [{ id: 'kept-part', blocks: [quest] }];
				two.words[0]!.titles = { 'kept-part': 'x' };
				await publish(place, 'kept-two', two);
				expect(await run('review', path, place.folder)).toMatchObject({ code: 1, out: expect.stringMatching(/^kept-two kept-gone: gone .*\n2 articles, 0 with a mistake, 1 parts to read again\.\n$/) });
				await place.decide('kept-two', withdrawal(1));
				expect(await run('review', path, place.folder)).toMatchObject({ code: 0, out: '1 articles, 0 with a mistake, 0 parts to read again.\n' });
			});
		});
	});
});
