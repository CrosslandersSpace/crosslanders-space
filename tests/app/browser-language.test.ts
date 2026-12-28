import { describe, expect, it } from 'vitest';
import { languageOf, wantedIn } from '../../src/lib/browser-language.ts';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { GET } from '../../src/routes/+server.ts';

describe('the language of the browser', () => {
	it.each(LOCALES)('is taken as it is: %s', (locale) => {
		expect(languageOf([locale])).toBe(locale);
		expect(languageOf([locale.toUpperCase()])).toBe(locale);
	});
	it.each([
		[['ja-JP', 'ja', 'en-US'], 'ja'],
		[['en-GB'], 'en'],
		[['de-AT'], 'de'],
		[['es-MX'], 'es'],
		[['es-ES'], 'es-ES'],
		[['pt-PT'], 'pt-BR'],
		[['pt'], 'pt-BR'],
		[['zh-CN'], 'zh-Hans'],
		[['zh'], 'zh-Hans'],
		[['zh-TW'], 'zh-Hant'],
		[['zh-HK'], 'zh-Hant'],
		[['zh-Hant-HK'], 'zh-Hant'],
		[['zh-Hans-HK'], 'zh-Hans'],
		// The next one of the reader comes before English.
		[['sv-SE', 'fr-CA', 'en'], 'fr'],
		// None of them is there: English.
		[['sv-SE'], 'en'],
		[['jav'], 'en'],
		[['*'], 'en'],
		[[], 'en']
	] as const)('%j opens %s', (wanted, locale) => expect(languageOf(wanted)).toBe(locale));

	it('is read from the header in the order that the reader wants', () => {
		expect(wantedIn('ja,en-US;q=0.9,en;q=0.8')).toEqual(['ja', 'en-US', 'en']);
		expect(wantedIn('en;q=0.5, ko ; q=0.9, fr;q=0')).toEqual(['ko', 'en']);
		for (const none of [null, '', ' , ;q=1', 'de;q=x']) expect(wantedIn(none), String(none)).toEqual([]);
	});

	it.each([
		['ja,en;q=0.9', '/ja'],
		['zh-TW,zh;q=0.9,en;q=0.8', '/zh-Hant'],
		['sv-SE,sv;q=0.9', '/en'],
		[null, '/en']
	])('leads from the address without a language: %s to %s', async (header, to) => {
		const answer = await GET({ request: new Request('http://localhost/', { headers: header === null ? {} : { 'accept-language': header } }) } as never);
		expect([answer.status, answer.headers.get('location'), answer.headers.get('vary')]).toEqual([302, to, 'accept-language']);
	});
});
