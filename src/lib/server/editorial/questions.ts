import { QUESTION_TOPICS, readRef, type QuestionArticle, type QuestionTopic } from '../../contracts/articles.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { EntityRef, Target } from '../../contracts/web.ts';
import { MAX_RESULTS, readText, SEARCH_TYPES } from '../../search-address.ts';
import { entityKey } from '../read-model/lists.ts';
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
	/** The thing that is asked about. One that this release does not have looks like any other of which there is no question. */
	at: Target | null;
	/** The IDs of the questions about it, or about something whose name has the text in it, in any language. */
	about: string[];
	texts: PageTexts;
};
export type QuestionPlace = { ask: string | null; topic: QuestionTopic | null; show: 'topics' | 'players' | null; /** Looked for in the questions and answers. */ text: string | null; about: EntityRef | null };
const NOWHERE: QuestionPlace = { ask: null, topic: null, show: null, text: null, about: null };
/** null: there is no such place. */
export function readQuestionPlace(params: URLSearchParams): QuestionPlace | null {
	const [ask, wanted, shown] = [params.get('ask'), params.get('topic'), params.get('show')];
	const topic = wanted === null ? null : QUESTION_TOPICS.find((t) => t === wanted);
	const show = shown === null ? null : (['topics', 'players'] as const).find((s) => s === shown);
	const text = params.has('q') ? readText(params).text : null;
	const thing = params.get('about');
	const about = thing === null ? null : readRef(thing);
	if (topic === undefined || show === undefined || (thing !== null && about === null) || [ask, topic, show, text, about].filter((v) => v !== null).length > 1) return null;
	return { ask, topic, show, text, about };
}
/** Which of the questions are about what is asked for. Only a search for a text looks at names, and only at those of things that some question is about. */
async function foundAbout(all: Pick<QuestionArticle, 'id' | 'about'>[], source: PageSource, locale: Locale, { text, about }: QuestionPlace): Promise<string[]> {
	const withOne = (keys: Set<string>) => all.filter((a) => a.about?.some((ref) => keys.has(entityKey(ref)))).map((a) => a.id);
	if (about) return withOne(new Set([entityKey(about)]));
	const types = SEARCH_TYPES.filter((type) => all.some((a) => a.about?.some((ref) => ref.type === type)));
	if (!text || types.length === 0) return [];
	const { hits } = await source.search.find({ text, types, categories: [], method: null, locale, offset: 0, limit: MAX_RESULTS, bare: true });
	return withOne(new Set(hits.map((h) => entityKey(h.ref))));
}
/** null: there is no such question. */
export async function readQuestions(articles: ArticleSource, source: PageSource, locale: Locale, place: QuestionPlace = NOWHERE): Promise<QuestionsContent | null> {
	const all = await articles.articles('C01');
	if (place.ask !== null && !all.some((a) => a.id === place.ask)) return null;
	const shown = await showArticles(source, all.map((article) => ({ article, sections: article.sections })), locale);
	const targetOf = await targetsOf(source, [...all.flatMap((a) => a.sources), ...(place.about ? [place.about] : [])]);
	// Whether a thing is withdrawn or never was there is nothing to tell somebody who only has its number.
	const known = place.about && targetOf(place.about);
	const at: Target | null = known && known.state !== 'resolved' ? { state: 'unresolved' } : known;
	const about = at?.state === 'unresolved' ? [] : await foundAbout(all, source, locale, place);
	const topics = QUESTION_TOPICS.map((topic) => ({
		topic,
		questions: shown.flatMap((s, i) => (all[i]!.topic === topic ? [{ ...s, sources: all[i]!.sources.map(targetOf) }] : []))
	})).filter((t) => t.questions.length > 0);
	return { kind: 'questions', sample: articles.sample, topics, place, at, about, texts: await textsOf(source, [topics, at], [], locale) };
}
