import { problemsOf, publishedOf, type Article, type PublishedArticle } from '../../contracts/articles.ts';

/**
 * Where the articles come from. Where approved ones will be stored is not decided: another place needs only
 * another function that makes one of these. Like a PageSource it never returns what readers may not see.
 */
export interface ArticleSource {
	/** Invented articles. The pages say so. */
	readonly sample: boolean;
	articles(view: Article['view']): Promise<PublishedArticle[]>;
}

export const createArticleSource = (articles: Article[], sample = false): ArticleSource => ({
	sample,
	articles: async (view) =>
		articles.flatMap((a) => (a.view === view && problemsOf(a).length === 0 && publishedOf(a)) || [])
});
/** Beside a real release there must be no invented article. */
export const noArticles = createArticleSource([]);
