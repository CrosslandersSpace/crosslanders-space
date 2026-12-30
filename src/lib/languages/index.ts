import type { Locale } from '../contracts/locales.ts';
import type { MESSAGES } from '../messages.ts';
import { de, dePlaza, why as deWhy } from './de.ts';
import { es, esPlaza, why as esWhy } from './es.ts';
import { esES, esESPlaza, why as esESWhy } from './es-ES.ts';
import { fr, frPlaza, why as frWhy } from './fr.ts';
import { it, itPlaza, why as itWhy } from './it.ts';
import { ko, koPlaza, why as koWhy } from './ko.ts';
import { pl, plPlaza, why as plWhy } from './pl.ts';
import { ptBR, ptBRPlaza, why as ptBRWhy } from './pt-BR.ts';
import { tr, trPlaza, why as trWhy } from './tr.ts';
import { zhHans, zhHansPlaza, why as zhHansWhy } from './zh-Hans.ts';
import { zhHant, zhHantPlaza, why as zhHantWhy } from './zh-Hant.ts';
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
import { reasonsOf } from '../messages-why.ts';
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
	'rights', 'footer.rights', 'footer.aboutText'
] as const;
type Open = (typeof OPEN)[number] | `${(typeof OPEN)[number]}.${string}`;

/** An error at `missing` names the words that have to be translated or to be named in OPEN. */
type Checked<All, Own, But> = [Exclude<Missing<All, Own>, But>] extends [never] ? Own : { missing: Exclude<Missing<All, Own>, But> };
const words = <Own extends InterfaceWords>(own: Own & Checked<English, Own, Open>): InterfaceWords => own;
const plaza = <Own extends PlazaWords>(own: Own & Checked<Plaza, Own, never>): PlazaWords => own;

export const INTERFACE: Partial<Record<Locale, InterfaceWords>> = {
	de: words({ ...de, ...deScript, systems: { ...de.systems, reason: reasonsOf(deWhy) } }), es: words({ ...es, ...esScript, systems: { ...es.systems, reason: reasonsOf(esWhy) } }), 'es-ES': words({ ...esES, ...esESScript, systems: { ...esES.systems, reason: reasonsOf(esESWhy) } }), fr: words({ ...fr, ...frScript, systems: { ...fr.systems, reason: reasonsOf(frWhy) } }), it: words({ ...it, ...itScript, systems: { ...it.systems, reason: reasonsOf(itWhy) } }), ko: words({ ...ko, ...koScript, systems: { ...ko.systems, reason: reasonsOf(koWhy) } }), pl: words({ ...pl, ...plScript, systems: { ...pl.systems, reason: reasonsOf(plWhy) } }), 'pt-BR': words({ ...ptBR, ...ptBRScript, systems: { ...ptBR.systems, reason: reasonsOf(ptBRWhy) } }), tr: words({ ...tr, ...trScript, systems: { ...tr.systems, reason: reasonsOf(trWhy) } }), 'zh-Hans': words({ ...zhHans, ...zhHansScript, systems: { ...zhHans.systems, reason: reasonsOf(zhHansWhy) } }), 'zh-Hant': words({ ...zhHant, ...zhHantScript, systems: { ...zhHant.systems, reason: reasonsOf(zhHantWhy) } })
};
export const PLAZA: Partial<Record<Locale, PlazaWords>> = {
	de: plaza(dePlaza), es: plaza(esPlaza), 'es-ES': plaza(esESPlaza), fr: plaza(frPlaza), it: plaza(itPlaza), ko: plaza(koPlaza), pl: plaza(plPlaza), 'pt-BR': plaza(ptBRPlaza), tr: plaza(trPlaza), 'zh-Hans': plaza(zhHansPlaza), 'zh-Hant': plaza(zhHantPlaza)
};
