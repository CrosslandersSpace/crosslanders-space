import { placePath } from '../contracts/links.ts';
import type { Locale } from '../contracts/locales.ts';
import { isUnspaced, searchKey } from '../contracts/search-key.ts';
import { viewById, type ViewId } from '../contracts/views.ts';
import { ITEM_KINDS } from '../contracts/web.ts';
import { said } from '../languages/plaza.ts';
import { unmarked } from '../languages/mark.ts';
import type { Messages } from '../messages.ts';
import { PLAYER_WORDS, type Wanted } from '../player-words.ts';
import { TALK } from '../waystation/talk.ts';
import { showArticles, type ShownBlock } from './editorial/show.ts';
import { ArticlesUnavailable, type ArticleSource } from './editorial/source.ts';
import { textsOf, type PageTexts } from './read-model/read.ts';
import type { SiteSearchContent } from './read-model/site-search.ts';
import type { PageSource } from './read-model/source.ts';
import type { Section } from './read-model/systems.ts';

/**
 * What this site itself says about the typed words: an answer of a resident, a question that it answers, or the list
 * where such things stand. The names of the game are the other results; without this a word like "reset" found nothing.
 */
export type SiteAnswer = { href: string; title: string; /** Of the title and the answer, if it is not the one of the page. */ lang?: Locale } & (
	/** `says`: the answer at once. */
	{ says: string | Extract<ShownBlock, { kind: 'text' }>['parts'] } | { says?: undefined }
);
export type SiteAnswers = { answers: SiteAnswer[]; /** Of the things that the answers name. */ texts: PageTexts };
/** More would stand in the way of the things that were found. */
export const MOST_ANSWERS = 3;

type Entry = SiteAnswer & { words?: Wanted; /** What it says, to be searched. */ body: string; question?: string };

type Listed = { view: ViewId; section?: Section; query?: string; title?: (m: Messages) => string; words?: Wanted };
export const LISTS: Listed[] = [
	{ view: 'G08', section: 'houses', words: 'houses' },
	{ view: 'G06', section: 'currencies', words: 'currencies' },
	{ view: 'G06' },
	{ view: 'G07', section: 'resources' },
	{ view: 'G07', section: 'harvest' },
	{ view: 'G10', words: 'festivals' },
	{ view: 'G10', section: 'tournaments' },
	{ view: 'G11', section: 'landmarks', words: 'landmarks' },
	{ view: 'G11', section: 'mounts', words: 'mounts' },
	{ view: 'G12', section: 'emotes', words: 'emotes' },
	{ view: 'G13', section: 'controls', words: 'controls' },
	{ view: 'G09', section: 'offerings' },
	{ view: 'G05' },
	{ view: 'G04' },
	{ view: 'I04V', query: '?for=outfit', title: (m) => m.fashion.enter, words: 'outfit' },
	// What is the same list under another name is not offered twice.
	...ITEM_KINDS.filter((kind) => kind !== 'emote' && kind !== 'other').map((kind): Listed => ({ view: 'I01V', query: `?kind=${kind}`, title: (m) => m.item.kinds[kind], ...(kind === 'dye' && { words: 'dye' as const }) }))
];

/** Whether a word of the text begins with this one. In a script without spaces it can begin anywhere. */
const hasWord = (text: string, word: string) => (isUnspaced(word) ? text.includes(word) : ` ${text.replace(/[^\p{L}\p{N}]+/gu, ' ')}`.includes(` ${word}`));
/** Too short to say what is meant, if it only stands somewhere. */
const isShort = (word: string) => [...word].length < (isUnspaced(word) ? 2 : 4);
/** One such sign is a whole word: a storm, a house. */
const isSign = (word: string) => /^\p{Script=Han}$/u.test(word);

/** How well it fits; 0: not at all. `alone`: no name has the text in it, so a part of what was typed is enough. */
function fitOf(typed: string, { title, body, words, question }: Entry, locale: Locale, alone: boolean): number {
	const name = searchKey(unmarked(title));
	const own = words ? [...new Set([PLAYER_WORDS[words][locale] ?? '', ...(locale === 'es-ES' ? [PLAYER_WORDS[words].es ?? ''] : []), PLAYER_WORDS[words].en ?? ''].flatMap((w) => w.split(', ')))].filter(Boolean).map(searchKey) : [];
	if (name === typed || own.includes(typed)) return 5;
	if (alone && own.some((w) => hasWord(typed, w))) return 4;
	if ((!isShort(typed) || isSign(typed)) && hasWord(name, typed)) return 3;
	if (alone && !isShort(name) && hasWord(typed, name)) return 2;
	// Where the typed name exists, a resident who only mentions it is no answer to it.
	return (alone || question !== undefined) && !isShort(typed) && hasWord(searchKey(unmarked(body)), typed) ? 1 : 0;
}

