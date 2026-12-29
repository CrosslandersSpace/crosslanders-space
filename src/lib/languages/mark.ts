/*
 * A word that is not translated yet stands in English on a page in another language. It carries two signs that no text
 * has (they are no characters at all), wherever it goes: into a sentence, a list, an attribute. Before the page leaves
 * the server, `inTheirLanguage` takes them out again and says there which words are English.
 */
export const BEGIN = '\uFDD0';
export const END = '\uFDD1';

export const marked = (words: string) => BEGIN + words + END;
export const unmarked = (words: string) => words.replace(/[\uFDD0\uFDD1]/g, '');
/** For who takes words apart: the whole text is marked, or nothing of it. */
export const isMarked = (words: string) => words.startsWith(BEGIN) && words.endsWith(END);
