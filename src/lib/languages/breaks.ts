/** After these a new word begins inside a German compound. */
const JOINTS = /(ungs|heits|keits|schafts|ions|täts|baum|haus|holz|papier|wolken|blumen|bibliotheks|willkommens|zweck)(?=\p{L}{4,})/giu;

/**
 * Very long German names get soft hyphens where two words meet, for a browser that has no dictionary for `hyphens: auto`:
 * without one it would break anywhere and show no hyphen. Only for what is shown, never for what is compared.
 * `long`: how many letters a word has that needs it. It is less where the names stand on small tiles.
 */
export const softBreaks = (text: string, language: string, long = 17): string =>
	language === 'de' ? text.replace(/\p{L}+/gu, (word) => (word.length < long ? word : word.replace(JOINTS, '$1\u00ad'))) : text;