/** null: there is nothing to add to what was found. */
export async function readSiteAnswers(source: PageSource, articles: ArticleSource, { conditions, asked, tooLong, paging, total, results, texts: found }: SiteSearchContent, locale: Locale, m: Messages): Promise<SiteAnswers | null> {
	const typed = searchKey(asked ?? conditions.text);
	if (typed === '' || tooLong || conditions.type !== null || paging.page > 1) return null;
	const at = (view: ViewId) => `/${locale}/${viewById(view).path}`;
	const asks = (['start', 'world'] as const).flatMap((place) =>
		(TALK[place].asks ?? []).map(({ id, ask, answer }): Entry => {
			const says = said(answer, locale);
			return { href: `${at(place === 'start' ? 'G01' : 'G14')}?ask=${id}`, title: said(ask, locale), says, body: says, ...(id in PLAYER_WORDS && { words: id as Wanted }) };
		})
	);
	const lists = LISTS.map(({ view, section, query, title, words }): Entry => ({
		href: at(view) + (query ?? (section ? `?list=${section}` : '')),
		title: title?.(m) ?? (section ? m.systems.sections[section] : said(viewById(view).title, locale)),
		body: '',
		...(words && { words })
	}));
	// What was found is there without the articles too.
	const written = await articles.articles('C01').catch((problem: unknown) => {
		if (problem instanceof ArticlesUnavailable) return [];
		throw problem;
	});
	const questions = written.map((q): Entry => {
		const words = [locale, 'en', 'ja'].flatMap((l) => q.words.find((w) => w.locale === l) ?? [])[0]!;
		return { href: `${at('C01')}?ask=${q.id}`, title: words.title, body: words.texts[q.summary.id]!.filter((p) => typeof p === 'string').join(''), question: q.id };
	});
	const fitting = [...asks, ...lists, ...questions]
		.map((entry) => ({ entry, fit: fitOf(typed, entry, locale, total === 0) }))
		.filter(({ fit }) => fit > 0)
		.sort((a, b) => b.fit - a.fit)
		.slice(0, MOST_ANSWERS)
		.map(({ entry }) => entry);
	const shown = await showArticles(source, fitting.flatMap(({ question }) => written.filter((q) => q.id === question)).map((article) => ({ article, sections: null })), locale);
	const answers = fitting.map(({ href, title, says, question }): SiteAnswer => {
		const own = shown.find((a) => a.id === question);
		if (!own) return { href, title, ...(says !== undefined && { says }) };
		return { href, title: own.title, ...(own.lang !== locale && { lang: own.lang }), ...(own.summary.kind === 'text' && { says: own.summary.parts }) };
	});
	const festival = results[0]?.ref.type === 'quest' ? await festivalOf(source, found, typed, locale) : null;
	const texts = await textsOf(source, [shown], [], locale);
	if (festival) return { answers: [festival, ...answers].slice(0, MOST_ANSWERS), texts };
	return answers.length > 0 ? { answers, texts } : null;
}

/** A festival has no page of its own, so the search has only the quest of its name. */
async function festivalOf(source: PageSource, { texts }: PageTexts, typed: string, locale: Locale): Promise<SiteAnswer | null> {
	if (!texts.some((t) => t.ref.type === 'quest' && t.field === 'name' && searchKey(t.text) === typed)) return null;
	const refs = (await source.progressions()).filter((p) => p.progressionKind === 'festival').map((p) => ({ type: 'progression' as const, id: p.id }));
	const names = await textsOf(source, refs.map((ref) => ({ ref })), [], locale);
	const name = names.texts.find((t) => t.ref.type === 'progression' && t.field === 'name' && searchKey(t.text) === typed);
	const place = name && names.places.find((p) => p.progression === name.ref.id);
	return place ? { href: placePath(place, locale), title: name.text, ...(name.fallback && { lang: name.fallback }) } : null;
}
