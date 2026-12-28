import { describe, expect, it } from 'vitest';
import { LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { pageContext } from '../../src/lib/page-context.ts';
import { inLocale, textKey } from '../../src/lib/server/read-model/lists.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { hasUnfinishedMarker, textProblem } from '../../tools/importer/project.ts';
import { fixture, withPackage, withStates, type Fixture } from '../fixtures/package.ts';

type Words = Partial<Record<Locale, string>>;
const WORDS: Words = { en: '[TEMP] Reedy Signpost', de: '[TEMP] Schilfiges Schild', ja: '葦の道しるべ' };

/** Gives the name of item 12 these texts, all under one key. */
function name(f: Fixture, words: Words, extra: Record<string, unknown> = {}) {
	f.datasets['localization/de'] ??= structuredClone(f.datasets['localization/en']!);
	for (const [locale, text] of Object.entries(words)) {
		const row = f.datasets[`localization/${locale}`]!.find((t) => t.id === 12 && t.field === 'name')!;
		Object.assign(row, { key: 'IntKey_Sign', text }, extra);
	}
}
async function load(change: (f: Fixture) => void) {
	const f = fixture();
	withStates(f);
	change(f);
	const { report, projection } = await withPackage(f, (root) => importPackage(root));
	expect(report.status, JSON.stringify(report.issues)).toBe('accepted');
	return { report, projection: projection! };
}
/** What a page finds, with the fallback to English and Japanese it really uses. */
const shown = (p: WebProjection, locale: Locale, id = '12') =>
	pageContext(locale, MESSAGES.en, {
		texts: [...inLocale(p.texts, locale, textKey).values()],
		templates: [],
		labels: [],
		kinds: [],
		errands: [],
		products: [],
		places: [],
		withheld: [],
		notShown: { names: [], texts: false }
	}).nameOf({ type: 'item', id });
const states = (p: WebProjection) =>
	Object.fromEntries(p.textStates.map((t) => [t.locale, [t.textState, t.displayState]]));

describe('a key that is unfinished in English', () => {
	it('is hidden in every language, also where the translation is complete', async () => {
		const { report, projection } = await load((f) => name(f, WORDS));
		for (const locale of LOCALES) expect(shown(projection, locale)).toBeNull();
		expect(JSON.stringify(projection)).not.toMatch(/TEMP|Signpost|Schild|道しるべ|IntKey/);
		expect(report.unfinishedKeys).toBe(1);
		expect(report.withheldTexts).toMatchObject({ marked_unfinished: 2, key_unfinished_in_english: 1 });
	});

	it('keeps the state of the language apart from the state of the key', async () => {
		const { report, projection } = await load((f) => {
			name(f, WORDS, { display_state: 'unfinished', display_state_reason: 'source_text_marker', display_state_evidence: '[TEMP]', display_state_locale: 'en' });
			for (const locale of ['en', 'de'])
				f.datasets[`localization/${locale}`]!.find((t) => t.key === 'IntKey_Sign')!.text_state = 'unfinished';
		});
		expect(report.issues.map((i) => i.code)).not.toContain('unknown_field');
		expect(states(projection)).toEqual({
			en: ['unfinished', 'unfinished'],
			de: ['unfinished', 'unfinished'],
			ja: [null, 'unfinished']
		});
		for (const locale of LOCALES) expect(shown(projection, locale)).toBeNull();
	});

	it('is not the same as a key without a text: the release tells the two apart, and not why', async () => {
		const withheld = (p: WebProjection) => p.entities.flatMap((e) => (e.nameWithheld ? e.id : []));
		expect(withheld((await load((f) => name(f, WORDS))).projection)).toEqual(['12']);
		expect(withheld((await load((f) => name(f, { en: 'int_signpost', de: 'int_signpost', ja: 'int_signpost' }))).projection)).toEqual(['12']);
		expect(withheld((await load((f) => name(f, { en: ' ', de: '', ja: '' }))).projection)).toEqual([]);
		// One good name is enough, unless the key is unfinished in every language.
		const { projection } = await load((f) => name(f, { en: 'int_signpost', de: '', ja: '葦の道しるべ' }));
		expect(withheld(projection)).toEqual([]);
		expect(shown(projection, 'en')).toBe('葦の道しるべ');
	});

	it('follows the export also where no marker is recognised here', async () => {
		const { projection } = await load((f) =>
			name(f, { en: 'Plain', de: 'Schlicht', ja: '普通' }, { display_state: 'unfinished' })
		);
		for (const locale of LOCALES) expect(shown(projection, locale)).toBeNull();
	});

	it('does not affect another key, of the same record or of another one', async () => {
		const { projection } = await load((f) => {
			name(f, WORDS);
			for (const locale of ['en', 'ja'])
				f.datasets[`localization/${locale}`]!.push({ dataset: 'items', id: 12, field: 'description', key: 'IntKey_Other', text: 'Glows at night' });
		});
		expect(projection.texts.filter((t) => t.field === 'description')).toHaveLength(2);
		expect(shown(projection, 'ja', '11')).toBe('Pebble(架空)');
	});

	it('is shown again when a later export has no marker', async () => {
		expect(shown((await load((f) => name(f, WORDS))).projection, 'ja')).toBeNull();
		const later = await load((f) => name(f, { ...WORDS, en: 'Reedy Signpost', de: 'Schilfiges Schild' }));
		expect(shown(later.projection, 'ja')).toBe('葦の道しるべ');
		expect(shown(later.projection, 'en')).toBe('Reedy Signpost');
		expect(later.projection.textStates).toEqual([]);
		expect(later.report.unfinishedKeys).toBe(0);
	});
});

describe('a key that is internal in English', () => {
	/** The names of the levels share one key, in the fixture as in an export. */
	const LEVEL = 'IntLevelKey';
	const levels = (f: Fixture, words: Words, extra: Record<string, unknown> = {}) => {
		f.datasets['localization/de'] ??= structuredClone(f.datasets['localization/en']!);
		for (const [locale, text] of Object.entries(words)) {
			const rows = f.datasets[`localization/${locale}`]!;
			f.datasets[`localization/${locale}`] = rows.filter((t) => t.id !== 'int_progression#1' || t.field !== 'name');
			f.datasets[`localization/${locale}`]!.push({
				dataset: 'progression_levels', id: 'int_progression#1', field: 'name', key: LEVEL, text, ...(locale === 'en' ? extra : {})
			});
		}
	};
	const INTERNAL = { text_state: 'internal_text', text_state_reason: 'marker', text_state_evidence: 'Zorble', display_state: 'internal_text', display_state_reason: 'source_text_marker', display_state_evidence: 'Zorble', display_state_locale: 'en' };
	const WORDS: Words = { en: 'Zorble', de: 'Zorbel', ja: '架空の印' };
	const level = (p: WebProjection, locale: Locale) =>
		pageContext(locale, MESSAGES.en, {
			texts: [...inLocale(p.texts, locale, textKey).values()], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false }
		}).textOf({ type: 'progression', id: '51' }, 'name', { kind: 'level', position: 1 });

	it('is hidden in every language and not found by falling back', async () => {
		const { report, projection } = await load((f) => levels(f, WORDS, INTERNAL));
		for (const locale of LOCALES) expect(level(projection, locale)).toBeNull();
		expect(JSON.stringify([projection, report])).not.toMatch(/Zorb|架空の印|IntLevelKey/);
		expect(states(projection)).toEqual({
			en: ['internal_text', 'internal_text'],
			de: [null, 'internal_text'],
			ja: [null, 'internal_text']
		});
		expect(report).toMatchObject({
			internalKeys: 1,
			unfinishedKeys: 0,
			withheldTexts: { internal_text: 1, key_internal_in_english: 2 }
		});
		expect(report.withheldTexts.key_unfinished_in_english).toBeUndefined();
		expect(report.issues.map((i) => i.code)).not.toContain('unknown_field');
	});

	it('is shown again when a later export has no state', async () => {
		const { report, projection } = await load((f) => levels(f, WORDS));
		expect(level(projection, 'en')?.text).toBe('Zorble');
		expect(level(projection, 'ja')?.text).toBe('架空の印');
		expect(level(projection, 'fr')).toMatchObject({ text: 'Zorble', fallback: 'en' });
		expect(projection.textStates).toEqual([]);
		expect(report.internalKeys).toBe(0);
	});

	it('does not spread from the state of the text alone', async () => {
		const { projection } = await load((f) => levels(f, WORDS, { text_state: 'internal_text' }));
		expect(level(projection, 'ja')?.text).toBe('架空の印');
		// English is hidden, so French gets the Japanese one.
		expect(level(projection, 'fr')).toMatchObject({ fallback: 'ja' });
	});

	it('is held when the state is a word this importer does not know', async () => {
		const f = fixture();
		levels(f, WORDS, { display_state: 'int_new_state' });
		const { report, projection } = await withPackage(f, (root) => importPackage(root));
		expect(report.status).toBe('held');
		expect(report.issues).toContainEqual(expect.objectContaining({ code: 'unknown_value', where: expect.stringContaining('display_state') }));
		expect(projection ?? null).toBeNull();
	});
});

