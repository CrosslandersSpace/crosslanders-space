import { GUIDE_PLACES, type GuidePlace } from '../../contracts/articles.ts';
import type { Locale } from '../../contracts/locales.ts';
import { TALK } from '../../waystation/talk.ts';
import { textsOf, type PageTexts } from '../read-model/read.ts';
import type { PageSource } from '../read-model/source.ts';
import { aboutSteps, readFirstSteps, stepsOf, tellSteps, type FirstSteps } from './first-steps.ts';
import { showArticles, type ShownArticle } from './show.ts';
import type { ArticleSource } from './source.ts';

export type GuideContent = {
	kind: 'guide';
	sample: boolean;
	/** The one that the page is about. null: all of them, with their summaries. */
	place: GuidePlace | null;
	places: { place: GuidePlace; articles: ShownArticle[] }[];
	/** What to do next. Only where no place is chosen. null: this release has no guidance of the game. */
	path: FirstSteps | null;
	/** What is asked for on this page. */
	at: GuideStep;
	texts: PageTexts;
};
const SHOWS = ['next', 'path', 'more', 'places', 'open', 'beside', 'waiting', 'lists'] as const;
/** `ask`: a question of the resident. `after`: the quest that the reader has finished. All null: nothing yet. */
export type GuideStep = { ask: string | null; show: (typeof SHOWS)[number] | null; after: string | null };
/** null: there is no such step. */
export function readGuideStep(params: URLSearchParams): GuideStep | null {
	const [ask, wanted, after] = [params.get('ask'), params.get('show'), readFinished(params)];
	const show = wanted === null ? null : SHOWS.find((s) => s === wanted);
	if (show === undefined || after === undefined || [ask, show, after, params.get('place')].filter((v) => v !== null).length > 1) return null;
	return ask !== null && !TALK.start.asks!.some((a) => a.id === ask) ? null : { ask, show, after };
}

/** `place` null: the path, and all places with the summaries alone. `after`: the quest on the path that the reader has finished. */
export async function readGuide(
	articles: ArticleSource,
	source: PageSource,
	place: GuidePlace | null,
	locale: Locale,
	after: string | null = null,
	at: GuideStep = { ask: null, show: null, after }
): Promise<GuideContent> {
	const all = (await articles.articles('G01')).filter((a) => place === null || a.place === place);
	const path = place === null ? await readFirstSteps(source, after) : null;
	const steps = path ? stepsOf(path) : [];
	const read = await showArticles(source, all.map((article) => ({ article, sections: place === null ? aboutSteps(article, steps) : article.sections })), locale);
	tellSteps(steps, all.map((article, i) => ({ article, place: article.place, shown: read[i]! })));
	const shown = place === null ? read.map((a) => ({ ...a, sections: null })) : read;
	const places = GUIDE_PLACES.filter((p) => place === null || p === place).map((p) => ({
		place: p,
		articles: shown.filter((_, i) => all[i]!.place === p)
	}));
	// The hints and descriptions of the game are texts of these quests.
	const own = path ? [path.guide, ...steps.map((s) => s.ref)] : [];
	return { kind: 'guide', sample: articles.sample, place, places, path, at, texts: await textsOf(source, [places, path], own, locale) };
}

/** The quest that the reader has finished, from the address. undefined: that cannot be one. An address of an older release can name one that is no longer on the path. */
function readFinished(params: URLSearchParams): string | null | undefined {
	const after = params.get('after');
	return after === null || /^[1-9][0-9]{0,15}$/.test(after) ? after : undefined;
}

/** undefined: the address chooses none. null: there is no such place. */
export function readGuidePlace(params: URLSearchParams): GuidePlace | null | undefined {
	const wanted = params.get('place');
	return wanted === null ? undefined : (GUIDE_PLACES.find((p) => p === wanted) ?? null);
}
