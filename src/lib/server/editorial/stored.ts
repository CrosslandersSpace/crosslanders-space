import { ORIGINAL, problemsOf, publishedOf, type Article, type ArticleWords, type GuideArticle, type Published, type QuestionArticle, type WorldArticle } from '../../contracts/articles.ts';
import { isLocale, LOCALES, type Locale } from '../../contracts/locales.ts';
import { ArticlesUnavailable, type ArticleSource } from './source.ts';

/*
 * Articles that are kept outside of the build. A store only keeps things and gives back all of them; what of it
 * readers may see is decided here, once for every store. The README has the rules, "Where articles are kept".
 */

export type Structure = Omit<GuideArticle, 'id' | 'revision' | 'words'> | Omit<WorldArticle, 'id' | 'revision' | 'words'> | Omit<QuestionArticle, 'id' | 'revision' | 'words'>;
export type StoredWords = Omit<ArticleWords, 'revision' | 'approval'>;
export type StoredRevision = { revision: number; structure: Structure; words: StoredWords[] };
/**
 * Decisions are added and never changed: a later one goes before an earlier one about the same thing.
 * `approval` is of the words in one language, `publication` of the whole revision; neither is the other.
 * `content`: what was decided about, as `contentOf` spells it. A withdrawal holds whatever the content is.
 */
export type Decision = { revision: number } & ({ about: 'approval'; locale: Locale } | { about: 'publication' }) &
	({ given: true; content: string } | { given: false });
export type StoredArticle = {
	id: string;
	/** In no order. What cannot be read is left out, and is never shown then. */
	revisions: StoredRevision[];
	/** The oldest first. null: some of them cannot be read. One of those may be a withdrawal. */
	decisions: Decision[] | null;
};
/** Something that cannot be read. Without any words of it. */
export type Fault = { article: string | null; revision: number | null; code: string };

/** The contract of a place for articles. `tests/fixtures/article-store.ts` has the tests that every one must pass. */
export interface ArticleStore {
	/**
	 * Everything as it is now, never from a memory of its own: a withdrawal counts from the next request on.
	 * Fails if the place cannot be reached. It must not answer with less instead.
	 */
	read(): Promise<{ articles: StoredArticle[]; faults: Fault[] }>;
}

/** The same for the same content, whatever the order of the fields. */
export async function digestOf(value: unknown): Promise<string> {
	const spelled = JSON.stringify(value, (_, v: unknown) =>
		typeof v === 'object' && v !== null && !Array.isArray(v)
			? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
			: v
	);
	const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(spelled));
	return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * What a decision about words in one language is about: the structure, the original and these words. If any of
 * them is changed, the approval is no longer one of what is there. null: there are no such words, or no original.
 */
export async function contentOf(id: string, { revision, structure, words }: StoredRevision, locale: Locale): Promise<string | null> {
	const original = words.find((w) => w.locale === ORIGINAL);
	const own = words.find((w) => w.locale === locale);
	return original && own ? digestOf({ id, revision, structure, original, own }) : null;
}

