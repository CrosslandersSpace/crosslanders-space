import { describe, expect, it } from 'vitest';
import type { Locale } from '../../src/lib/contracts/locales.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { messagesFor } from '../../src/lib/messages.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { openMain } from '../fixtures/guide-pages.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';
import { fixture, withPackage } from '../fixtures/package.ts';

type Row = { dataset: string; id: string | number; field: string; texts: Partial<Record<Locale, string>>; state?: Record<string, unknown> };
/** Imports the fixture with these texts in place of its own. */
async function load(...changed: Row[]): Promise<WebProjection> {
	const f = fixture();
	f.datasets['localization/pl'] ??= structuredClone(f.datasets['localization/en']!);
	for (const { dataset, id, field, texts, state } of changed)
		for (const locale of ['en', 'ja', 'pl'] as const) {
			const name = `localization/${locale}`;
			f.datasets[name] = f.datasets[name]!.filter((t) => t.dataset !== dataset || t.id !== id || t.field !== field);
			if (texts[locale] !== undefined) f.datasets[name].push({ dataset, id, field, key: `IntKey_${dataset}`, text: texts[locale], ...state });
		}
	const { report, projection } = await withPackage(f, (root) => importPackage(root));
	expect(report.status, JSON.stringify(report.issues)).toBe('accepted');
	return projection!;
}
/** What stands below the heading of the description. */
function description(root: Element, locale: Locale) {
	const heading = elements(root, 'h2').find((h) => textOf(h) === messagesFor(locale).messages.description);
	if (!heading) return null;
	const around = heading.parent!.children.filter((c): c is Element => typeof c !== 'string' && 'attributes' in c);
	return around[around.indexOf(heading) + 1]!;
}
const said = (e: Element | null) => e && textOf(e).trim();
const PLACES = [
	['items', 12, 'description', 'items/12'],
	['quests', 31, 'description', 'guide/quests/31'],
	['characters', 21, 'bio', 'guide/people/21']
] as const;
const TEXTS = { en: 'Gives {intReward} reeds.', ja: '葦を{intReward}本。', pl: 'Daje {intReward} trzcin.' };

describe.each(PLACES)('the text about a thing: %s', (dataset, id, field, path) => {
	it.each(['en', 'ja', 'pl'] as const)('shows its gap in %s, and the page says once what it is', async (locale) => {
		const projection = await load({ dataset, id, field, texts: TEXTS });
		expect(JSON.stringify(projection)).not.toContain('intReward');
		const root = await openMain(`/${locale}/${path}`, projection);
		const { systems } = messagesFor(locale).messages;
		expect(said(description(root, locale))).toBe(TEXTS[locale].replace('{intReward}', `[${systems.gap}]`));
		expect(textOf(root).split(systems.template)).toHaveLength(2);
	});
	it.each([
		['unfinished', { en: '[TEMP] Reeds.', ja: '葦。' }, undefined],
		['internal', { en: 'Reeds.' }, { text_state: 'internal_text' }],
		['damaged', { en: 'See /Game/Invented/Int_Reed.Int_Reed' }, undefined]
	])('is not confirmed if it is %s, which is not the same as none', async (_, texts, state) => {
		const m = messagesFor('en').messages;
		const lost = await load({ dataset, id, field, texts, ...(state && { state }) });
		expect(lost.entities.find((e) => e.id === String(id))!.withheld).toEqual([field]);
		expect(said(description(await openMain(`/en/${path}`, lost), 'en'))).toBe(m.unknown);
		const none = await load({ dataset, id, field, texts: { en: ' ' } });
		expect(none.entities.find((e) => e.id === String(id))).not.toHaveProperty('withheld');
		expect(description(await openMain(`/en/${path}`, none), 'en')).toBeNull();
	});
	it('is there if one language can show it', async () => {
		const projection = await load({ dataset, id, field, texts: { en: 'See /Game/Invented/Int_Reed.Int_Reed', ja: '葦。' } });
		expect(projection.entities.find((e) => e.id === String(id))).not.toHaveProperty('withheld');
		expect(said(description(await openMain(`/en/${path}`, projection), 'en'))).toContain('葦。');
	});
});

it('a level says that its name and its title are not confirmed', async () => {
	const at = { dataset: 'progression_levels', id: 'int_progression#1', texts: { en: '[TEMP] Reed' } };
	const projection = await load({ ...at, field: 'name' }, { ...at, field: 'title' });
	const progression = projection.entities.find((e) => e.type === 'progression' && e.id === '51')!;
	expect('levels' in progression && progression.levels.map((l) => l.withheld)).toEqual([['name', 'title'], undefined]);
	const m = messagesFor('en').messages;
	const page = textOf(await openMain('/en/guide/people/21', projection));
	expect(page).toContain(`${m.level} 1 (${m.gap.no_text}) – ${m.unknown}`);
	expect(page).not.toContain('Reed');
});
