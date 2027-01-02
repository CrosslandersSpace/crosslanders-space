import type { Locale } from './locales.ts';

/**
 * Stands in a name for a value that the game fills in and the export does not give. These are words of this site,
 * in the language of the name, because a name is one text everywhere: in a list, in a title and in the search.
 */
export const NAME_GAP: Record<Locale, string> = {
	ja: '[ゲームが補う値]',
	en: '[filled in by the game]',
	de: '[vom Spiel ergänzt]',
	es: '[lo completa el juego]',
	'es-ES': '[lo completa el juego]',
	fr: '[complété par le jeu]',
	it: '[completato dal gioco]',
	ko: '[게임이 채우는 값]',
	pl: '[uzupełnia gra]',
	'pt-BR': '[preenchido pelo jogo]',
	tr: '[oyun tarafından doldurulur]',
	'zh-Hans': '[由游戏填入]',
	'zh-Hant': '[由遊戲填入]'
};
const MARKERS = Object.values(NAME_GAP);
export const hasNameGap = (name: string) => MARKERS.some((marker) => name.includes(marker));

/** A name for readers: the part with the gap goes, from the colon before it on, because half an amount is no name. */
export function withoutGap(name: string): string {
	const marker = MARKERS.find((one) => name.includes(one));
	if (!marker) return name;
	const colon = Math.max(...[':', '：'].map((sign) => name.lastIndexOf(sign, name.indexOf(marker))));
	const rest = colon > 0 ? name.slice(0, colon) : name.replace(marker, ' ').replace(/\s+/g, ' ');
	return rest.trim() || name;
}