it('an unfinished translation alone hides only itself', async () => {
	const { report, projection } = await load((f) => name(f, { ...WORDS, en: 'Reedy Signpost' }));
	expect(report.unfinishedKeys).toBe(0);
	expect(shown(projection, 'ja')).toBe('葦の道しるべ');
	expect(shown(projection, 'de')).toBe('Reedy Signpost');
});

it('tells an empty text, a missing one and one that is the same as in English apart', async () => {
	const named = async (de: string | null) => {
		const { report, projection } = await load((f) => {
			name(f, { en: 'Reedy Signpost', de: de ?? '', ja: '葦の道しるべ' });
			if (de === null) f.datasets['localization/de'] = f.datasets['localization/de']!.filter((t) => t.id !== 12 || t.field !== 'name');
		});
		const row = [...inLocale(projection.texts, 'de', textKey).values()].find((t) => t.ref.type === 'item' && t.ref.id === '12' && t.field === 'name');
		return { empty: report.withheldTexts.empty ?? 0, text: row?.text, fallback: row?.fallback };
	};
	expect(await named('')).toEqual({ empty: 1, text: 'Reedy Signpost', fallback: 'en' });
	expect(await named(null)).toEqual({ empty: 0, text: 'Reedy Signpost', fallback: 'en' });
	// Nobody can tell whether it was translated, so it stays a text of its language.
	expect(await named('Reedy Signpost')).toEqual({ empty: 0, text: 'Reedy Signpost', fallback: null });
});

