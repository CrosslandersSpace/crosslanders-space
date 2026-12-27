import { problemsOf, publishedOf, type Article, type Published } from '../../contracts/articles.ts';

/**
 * Where the articles come from. Where approved ones will be stored is not decided: another place needs only
 * another function that makes one of these. Like a PageSource it never returns what readers may not see.
 */
export interface ArticleSource {
	/** Invented articles. The pages say so. */
	readonly sample: boolean;
	articles<V extends Article['view']>(view: V): Promise<Published<Extract<Article, { view: V }>>[]>;
}

export const createArticleSource = (articles: Article[], sample = false): ArticleSource => ({
	sample,
	articles: async <V extends Article['view']>(view: V) =>
		articles
			.filter((a): a is Extract<Article, { view: V }> => a.view === view && problemsOf(a).length === 0)
			.flatMap((a) => publishedOf(a) ?? [])
});
/** Beside a real release there must be no invented article. */
export const noArticles = createArticleSource([]);
