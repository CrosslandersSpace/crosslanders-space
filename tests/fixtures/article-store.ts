import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ArticleWords, GuideArticle } from '../../src/lib/contracts/articles.ts';
import type { Locale } from '../../src/lib/contracts/locales.ts';
import { contentOf, type ArticleStore, type Decision, type StoredArticle, type StoredRevision, type StoredWords } from '../../src/lib/server/editorial/stored.ts';
import { folderStore } from '../../tools/editorial/folder.ts';

/** A place for articles in a test: the store, and a way to change what is in it as its editors would. */
export type Place = {
	store: ArticleStore;
	/** Adds a revision, or takes the place of one. */
	keep(id: string, revision: StoredRevision): Promise<void>;
	decide(id: string, ...decisions: Decision[]): Promise<void>;
	/** It does not answer until `mend`. */
	lose(): Promise<void>;
	mend(): Promise<void>;
	remove(): Promise<void>;
};

/** The simplest store that keeps the contract. */
export async function memoryPlace(): Promise<Place> {
	const kept = new Map<string, StoredArticle>();
	const at = (id: string) => {
		if (!kept.has(id)) kept.set(id, { id, revisions: [], decisions: [] });
		return kept.get(id)!;
	};
	let lost = false;
	return {
		store: {
			read: async () => {
				if (lost) throw new Error('lost');
				return structuredClone({ articles: [...kept.values()], faults: [] });
			}
		},
		keep: async (id, revision) => {
			const article = at(id);
			article.revisions = [...article.revisions.filter((r) => r.revision !== revision.revision), structuredClone(revision)];
		},
		decide: async (id, ...decisions) => void at(id).decisions!.push(...decisions),
		lose: async () => void (lost = true),
		mend: async () => void (lost = false),
		remove: async () => {}
	};
}

export async function folderPlace(): Promise<Place & { folder: string }> {
	const parent = await mkdtemp(join(tmpdir(), 'articles-'));
	const folder = join(parent, 'kept');
	await mkdir(folder);
	return {
		folder,
		store: folderStore(folder),
		async keep(id, { revision, structure, words }) {
			const path = join(folder, id, String(revision));
			await rm(path, { recursive: true, force: true });
			await mkdir(path, { recursive: true });
			await writeFile(join(path, 'article.json'), JSON.stringify(structure));
			for (const { locale, ...rest } of words) await writeFile(join(path, `words.${locale}.json`), JSON.stringify(rest));
		},
		async decide(id, ...decisions) {
			await mkdir(join(folder, id), { recursive: true });
			await writeFile(join(folder, id, 'decisions.jsonl'), decisions.map((d) => `${JSON.stringify(d)}\n`).join(''), { flag: 'a' });
		},
		lose: () => rename(folder, `${folder}-away`),
		mend: () => rename(`${folder}-away`, folder),
		remove: () => rm(parent, { recursive: true, force: true })
	};
}

/** Every store has to pass `tests/contract/article-store.test.ts`: a new one is added here. */
export const PLACES: [string, () => Promise<Place>][] = [
	['in memory', memoryPlace],
	['in a folder', folderPlace]
];

const words = (locale: Locale, text: string): StoredWords => ({ locale, title: `Title ${text}`, titles: {}, texts: { 'kept-summary': [text] } });
/** An invented article of the beginner guide with one sentence, which is the given one with its language. */
export function invented(revision: number, sentence: string, locales: Locale[] = ['ja'], subject: GuideArticle['subject'] = 'friendship'): StoredRevision {
	return {
		revision,
		structure: { view: 'G01', subject, summary: { id: 'kept-summary', kind: 'text', confirmed: true, rests: [] }, sections: [] },
		words: locales.map((l) => words(l, `${sentence} (${l})`))
	};
}
export async function approval(id: string, revision: StoredRevision, locale: Locale): Promise<Decision> {
	return { revision: revision.revision, about: 'approval', locale, given: true, content: (await contentOf(id, revision, locale))! };
}
export async function publication(id: string, revision: StoredRevision): Promise<Decision> {
	return { revision: revision.revision, about: 'publication', given: true, content: (await contentOf(id, revision, 'ja'))! };
}
/** Kept, approved in all its languages and published. */
export async function publish(place: Place, id: string, revision: StoredRevision) {
	await place.keep(id, revision);
	await place.decide(id, ...(await Promise.all(revision.words.map((w) => approval(id, revision, w.locale)))), await publication(id, revision));
}
export const withdrawal = (revision: number, locale?: Locale): Decision =>
	locale ? { revision, about: 'approval', locale, given: false } : { revision, about: 'publication', given: false };
export const sentencesOf = (article: { words: ArticleWords[] }) => article.words.map((w) => w.texts['kept-summary']![0]);
