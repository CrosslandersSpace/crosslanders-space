import { describe, expect, it } from 'vitest';
import { LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { pageContext } from '../../src/lib/page-context.ts';
import { inLocale, textKey } from '../../src/lib/server/read-model/read.ts';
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
		places: []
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

it('an unfinished translation alone hides only itself', async () => {
	const { report, projection } = await load((f) => name(f, { ...WORDS, en: 'Reedy Signpost' }));
	expect(report.unfinishedKeys).toBe(0);
	expect(shown(projection, 'ja')).toBe('葦の道しるべ');
	expect(shown(projection, 'de')).toBe('Reedy Signpost');
});

it.each(['Temple', 'A temporary lamp', 'High temperature', 'Temp for hire', 'TEMP FOR HIRE', 'TEMPLE FOR ALL', 'TEMP PLACEHOLDERS', 'TEMPERATURE', 'CONTEMP FOR X', 'Tempo'])(
	'the ordinary words "%s" are shown in every language',
	async (text) => {
		expect(hasUnfinishedMarker(text)).toBe(false);
		expect(textProblem(text)).toBeNull();
		const { projection } = await load((f) => name(f, { en: text, de: 'Wort', ja: '語' }));
		expect([shown(projection, 'en'), shown(projection, 'de'), shown(projection, 'ja')]).toEqual([text, 'Wort', '語']);
	}
);

it.each(['[TEMP] x', 'TEMP', ' TEMP ', 'TEMP FOR 0.1.2', 'x TEMP PLACEHOLDER'])('"%s" is marked', (text) =>
	expect(hasUnfinishedMarker(text)).toBe(true)
);

it('the guard refuses a hidden text that is also in the texts', async () => {
	const { projection } = await load((f) => name(f, WORDS));
	const { ref, part, field, locale } = projection.textStates[0]!;
	projection.texts.push({ ref, part, field, locale, text: 'Signpost' });
	expect(() => assertPublic(projection)).toThrow('hidden_text_in_projection');
});
