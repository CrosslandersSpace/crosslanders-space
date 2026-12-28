import { QUESTION_TOPICS, type QuestionTopic } from '../../contracts/articles.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { Target } from '../../contracts/web.ts';
import { readText } from '../../search-address.ts';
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
	/** What of them is asked for; all null: nothing yet. */
	place: QuestionPlace;
	texts: PageTexts;
};
export type QuestionPlace = { ask: string | null; topic: QuestionTopic | null; show: 'topics' | 'players' | null; /** Looked for in the questions and answers. */ text: string | null };
const NOWHERE: QuestionPlace = { ask: null, topic: null, show: null, text: null };
/** null: there is no such place. */
export function readQuestionPlace(params: URLSearchParams): QuestionPlace | null {
	const [ask, wanted, shown] = [params.get('ask'), params.get('topic'), params.get('show')];
	const topic = wanted === null ? null : QUESTION_TOPICS.find((t) => t === wanted);
	const show = shown === null ? null : (['topics', 'players'] as const).find((s) => s === shown);
	const text = params.has('q') ? readText(params).text : null;
	if (topic === undefined || show === undefined || [ask, topic, show, text].filter((v) => v !== null).length > 1) return null;
	return { ask, topic, show, text };
}
/** null: there is no such question. */
export async function readQuestions(articles: ArticleSource, source: PageSource, locale: Locale, place: QuestionPlace = NOWHERE): Promise<QuestionsContent | null> {
	const all = await articles.articles('C01');
	if (place.ask !== null && !all.some((a) => a.id === place.ask)) return null;
	const shown = await showArticles(source, all.map((article) => ({ article, sections: article.sections })), locale);
	const targetOf = await targetsOf(source, all.flatMap((a) => a.sources));
	const topics = QUESTION_TOPICS.map((topic) => ({
		topic,
		questions: shown.flatMap((s, i) => (all[i]!.topic === topic ? [{ ...s, sources: all[i]!.sources.map(targetOf) }] : []))
	})).filter((t) => t.questions.length > 0);
	return { kind: 'questions', sample: articles.sample, topics, place, texts: await textsOf(source, topics, [], locale) };
}
