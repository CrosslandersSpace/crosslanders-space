import { beforeAll, describe, expect, it } from 'vitest';
import type { Locale } from '../../src/lib/contracts/locales.ts';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { hasNameGap, NAME_GAP, withoutGap } from '../../src/lib/contracts/name-gap.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { unmarked } from '../../src/lib/languages/mark.ts';
import { messagesFor } from '../../src/lib/messages.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { nameOfOne } from '../../tools/importer/names.ts';
import { hrefs, openMain, words } from '../fixtures/guide-pages.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { fixture, withPackage } from '../fixtures/package.ts';

type Names = Partial<Record<Locale, string>>;
/** Imports the fixture with these names for item 12. Every language that is not given has none. */
async function named(names: Names, state: Record<string, unknown> = {}) {
	const f = fixture();
	f.datasets['localization/pl'] ??= structuredClone(f.datasets['localization/en']!);
	for (const [dataset, rows] of Object.entries(f.datasets)) {
		if (!dataset.startsWith('localization/')) continue;
		const row = rows.find((t) => t.dataset === 'items' && t.id === 12 && t.field === 'name')!;
		Object.assign(row, { key: 'IntKey_Name', text: names[dataset.split('/')[1] as Locale] ?? '' }, state);
	}
	const { report, projection } = await withPackage(f, (root) => importPackage(root));
	expect(report.status, JSON.stringify(report.issues)).toBe('accepted');
	return projection!;
}

describe('the form of a name for one', () => {
	it.each([
		['{0}|plural(one=Reed Token,other=Reed Tokens)', 'Reed Token'],
		['{0}|plural(other=Reed Tokens)', 'Reed Tokens'],
		['{0}|plural(one=Żeton, few=Żetony, many=Żetonów, other=Żetonu)', 'Żeton'],
		['{0}|plural(few=Żetony, many=Żetonów, other=Żetonu)', 'Żetonu'],
		['{n}|plural(one="Token (small, round)",other="Tokens")', 'Token (small, round)'],
		['{n} {n}|plural(one=Token,other=Tokens) of {who}', '{n} Token of {who}'],
		['Plain lamp', 'Plain lamp'],
		// Not written as we know it.
		['{0}|plural(one=Token,single=Tokens)', null],
		['{0}|plural(one=Token,one=Tokens)', null],
		['{0}|plural(few=Tokens)', null],
		['{0}|plural(one=Token', null],
		['{0}|gender(he,she)', null]
	])('%s → %s', (text, name) => expect(nameOfOne(text)).toBe(name));
});

describe.each([
	{
		case: 'with forms for a number',
		raw: {
			en: '{0}|plural(one=Reed Token,other=Reed Tokens)',
			ja: '{0}|plural(one=葦の札,other=葦の札)',
			pl: '{0}|plural(one=Żeton trzciny, few=Żetony trzciny, many=Żetonów trzciny, other=Żetonu trzciny)'
		},
		shown: { en: 'Reed Token', ja: '葦の札', pl: 'Żeton trzciny' },
		wanted: { en: 'reed tok', ja: '葦の', pl: 'żeton' }
	},
	{
		case: 'with a gap',
		raw: { en: 'Bundle: {intCount} Reeds', ja: '葦の束:{intCount}本', pl: 'Wiązka: {intCount} trzcin' },
		shown: { en: `Bundle: ${NAME_GAP.en} Reeds`, ja: `葦の束:${NAME_GAP.ja}本`, pl: `Wiązka: ${NAME_GAP.pl} trzcin` },
		wanted: { en: 'reeds', ja: '葦の束', pl: 'trzcin' }
	}
])('a name $case', ({ raw, shown, wanted }) => {
	let projection: WebProjection;
	beforeAll(async () => {
		projection = await named(raw);
	});
	it.each(['en', 'ja', 'pl'] as const)('is an ordinary name in the list, the search and the links in %s', async (locale) => {
		// What the game fills in is not a part of the name. The page of the item says that something is missing.
		const name = withoutGap(shown[locale]);
		const linked = async (address: string) =>
			elements(await openMain(address, projection), 'a').filter((a) => a.attributes.href!.split('?')[0] === `/${locale}/items/12`).map(textOf);
		expect(await linked(`/${locale}/items`)).toContain(name);
		expect(await linked(`/${locale}/items?q=${encodeURIComponent(wanted[locale])}`)).toContain(name);
		// The quest that asks for it.
		expect(await linked(`/${locale}/guide/quests/31`)).toContain(name);
		const page = await openMain(`/${locale}/items/12`, projection);
		expect(textOf(elements(page, 'h1')[0]!)).toBe(name);
		expect(words(page).includes(unmarked(messagesFor(locale).messages.systems.template))).toBe(hasNameGap(shown[locale]));
	});
	it('leaves nothing of its format in the projection', () => {
		expect(projection.entities.some((e) => e.nameWithheld)).toBe(false);
		expect(JSON.stringify(projection)).not.toMatch(/\{0|intCount|plural\(/);
	});
});

describe('a name that cannot be read', () => {
	it('is a missing name, not a withheld one', async () => {
		const projection = await named({ en: '{0}|gender(he,she)', ja: '{intName}' });
		expect(projection.entities.find((e) => e.id === '12')).not.toHaveProperty('nameWithheld');
		expect(hrefs(await openMain('/en/items', projection)).some((h) => h.startsWith('/en/items/12'))).toBe(true);
	});
	it('stays withheld if the export says that it is unfinished or internal', async () => {
		for (const state of [{ text_state: 'internal_name' }, { text_state: null, display_state: 'unfinished' }]) {
			const projection = await named({ en: 'Bundle: {intCount} Reeds', ja: '{0}|gender(he,she)' }, state);
			expect(projection.entities.find((e) => e.id === '12')).toMatchObject({ nameWithheld: true });
			expect(projection.texts.filter((t) => t.ref.id === '12' && t.field === 'name')).toEqual([]);
		}
	});
	it('is refused by the last check if it gets that far', async () => {
		const projection = await named({ en: 'Reed Token' });
		const row = projection.texts.find((t) => t.ref.id === '12' && t.field === 'name')!;
		for (const text of ['Bundle: {intCount} Reeds', 'Token|plural(one=a,other=b)'])
			expect(() => assertPublic({ ...projection, texts: [{ ...row, text }] })).toThrow();
	});
});

it('every language has its own words for a gap', () => {
	for (const locale of LOCALES) expect(NAME_GAP[locale]).toMatch(/^\[[^[\]{}<>]+\]$/);
});
