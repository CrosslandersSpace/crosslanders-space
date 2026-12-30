import type { Locale } from '../contracts/locales.ts';
import { VIEWS, type ViewId } from '../contracts/views.ts';
import { PLACES, type PlaceId } from '../waystation/places.ts';
import { FOLK, TALK, type AskId, type FolkName, type HostedId, type Words } from '../waystation/talk.ts';
import type { Partly } from './fill.ts';
import { PLAZA } from './index.ts';
import { marked } from './mark.ts';

/** The words of the plaza and of the menu in one of the other languages. In English and Japanese they stand where they are used. */
export type Plaza = {
	views: Record<ViewId, string>;
	places: Record<PlaceId, { title: string; line: string }>;
	/** `doors`: in their order. */
	talk: { [K in HostedId]: { who: string; hi: string; doors: readonly string[] } & ([AskId<K>] extends [never] ? unknown : { asks: Record<AskId<K>, { ask: string; answer: string }> }) };
	/** Asked about the residents. */
	about: { ask: string; answer: string };
	/** By their English name. */
	folk: Record<FolkName, { who: string; about: string }>;
};
export type PlazaWords = Partly<Plaza>;

type Given = Partial<Record<Locale, string>>;
const byWords = new Map<Words, Given>();
const note = (words: Words, locale: Locale, own: string | undefined) => {
	if (own !== undefined) byWords.set(words, { ...byWords.get(words), [locale]: own });
};
/** When the first of its words is asked for: they can come after the code. */
function noteAll(locale: Locale): void {
	const plaza = PLAZA[locale];
	if (!plaza) return;
	for (const { id, title } of VIEWS) note(title, locale, plaza.views?.[id]);
	for (const { id, title, line } of PLACES) {
		note(title, locale, plaza.places?.[id]?.title);
		note(line, locale, plaza.places?.[id]?.line);
	}
	for (const [place, { who, hi, asks = [], folk, doors }] of Object.entries(TALK)) {
		const own = plaza.talk?.[place as HostedId] as { who?: string; hi?: string; doors?: readonly string[]; asks?: Record<string, { ask?: string; answer?: string }> } | undefined;
		note(who, locale, own?.who);
		note(hi, locale, own?.hi);
		doors.forEach(({ words }, i) => note(words, locale, own?.doors?.[i]));
		for (const { id, ask, answer } of asks) {
			note(ask, locale, own?.asks?.[id]?.ask);
			note(answer, locale, own?.asks?.[id]?.answer);
		}
		if (folk) {
			note(folk.ask, locale, plaza.about?.ask);
			note(folk.answer, locale, plaza.about?.answer);
		}
	}
	for (const { who, about } of FOLK) {
		const own = plaza.folk?.[who.en as FolkName];
		note(who, locale, own?.who);
		note(about, locale, own?.about);
	}
}
const noted = new Set<Locale>();
function own(words: Words, locale: Locale): string | undefined {
	if (!noted.has(locale)) noteAll(locale);
	noted.add(locale);
	return byWords.get(words)?.[locale];
}

/** The words in the language of the reader, or in English, marked. */
export const said = (words: Words, locale: Locale): string => (locale === 'ja' || locale === 'en' ? words[locale] : (own(words, locale) ?? marked(words.en)));
