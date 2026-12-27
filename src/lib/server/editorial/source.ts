import { problemsOf, publishedOf, type Article, type Published } from '../../contracts/articles.ts';

/**
 * Where the articles come from. Where approved ones will be stored is not decided: another place needs only
 * another function that makes one of these. Like a PageSource it never returns what readers may not see.
 */
export interface ArticleSource {
	/** Invented articles. The pages say so. */
	readonly sample: boolean;
	/**
	 * The articles are files of this build, so they change only with it. Otherwise a page with one of them is
	 * only kept under its `mark`: neither the build nor the release would tell that an approval was withdrawn.
	 */
	readonly inBuild: boolean;
	articles<V extends Article['view']>(view: V): Promise<Published<Extract<Article, { view: V }>>[]>;
	/** Another one as soon as readers may see something else. null: this source cannot tell, or the build does. */
	mark(): Promise<string | null>;
	/** Asks again whether the mark is still the same. */
	unchanged(): Promise<boolean>;
}

export const createArticleSource = (articles: Article[], sample = false): ArticleSource => ({
	sample,
	inBuild: true,
	articles: async <V extends Article['view']>(view: V) =>
		articles
			.filter((a): a is Extract<Article, { view: V }> => a.view === view && problemsOf(a).length === 0)
			.flatMap((a) => publishedOf(a) ?? []),
	mark: async () => null,
	unchanged: async () => true
});
/** Beside a real release there must be no invented article. */
export const noArticles = createArticleSource([]);

/** The place of the articles does not answer. That is never the same as "there are none". */
export class ArticlesUnavailable extends Error {}

/** For one request. */
export type WatchedArticles = ArticleSource & {
	/** Something was read by now that is not part of the build. */
	outside(): boolean;
	/** The articles could not be read. */
	failed(): boolean;
};
export function watched(source: ArticleSource): WatchedArticles {
	let outside = false;
	let failed = false;
	const noted = <T>(task: Promise<T>) =>
		task.catch((error: unknown) => {
			failed = true;
			throw error;
		});
	return {
		sample: source.sample,
		inBuild: source.inBuild,
		articles: (view) => {
			if (!source.inBuild) outside = true;
			return noted(source.articles(view));
		},
		mark: () => noted(source.mark()),
		unchanged: () => noted(source.unchanged()),
		outside: () => outside,
		failed: () => failed
	};
}
