/** Languages delivered by the product export. The tags are used unchanged in URLs. */
export const LOCALES = [
	'ja',
	'en',
	'de',
	'es',
	'es-ES',
	'fr',
	'it',
	'ko',
	'pl',
	'pt-BR',
	'tr',
	'zh-Hans',
	'zh-Hant'
] as const;

export type Locale = (typeof LOCALES)[number];

export function isLocale(value: unknown): value is Locale {
	return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

export const LOCALE_NAMES: Record<Locale, string> = {
	ja: '日本語',
	en: 'English',
	de: 'Deutsch',
	es: 'Español (Latinoamérica)',
	'es-ES': 'Español (España)',
	fr: 'Français',
	it: 'Italiano',
	ko: '한국어',
	pl: 'Polski',
	'pt-BR': 'Português (Brasil)',
	tr: 'Türkçe',
	'zh-Hans': '简体中文',
	'zh-Hant': '繁體中文'
};