it.each(['Temple', 'A temporary lamp', 'High temperature', 'Temp for hire', 'TEMP FOR HIRE', 'TEMPLE FOR ALL', 'TEMP PLACEHOLDERS', 'TEMPERATURE', 'CONTEMP FOR X', 'Tempo', 'Temp - or not', 'TEMP-LIKE', '[Delete] the lamp'])(
	'the ordinary words "%s" are shown in every language',
	async (text) => {
		expect(hasUnfinishedMarker(text)).toBe(false);
		expect(textProblem(text)).toBeNull();
		const { projection } = await load((f) => name(f, { en: text, de: 'Wort', ja: '語' }));
		expect([shown(projection, 'en'), shown(projection, 'de'), shown(projection, 'ja')]).toEqual([text, 'Wort', '語']);
	}
);

it.each(['[TEMP] x', 'TEMP', ' TEMP ', 'TEMP FOR 0.1.2', 'x TEMP PLACEHOLDER', '[Temp] A_Lamp_Quest Start', 'TEMP - to be written', '[DELETE]'])('"%s" is marked', (text) =>
	expect(hasUnfinishedMarker(text)).toBe(true)
);

it('the guard refuses a hidden text that is also in the texts', async () => {
	const { projection } = await load((f) => name(f, WORDS));
	const { ref, part, field, locale } = projection.textStates[0]!;
	projection.texts.push({ ref, part, field, locale, text: 'Signpost' });
	expect(() => assertPublic(projection)).toThrow('hidden_text_in_projection');
});
