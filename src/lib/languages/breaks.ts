/** After these a new word begins inside a German compound. */
const JOINTS = /(ungs|heits|keits|schafts|ions|täts|baum|haus|holz|papier|wolken|blumen|bibliotheks|willkommens)(?=\p{L}{4,})/giu;

/**
 * Very long German names get soft hyphens where two words meet, for a browser that has no dictionary for `hyphens: auto`:
 * without one it would break anywhere and show no hyphen. Only for what is shown, never for what is compared.
 */
export const softBreaks = (text: string, language: string): string => (language === 'de' ? text.replace(/\p{L}{17,}/gu, (word) => word.replace(JOINTS, '$1\u00ad')) : text);
