import { LOCALES, type Locale } from './contracts/locales.ts';

/** The language of the site for one that a browser names, such as `ja-JP`, `zh-TW` or `ES`. */
function known(wanted: string): Locale | undefined {
	const tag = wanted.toLowerCase();
	const exact = LOCALES.find((l) => l.toLowerCase() === tag);
	if (exact) return exact;
	const [language, ...rest] = tag.split('-');
	// Browsers name Chinese by the country: its letters are what counts.
	if (language === 'zh') return rest.includes('hant') || (!rest.includes('hans') && rest.some((r) => ['tw', 'hk', 'mo'].includes(r))) ? 'zh-Hant' : 'zh-Hans';
	return LOCALES.find((l) => l === language) ?? LOCALES.find((l) => l.split('-')[0] === language);
}

/** The first language of the reader that the site has, in the order of the reader. English if it has none of them. */
export const languageOf = (wanted: readonly string[]): Locale => wanted.map(known).find(Boolean) ?? 'en';

/** The languages in the header of a browser, the most wanted first. */
export const wantedIn = (header: string | null): string[] =>
	(header ?? '')
		.split(',')
		.map((part) => {
			const [tag = '', ...rest] = part.split(';').map((word) => word.trim());
			const weight = rest.find((word) => word.startsWith('q='));
			return { tag, weight: weight ? Number(weight.slice(2)) : 1 };
		})
		.filter(({ tag, weight }) => tag && weight > 0)
		.sort((a, b) => b.weight - a.weight)
		.map(({ tag }) => tag);
