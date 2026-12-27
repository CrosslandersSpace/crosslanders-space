import { WORLD_TOPICS, type WorldTopic } from '../../contracts/articles.ts';
import type { Locale } from '../../contracts/locales.ts';
import { textsOf, type PageTexts } from '../read-model/read.ts';
import type { PageSource } from '../read-model/source.ts';
import { showArticles, type ShownArticle } from './show.ts';
import type { ArticleSource } from './source.ts';

export type WorldContent = {
	kind: 'world';
	sample: boolean;
	texts: PageTexts;
} & (
	| { article: null; topics: { topic: WorldTopic; articles: ShownArticle[] }[] }
	/** `step` null: nothing of the story. `steps`: all that can be chosen, which is all a reader learns of the others. */
	| { article: ShownArticle; topic: WorldTopic; step: string | null; steps: { id: string; title: string }[] }
);
export type WorldPlace = { article: string | null; step: string | null };

export const readWorldPlace = (params: URLSearchParams): WorldPlace => ({ article: params.get('article'), step: params.get('step') });

/** null: there is no such article or step. An article that is not approved gets the same answer. */
export async function readWorld(
	articles: ArticleSource,
	source: PageSource,
	place: WorldPlace,
	locale: Locale
): Promise<WorldContent | null> {
	const all = await articles.articles('G14');
	const { sample } = articles;
	if (place.article === null) {
		if (place.step !== null) return null;
		const shown = await showArticles(source, all.map((article) => ({ article, sections: null })), locale);
		const topics = WORLD_TOPICS.map((topic) => ({ topic, articles: shown.filter((_, i) => all[i]!.topic === topic) }));
		return { kind: 'world', sample, article: null, topics, texts: await textsOf(source, topics, [], locale) };
	}
	const article = all.find((a) => a.id === place.article);
	if (!article || (place.step !== null && !article.steps.includes(place.step))) return null;
	const chosen = place.step === null ? [] : article.steps.slice(0, article.steps.indexOf(place.step) + 1);
	const sections = article.sections.filter((s) => s.step === undefined || chosen.includes(s.step));
	const shown = (await showArticles(source, [{ article, sections }], locale))[0]!;
	const words = article.words.find((w) => w.locale === shown.lang)!;
	const steps = article.steps.map((id) => ({ id, title: words.steps![id]! }));
	return { kind: 'world', sample, article: shown, topic: article.topic, step: place.step, steps, texts: await textsOf(source, shown, [], locale) };
}