export const STANDINGS = ['given', 'none', 'withdrawn', 'changed'] as const;
/** `none`: nobody decided yet. `changed`: it was given for something else than what is there now. */
export type Standing = (typeof STANDINGS)[number];
type Subject = { about: 'approval'; locale: Locale } | { about: 'publication' };
/** `publication` is given for the content of the original. */
export function standingOf(decisions: Decision[], revision: number, subject: Subject, content: string | null): Standing {
	const last = decisions.findLast(
		(d) =>
			d.revision === revision &&
			d.about === subject.about &&
			(d.about === 'publication' || subject.about === 'publication' || d.locale === subject.locale)
	);
	if (!last) return 'none';
	if (!last.given) return 'withdrawn';
	return last.content === content ? 'given' : 'changed';
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const areTexts = (value: unknown) => isRecord(value) && Object.values(value).every((v) => typeof v === 'string');
/** Whether something that was read has the form of words. What is in them is for `problemsOf`. */
export function isWords(value: unknown): value is StoredWords {
	if (!isRecord(value) || !isLocale(value.locale) || typeof value.title !== 'string') return false;
	const { titles, texts, steps } = value;
	const isPart = (p: unknown) => typeof p === 'string' || (isRecord(p) && isRecord(p.term));
	return areTexts(titles) && (steps === undefined || areTexts(steps)) && isRecord(texts) && Object.values(texts).every((t) => Array.isArray(t) && t.every(isPart));
}

/** Why an article is not shown. */
export const REASONS = [
	/** No revision of it was ever published. */
	'not_published',
	/** The publication of the newest one was withdrawn, or the approval of its original. */
	'withdrawn',
	/** The newest one is no longer what was decided about. */
	'changed',
	/** The original of the newest one is not approved. */
	'not_approved',
	/** The newest one is not there, or cannot be read. */
	'revision_missing',
	/** Not all decisions can be read. */
	'decisions_not_readable',
	/** `problemsOf` has something against it. */
	'mistake'
] as const;
export type Standings = { id: string } & (
	| { article: Published<Article>; because: null; problems: [] }
	| { article: null; because: (typeof REASONS)[number]; problems: string[] }
);

/**
 * What readers may see of one article. It is always the newest revision that was ever published, or nothing:
 * after a withdrawal an older one does not come back by itself.
 */
export async function shownOf({ id, revisions, decisions }: StoredArticle): Promise<Standings> {
	const not = (because: (typeof REASONS)[number], problems: string[] = []): Standings => ({ id, article: null, because, problems });
	if (!decisions) return not('decisions_not_readable');
	const published = decisions.filter((d) => d.about === 'publication' && d.given).map((d) => d.revision);
	if (published.length === 0) return not('not_published');
	const newest = Math.max(...published);
	const stored = revisions.find((r) => r.revision === newest);
	if (!stored) return not(standingOf(decisions, newest, { about: 'publication' }, null) === 'withdrawn' ? 'withdrawn' : 'revision_missing');

	const approvalOf = async (of: StoredRevision, locale: Locale) =>
		standingOf(decisions, of.revision, { about: 'approval', locale }, await contentOf(id, of, locale));
	const publication = standingOf(decisions, newest, { about: 'publication' }, await contentOf(id, stored, ORIGINAL));
	const approval = await approvalOf(stored, ORIGINAL);
	for (const standing of [publication, approval]) if (standing === 'withdrawn' || standing === 'changed') return not(standing);
	if (approval === 'none') return not('not_approved');

	const words: ArticleWords[] = [];
	for (const w of stored.words)
		if ((await approvalOf(stored, w.locale)) === 'given') words.push({ ...w, revision: newest, approval: 'approved' });
	// That there is an older translation is said on the page. Its words are not needed for that.
	for (const old of revisions.filter((r) => r.revision < newest).sort((a, b) => b.revision - a.revision))
		for (const { locale } of old.words)
			if (!words.some((w) => w.locale === locale) && (await approvalOf(old, locale)) === 'given')
				words.push({ locale, revision: old.revision, approval: 'approved', title: '', titles: {}, texts: {} });

	// Stores have no order of languages, and the mark must not depend on it.
	words.sort((a, b) => LOCALES.indexOf(a.locale) - LOCALES.indexOf(b.locale));
	const article = { ...stored.structure, id, revision: newest, words } as Article;
	let problems: string[];
	try {
		problems = problemsOf(article);
	} catch {
		// It has not even the form of an article.
		problems = ['not_an_article'];
	}
	const shown = problems.length === 0 ? publishedOf(article) : null;
	return shown ? { id, article: shown, because: null, problems: [] } : not('mistake', problems);
}

/**
 * The articles of a store **for one request**. The store is read once, and only if something asks: all that the
 * request shows is of one moment, and `mark` is of the same one. Only `unchanged` reads it again.
 */
export function openArticles(store: ArticleStore): ArticleSource {
	type State = { shown: Published<Article>[]; mark: string };
	async function readNow(): Promise<State> {
		const { articles } = await store.read().catch((cause: unknown) => {
			throw new ArticlesUnavailable('no articles', { cause });
		});
		const all = await Promise.all(articles.map(shownOf));
		const shown = all.flatMap(({ article }) => article ?? []).sort((a, b) => (a.id < b.id ? -1 : 1));
		return { shown, mark: await digestOf(shown) };
	}
	let state: Promise<State> | undefined;
	const once = () => (state ??= readNow());
	return {
		sample: false,
		inBuild: false,
		articles: async <V extends Article['view']>(view: V) =>
			(await once()).shown.filter((a): a is Published<Extract<Article, { view: V }>> => a.view === view),
		mark: async () => (await once()).mark,
		async unchanged() {
			const before = await once();
			// What is read after a change must not be of the time before it.
			state = readNow();
			return (await state).mark === before.mark;
		}
	};
}
