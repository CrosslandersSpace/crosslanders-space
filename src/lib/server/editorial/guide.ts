import { GUIDE_PLACES, type GuidePlace } from '../../contracts/articles.ts';
import type { Locale } from '../../contracts/locales.ts';
import { TALK } from '../../waystation/talk.ts';
import { textsOf, type PageTexts } from '../read-model/read.ts';
import type { PageSource } from '../read-model/source.ts';
import { showArticles, type ShownArticle } from './show.ts';
import type { ArticleSource } from './source.ts';

export type GuideContent = {
	kind: 'guide';
	sample: boolean;
	/** The one that the page is about. null: all of them, with their summaries. */
	place: GuidePlace | null;
	places: { place: GuidePlace; articles: ShownArticle[] }[];
	/** What is asked for on this page. */
	at: GuideStep;
	texts: PageTexts;
};
const SHOWS = ['places', 'lists'] as const;
/** `ask`: a question of the resident. All null: nothing yet. */
export type GuideStep = { ask: string | null; show: (typeof SHOWS)[number] | null };
/** null: there is no such step. */
export function readGuideStep(params: URLSearchParams): GuideStep | null {
	const [ask, wanted] = [params.get('ask'), params.get('show')];
	const show = wanted === null ? null : SHOWS.find((s) => s === wanted);
	if (show === undefined || [ask, show, params.get('place')].filter((v) => v !== null).length > 1) return null;
	return ask !== null && !TALK.start.asks!.some((a) => a.id === ask) ? null : { ask, show };
}

/** `place` null: all places with the summaries alone. */
export async function readGuide(articles: ArticleSource, source: PageSource, place: GuidePlace | null, locale: Locale, at: GuideStep = { ask: null, show: null }): Promise<GuideContent> {
	const all = (await articles.articles('G01')).filter((a) => place === null || a.place === place);
	const shown = await showArticles(source, all.map((article) => ({ article, sections: place === null ? null : article.sections })), locale);
	const places = GUIDE_PLACES.filter((p) => place === null || p === place).map((p) => ({
		place: p,
		articles: shown.filter((_, i) => all[i]!.place === p)
	}));
	return { kind: 'guide', sample: articles.sample, place, places, at, texts: await textsOf(source, places, [], locale) };
}

/** undefined: the address chooses none. null: there is no such place. */
export function readGuidePlace(params: URLSearchParams): GuidePlace | null | undefined {
	const wanted = params.get('place');
	return wanted === null ? undefined : (GUIDE_PLACES.find((p) => p === wanted) ?? null);
}
