/** The markup of the game inside its texts. */
import type { Locale } from '../../src/lib/contracts/locales.ts';

/**
 * Stands in a text for the symbol of a button. The game chooses the symbol by the device and the
 * settings of the player, so nothing here can name the button. These are words of this site.
 */
export const BUTTON_MARKER: Record<Locale, string> = {
	ja: '[ボタン]',
	en: '[button]',
	de: '[Taste]',
	es: '[botón]',
	'es-ES': '[botón]',
	fr: '[touche]',
	it: '[pulsante]',
	ko: '[버튼]',
	pl: '[przycisk]',
	'pt-BR': '[botão]',
	tr: '[düğme]',
	'zh-Hans': '[按键]',
	'zh-Hant': '[按鍵]'
};

/** Known by its form: an element whose name ends in "icon". Other pictures have other names. */
const INPUT_ICON = /<(?:[A-Za-z][\w.:-]*)?icon(?![\w.:-])[^<>]*>/gi;
const INPUT_ICON_BEGUN = /<(?:[A-Za-z][\w.:-]*)?icon/i;
const ELEMENT = /<\/?[A-Za-z][^<>]*>|<\/>/;
/** Where a file of the client is. */
const CLIENT_PATH = /\/(?:Game|Engine|Script)\//i;

/**
 * Only the words are kept: styles and pictures are dropped. The symbol of a button is part of the
 * sentence, so it leaves a marker behind, without the path that the element can have.
 */
export function plainText(text: string, locale: Locale): string {
	return text.replace(INPUT_ICON, BUTTON_MARKER[locale]).replace(new RegExp(ELEMENT, 'g'), '').trim();
}

/** A damaged element can stay in a text. Then the text must not be shown. */
export const hasClientMarkup = (text: string) => CLIENT_PATH.test(text) || ELEMENT.test(text) || INPUT_ICON_BEGUN.test(text);
