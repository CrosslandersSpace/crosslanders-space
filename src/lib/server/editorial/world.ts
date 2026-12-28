import { WORLD_TOPICS, type WorldTopic } from '../../contracts/articles.ts';
import type { Locale } from '../../contracts/locales.ts';
import { textsOf, type PageTexts } from '../read-model/read.ts';
import type { AssetSource } from '../assets/source.ts';
import type { PageSource } from '../read-model/source.ts';
import { portraitsOf, readStory, readTellers, type Stories, type Story } from './stories.ts';
import { showArticles, type ShownArticle } from './show.ts';
import type { ArticleSource } from './source.ts';

export type WorldContent = {
	kind: 'world';
	sample: boolean;
	texts: PageTexts;
} & (
	| { article: null; story: null; topics: { topic: WorldTopic; articles: ShownArticle[] }[]; stories: Stories }
	/** Its titles can give it away: only here are they sent. */
	| { article: null; story: Story }
	/** `step` null: nothing of the story. `steps`: all that can be chosen, which is all a reader learns of the others. */
	| { article: ShownArticle; story: null; topic: WorldTopic; step: string | null; steps: { id: string; title: string }[] }
);
export type WorldPlace = { article: string | null; step: string | null; story: string | null };

export const readWorldPlace = (params: URLSearchParams): WorldPlace => ({ article: params.get('article'), step: params.get('step'), story: params.get('story') });

/** null: there is no such article or step. An article that is not approved gets the same answer. */
export async function readWorld(
	articles: ArticleSource,
	source: PageSource,
	assets: AssetSource,
	place: WorldPlace,
	locale: Locale
): Promise<WorldContent | null> {
	const all = await articles.articles('G14');
	const { sample } = articles;
	if (place.story !== null) {
		if (place.article !== null || place.step !== null) return null;
		const story = await readStory(source, await portraitsOf(assets), place.story, locale);
		return story && { kind: 'world', sample: false, article: null, story, texts: await textsOf(source, story, story.of ? [story.of] : [], locale) };
	}
	if (place.article === null) {
		if (place.step !== null) return null;
		const stories = await readTellers(source, await portraitsOf(assets), locale);
		const shown = await showArticles(source, all.map((article) => ({ article, sections: null })), locale);
		const topics = WORLD_TOPICS.map((topic) => ({ topic, articles: shown.filter((_, i) => all[i]!.topic === topic) }));
		return { kind: 'world', sample, article: null, story: null, topics, stories, texts: await textsOf(source, topics, stories.tellers.map((t) => t.ref), locale) };
	}
	const article = all.find((a) => a.id === place.article);
	if (!article || (place.step !== null && !article.steps.includes(place.step))) return null;
	const chosen = place.step === null ? [] : article.steps.slice(0, article.steps.indexOf(place.step) + 1);
	const sections = article.sections.filter((s) => s.step === undefined || chosen.includes(s.step));
	const shown = (await showArticles(source, [{ article, sections }], locale))[0]!;
	const words = article.words.find((w) => w.locale === shown.lang)!;
	const steps = article.steps.map((id) => ({ id, title: words.steps![id]! }));
	return { kind: 'world', sample, article: shown, story: null, topic: article.topic, step: place.step, steps, texts: await textsOf(source, shown, [], locale) };
}
