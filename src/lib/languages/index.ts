import type { Locale } from '../contracts/locales.ts';
import type { MESSAGES } from '../messages.ts';
import { de, dePlaza } from './de.ts';
import { es, esPlaza } from './es.ts';
import { esES, esESPlaza } from './es-ES.ts';
import { fr, frPlaza } from './fr.ts';
import { it, itPlaza } from './it.ts';
import { ko, koPlaza } from './ko.ts';
import { pl, plPlaza } from './pl.ts';
import { ptBR, ptBRPlaza } from './pt-BR.ts';
import { tr, trPlaza } from './tr.ts';
import { zhHans, zhHansPlaza } from './zh-Hans.ts';
import { zhHant, zhHantPlaza } from './zh-Hant.ts';
import { words as deScript } from './script/de.ts';
import { words as esScript } from './script/es.ts';
import { words as esESScript } from './script/es-ES.ts';
import { words as frScript } from './script/fr.ts';
import { words as itScript } from './script/it.ts';
import { words as koScript } from './script/ko.ts';
import { words as plScript } from './script/pl.ts';
import { words as ptBRScript } from './script/pt-BR.ts';
import { words as trScript } from './script/tr.ts';
import { words as zhHansScript } from './script/zh-Hans.ts';
import { words as zhHantScript } from './script/zh-Hant.ts';
import type { Missing, Partly } from './fill.ts';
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
	// A heading on the page of an item, waiting for its translation.
	'possibleRewards',
	// New, on their way to the translator.
	'places.home.fits', 'places.recipe.how',
	// Of these every language has the words that most pages show, and the long notes are English.
	'places', 'guidance', 'listed', 'periods', 'questMap', 'recorded', 'seen', 'systems'
] as const;
type Open = (typeof OPEN)[number] | `${(typeof OPEN)[number]}.${string}`;

/** An error at `missing` names the words that have to be translated or to be named in OPEN. */
type Checked<All, Own, But> = [Exclude<Missing<All, Own>, But>] extends [never] ? Own : { missing: Exclude<Missing<All, Own>, But> };
const words = <Own extends InterfaceWords>(own: Own & Checked<English, Own, Open>): InterfaceWords => own;
const plaza = <Own extends PlazaWords>(own: Own & Checked<Plaza, Own, never>): PlazaWords => own;

export const INTERFACE: Partial<Record<Locale, InterfaceWords>> = {
	de: words({ ...de, ...deScript }), es: words({ ...es, ...esScript }), 'es-ES': words({ ...esES, ...esESScript }), fr: words({ ...fr, ...frScript }), it: words({ ...it, ...itScript }), ko: words({ ...ko, ...koScript }), pl: words({ ...pl, ...plScript }), 'pt-BR': words({ ...ptBR, ...ptBRScript }), tr: words({ ...tr, ...trScript }), 'zh-Hans': words({ ...zhHans, ...zhHansScript }), 'zh-Hant': words({ ...zhHant, ...zhHantScript })
};
export const PLAZA: Partial<Record<Locale, PlazaWords>> = {
	de: plaza(dePlaza), es: plaza(esPlaza), 'es-ES': plaza(esESPlaza), fr: plaza(frPlaza), it: plaza(itPlaza), ko: plaza(koPlaza), pl: plaza(plPlaza), 'pt-BR': plaza(ptBRPlaza), tr: plaza(trPlaza), 'zh-Hans': plaza(zhHansPlaza), 'zh-Hant': plaza(zhHantPlaza)
};
