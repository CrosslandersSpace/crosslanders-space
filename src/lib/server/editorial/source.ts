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
	 * not kept: neither the build nor the release would tell that an approval was withdrawn.
	 */
	readonly inBuild: boolean;
	articles<V extends Article['view']>(view: V): Promise<Published<Extract<Article, { view: V }>>[]>;
}

export const createArticleSource = (articles: Article[], sample = false): ArticleSource => ({
	sample,
	inBuild: true,
	articles: async <V extends Article['view']>(view: V) =>
		articles
			.filter((a): a is Extract<Article, { view: V }> => a.view === view && problemsOf(a).length === 0)
			.flatMap((a) => publishedOf(a) ?? [])
});
/** Beside a real release there must be no invented article. */
export const noArticles = createArticleSource([]);

/** `outside`: something was read by now that is not part of the build. For one request. */
export function watched(source: ArticleSource): ArticleSource & { outside(): boolean } {
	let outside = false;
	return {
		sample: source.sample,
		inBuild: source.inBuild,
		articles: (view) => {
			if (!source.inBuild) outside = true;
			return source.articles(view);
		},
		outside: () => outside
	};
}
