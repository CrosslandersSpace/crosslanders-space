import type { Locale } from '../contracts/locales.ts';
import type { MESSAGES } from '../messages.ts';
import { de, dePlaza } from './de.ts';
import type { Missing, Partly } from './fill.ts';
import { ko, koPlaza } from './ko.ts';
import type { Plaza, PlazaWords } from './plaza.ts';

/*
 * The words of the interface in the languages beside English and Japanese, one file for each. Nobody who speaks these
 * languages has read them yet (docs/languages.md). Whoever adds a word in English does not have to translate it: its place goes
 * into OPEN, and until somebody translates it, it stands there in English.
 */
type English = Omit<(typeof MESSAGES)['en'], 'tag' | 'site'>;
export type InterfaceWords = Partly<English>;

/** What may be English for now, for every language: whole parts, or single words by their place (`part.word`). */
export const OPEN = [
	// Words of the law: they stay so until somebody who knows them has read them.
	'rights', 'aboutSite', 'footer.rights', 'footer.aboutText',
	// The articles themselves are in Japanese and English.
	'articles', 'stories', 'dialogue',
	// Partly said by scripts, which know Japanese and English only.
	'boards', 'fashion', 'records',
	// Of these every language has the words that most pages show, and the long notes are English.
	'guidance', 'listed', 'periods', 'questMap', 'recorded', 'seen', 'systems'
] as const;
type Open = (typeof OPEN)[number] | `${(typeof OPEN)[number]}.${string}`;

/** An error at `missing` names the words that have to be translated or to be named in OPEN. */
type Checked<All, Own, But> = [Exclude<Missing<All, Own>, But>] extends [never] ? Own : { missing: Exclude<Missing<All, Own>, But> };
const words = <Own extends InterfaceWords>(own: Own & Checked<English, Own, Open>): InterfaceWords => own;
const plaza = <Own extends PlazaWords>(own: Own & Checked<Plaza, Own, never>): PlazaWords => own;

export const INTERFACE: Partial<Record<Locale, InterfaceWords>> = { de: words(de), ko: words(ko) };
export const PLAZA: Partial<Record<Locale, PlazaWords>> = { de: plaza(dePlaza), ko: plaza(koPlaza) };
