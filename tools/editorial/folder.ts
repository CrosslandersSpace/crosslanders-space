import { lstat, readdir, readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { ID } from '../../src/lib/contracts/articles.ts';
import { isLocale } from '../../src/lib/contracts/locales.ts';
import { isWords, type ArticleStore, type Decision, type Fault, type StoredArticle, type StoredRevision, type Structure } from '../../src/lib/server/editorial/stored.ts';

/*
 * Articles in a folder of this machine:
 *
 *   <article>/<revision>/article.json       the structure, without `id`, `revision` and `words`
 *   <article>/<revision>/words.<locale>.json   `title`, `titles`, `texts`, `steps`
 *   <article>/decisions.jsonl               one decision in each line, the newest last
 *
 * It only reads. It runs in Node; the site runs where there are no folders.
 */

const REVISION = /^[1-9][0-9]{0,5}$/;
const CONTENT = /^[0-9a-f]{64}$/;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isMissing = (error: unknown) => (error as { code?: unknown } | null)?.code === 'ENOENT';

/** Without the mark that some editors put in front. Bytes that are no UTF-8 are an error. */
const textIn = async (file: string) => new TextDecoder('utf-8', { fatal: true }).decode(await readFile(file));

function decisionIn(line: string): Decision {
	const { revision, about, locale, given, content, ...rest } = JSON.parse(line) as Record<string, unknown>;
	// `at` and `by` are for the editors. Anything else may mean something that is not known here.
	const known = Object.keys(rest).every((key) => key === 'at' || key === 'by');
	const subject = about === 'approval' ? isLocale(locale) : about === 'publication' && locale === undefined;
	const decided = given === true ? typeof content === 'string' && CONTENT.test(content) : given === false && content === undefined;
	if (!known || !subject || !decided || !Number.isSafeInteger(revision) || !REVISION.test(String(revision))) throw new Error('no decision');
	return { revision, about, ...(about === 'approval' && { locale }), given, ...(given === true && { content }) } as Decision;
}

/** Articles that are not public must never get into a repository, least of all into this one. */
async function refuseRepository(folder: string) {
	for (let at = folder; ; at = dirname(at)) {
		const found = await lstat(join(at, '.git')).catch((error: unknown) => {
			if (isMissing(error)) return null;
			throw error;
		});
		if (found) throw new Error('the folder is in a repository');
		if (dirname(at) === at) return;
	}
}

export const folderStore = (folder: string): ArticleStore => ({
	async read() {
		const root = await realpath(folder);
		await refuseRepository(root);
		const faults: Fault[] = [];
		const articles: StoredArticle[] = [];
		for (const entry of await readdir(root, { withFileTypes: true })) {
			// Links are no folders here: what they lead to could be anywhere.
			if (entry.isDirectory() && ID.test(entry.name)) articles.push(await readArticle(join(root, entry.name), entry.name, faults));
			else faults.push({ article: null, revision: null, code: 'not_an_article' });
		}
		return { articles, faults };
	}
});

async function readArticle(path: string, id: string, faults: Fault[]): Promise<StoredArticle> {
	const fault = (code: string, revision: number | null = null) => void faults.push({ article: id, revision, code });
	const revisions: StoredRevision[] = [];
	let decisions: Decision[] | null = [];
	for (const entry of await readdir(path, { withFileTypes: true })) {
		if (entry.isFile() && entry.name === 'decisions.jsonl') {
			try {
				const lines = (await textIn(join(path, entry.name))).split(/\r?\n/);
				const read = lines.filter((line) => line.trim() !== '').map(decisionIn);
				if (decisions) decisions = read;
			} catch {
				decisions = null;
			}
		} else if (/^decisions/i.test(entry.name)) {
			// A second copy, as some programs make it when two people write. A withdrawal could be in it.
			decisions = null;
		} else if (entry.isDirectory() && REVISION.test(entry.name)) {
			const revision = Number(entry.name);
			const stored = await readRevision(join(path, entry.name), revision, (code) => fault(code, revision));
			if (stored) revisions.push(stored);
		} else fault('unknown_file');
	}
	if (!decisions) fault('decisions_not_readable');
	return { id, revisions, decisions };
}

async function readRevision(path: string, revision: number, fault: (code: string) => void): Promise<StoredRevision | null> {
	let structure: Structure | null = null;
	const words: StoredRevision['words'] = [];
	for (const entry of await readdir(path, { withFileTypes: true })) {
		const locale = /^words\.([\w-]+)\.json$/.exec(entry.name)?.[1];
		if (!entry.isFile() || (entry.name !== 'article.json' && !isLocale(locale))) {
			fault('unknown_file');
			continue;
		}
		let read: unknown;
		try {
			read = JSON.parse(await textIn(join(path, entry.name)));
		} catch {
			read = null;
		}
		// These are said by the names of the folders and by the decisions. In a file they could say something else.
		const said = isRecord(read) && ['id', 'revision', 'words', 'approval', 'locale'].some((key) => Object.hasOwn(read as object, key));
		if (!isRecord(read) || said) fault(locale ? 'words_not_readable' : 'structure_not_readable');
		else if (!locale) structure = read as Structure;
		else {
			const own = { ...read, locale };
			if (isWords(own)) words.push(own);
			else fault('words_not_readable');
		}
	}
	if (!structure) fault('no_structure');
	return structure && { revision, structure, words };
}
