import { QUESTION_TOPICS, type QuestionTopic } from '../../contracts/articles.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { Target } from '../../contracts/web.ts';
import { textsOf, type PageTexts } from '../read-model/read.ts';
import type { PageSource } from '../read-model/source.ts';
import { showArticles, targetsOf, type ShownArticle } from './show.ts';
import type { ArticleSource } from './source.ts';

export type ShownQuestion = ShownArticle & { sources: Target[] };
export type QuestionsContent = {
	kind: 'questions';
	sample: boolean;
	/** Only topics with a question. All of it is of this site; questions of players would be another list. */
	topics: { topic: QuestionTopic; questions: ShownQuestion[] }[];
	texts: PageTexts;
};
export async function readQuestions(articles: ArticleSource, source: PageSource, locale: Locale): Promise<QuestionsContent> {
	const all = await articles.articles('C01');
	const shown = await showArticles(source, all.map((article) => ({ article, sections: article.sections })), locale);
	const targetOf = await targetsOf(source, all.flatMap((a) => a.sources));
	const topics = QUESTION_TOPICS.map((topic) => ({
		topic,
		questions: shown.flatMap((s, i) => (all[i]!.topic === topic ? [{ ...s, sources: all[i]!.sources.map(targetOf) }] : []))
	})).filter((t) => t.questions.length > 0);
	return { kind: 'questions', sample: articles.sample, topics, texts: await textsOf(source, topics, [], locale) };
}
