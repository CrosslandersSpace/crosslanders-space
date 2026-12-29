import type { Locale } from '../../contracts/locales.ts';
import { TALK } from '../../waystation/talk.ts';
import { textsOf, type PageTexts } from '../read-model/read.ts';
import type { PageSource } from '../read-model/source.ts';
import { showArticles, type ShownArticle } from './show.ts';
import type { ArticleSource } from './source.ts';

export type GuideContent = {
	kind: 'guide';
	sample: boolean;
	/** What is asked for on this page. */
	at: GuideStep;
	/** All that is written about the mechanism that is asked for. None: the resident answers alone. */
	articles: ShownArticle[];
	texts: PageTexts;
};
const SHOWS = ['lists'] as const;
/** `ask`: a question of the resident, one of the mechanisms or another. All null: nothing yet. */
export type GuideStep = { ask: string | null; show: (typeof SHOWS)[number] | null };
/** null: there is no such step. */
export function readGuideStep(params: URLSearchParams): GuideStep | null {
	const [ask, wanted] = [params.get('ask'), params.get('show')];
	const show = wanted === null ? null : SHOWS.find((s) => s === wanted);
	if (show === undefined || params.has('place') || (ask !== null && show !== null)) return null;
	return ask !== null && !TALK.start.asks!.some((a) => a.id === ask) ? null : { ask, show };
}

export async function readGuide(articles: ArticleSource, source: PageSource, locale: Locale, at: GuideStep = { ask: null, show: null }): Promise<GuideContent> {
	const about = at.ask === null ? [] : (await articles.articles('G01')).filter((a) => a.subject === at.ask);
	const shown = await showArticles(source, about.map((article) => ({ article, sections: article.sections })), locale);
	return { kind: 'guide', sample: articles.sample, at, articles: shown, texts: await textsOf(source, shown, [], locale) };
}
