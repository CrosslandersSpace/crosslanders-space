import { LOCALES, type Locale } from '../contracts/locales.ts';

/*
 * A word that is not translated yet stands in English on a page in another language. It carries two signs that no text
 * has (they are no characters at all), wherever it goes: into a sentence, a list, an attribute. Before the page leaves
 * the server, `inTheirLanguage` takes them out again and says there which words are English. A name of the game in
 * another language than the words around it says it in the same way where it is put together with them.
 */
export const BEGIN = '\uFDD0';
export const END = '\uFDD1';
/** The first of the signs that begin a name: one for each language. */
const NAME = 0xfdd2;

export const marked = (words: string) => BEGIN + words + END;
/** Words of the game or of an article in a sentence of ours. */
export const inLanguage = (words: string, language: Locale | null | undefined) => (language ? String.fromCharCode(NAME + LOCALES.indexOf(language)) + words + END : words);
/** All signs, the ones that begin and the one that ends. */
export const SIGNS = /([\uFDD0-\uFDDF])/;
/** Of a sign that begins a name. */
export const languageOfSign = (sign: string): Locale => LOCALES[sign.charCodeAt(0) - NAME]!;
export const unmarked = (words: string) => words.replace(/[\uFDD0-\uFDDF]/g, '');
/** For who takes words apart: the whole text is marked, or nothing of it. */
export const isMarked = (words: string) => words.startsWith(BEGIN) && words.endsWith(END);
