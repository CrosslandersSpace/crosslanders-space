import { describe, expect, it } from 'vitest';
import type { Locale } from '../../src/lib/contracts/locales.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { unmarked } from '../../src/lib/languages/mark.ts';
import { messagesFor } from '../../src/lib/messages.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { openMain } from '../fixtures/guide-pages.ts';
import { afterHeading, elements, foldOf, textOf, type Element } from '../fixtures/html.ts';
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
	// A quest is told: its words are quoted in the bubble.
	const quoted = elements(root, 'blockquote')[0];
	if (quoted) return elements(quoted, 'p')[0]!;
	const heading = elements(root, 'h2').find((h) => textOf(h) === unmarked(messagesFor(locale).messages.description));
	if (!heading) return null;
	return afterHeading(heading)[0]!;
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
		expect(said(description(root, locale))).toBe(TEXTS[locale].replace('{intReward}', `[${unmarked(systems.gap)}]`));
		expect(textOf(root).split(unmarked(systems.template))).toHaveLength(2);
	});
	it.each([
		['unfinished', { en: '[TEMP] Reeds.', ja: '葦。' }, undefined],
		['internal', { en: 'Reeds.' }, { text_state: 'internal_text' }],
		['damaged', { en: 'See /Game/Invented/Int_Reed.Int_Reed' }, undefined]
	])('is not confirmed if it is %s, which is not the same as none', async (_, texts, state) => {
		const m = messagesFor('en').messages;
		const lost = await load({ dataset, id, field, texts, ...(state && { state }) });
		expect(lost.entities.find((e) => e.id === String(id))!.withheld).toEqual([field]);
		const open = await openMain(`/en/${path}`, lost);
		// An item says it once, with all else that is not known of it.
		if (dataset === 'items') {
			expect(description(open, 'en')).toBeNull();
			expect(foldOf(open)).toContain(`${m.description}: ${m.unknown}`);
			expect(foldOf(await openMain(`/en/${path}`, await load({ dataset, id, field, texts: { en: ' ' } })))).not.toContain(`${m.description}: ${m.unknown}`);
		} else if (dataset === 'quests') expect(textOf(open)).toContain(m.talk.quest.unknown);
		else expect(said(description(open, 'en'))).toBe(m.unknown);
		const none = await load({ dataset, id, field, texts: { en: ' ' } });
		expect(none.entities.find((e) => e.id === String(id))).not.toHaveProperty('withheld');
		const silent = await openMain(`/en/${path}`, none);
		expect(description(silent, 'en')).toBeNull();
		expect(textOf(silent)).not.toContain(m.talk.quest.unknown);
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
	expect(page).toContain(`${m.level} 1 (${m.gap.no_text}) – ${m.gap.unknown}`);
	expect(page).not.toContain('Reed');
});

describe('the description of a level', () => {
	const m = messagesFor('en').messages;
	const at = (level: number, texts: Row['texts'], state?: Row['state']): Row => ({ dataset: 'progression_levels', id: `int_progression#${level}`, field: 'description', texts, ...(state && { state }) });
	const open = async (...rows: Row[]) => openMain('/en/guide/people/21', await load(...rows));
	/** The entry of a level in the list of levels. */
	const entry = (root: Element, level: number) => elements(root, 'li').find((li) => textOf(li).trim().startsWith(`${m.level} ${level}`) || textOf(li).trim().startsWith('Good neighbour'))!;
	const times = (root: Element, words: string) => textOf(root).split(words).length - 1;

	it('stands with its level, and becomes no condition', async () => {
		const projection = await load(at(1, { en: 'Unlocks invented reeds.' }), at(2, { en: 'Brings invented straw.' }));
		const progression = projection.entities.find((e) => e.type === 'progression' && e.id === '51')!;
		expect(JSON.stringify(progression)).not.toContain('nvented');
		const page = await openMain('/en/guide/people/21', projection);
		expect(textOf(entry(page, 1))).toContain('Unlocks invented reeds.');
		expect(textOf(entry(page, 1))).not.toContain('straw');
		expect(times(page, m.everyLevel)).toBe(0);
	});
	it('is said once if all levels have the same, in any language', async () => {
		const same = { en: 'Grow an invented friendship.' };
		const page = await open(at(1, same), at(2, same));
		expect(times(page, same.en)).toBe(1);
		expect(times(page, m.everyLevel)).toBe(1);
		// One level without it is not all of them.
		const some = await open(at(1, same));
		expect(times(some, m.everyLevel)).toBe(0);
		expect(textOf(entry(some, 1))).toContain(same.en);
		// Of the same words in two languages each says its own.
		const mixed = await open(at(1, same), at(2, { pl: same.en }));
		expect(times(mixed, m.everyLevel)).toBe(0);
		expect(times(mixed, same.en)).toBe(2);
	});
	it('shows its gap, and the page says once what it is', async () => {
		const page = await open(at(1, { en: 'Gives {intReward} reeds.' }), at(2, { en: 'Gives {intReward} reeds.' }));
		expect(times(page, `Gives [${m.systems.gap}] reeds.`)).toBe(1);
		expect(times(page, m.systems.template)).toBe(1);
	});
	it('is not confirmed if no language can show it, which is not the same as none', async () => {
		const page = await open(at(1, { en: 'Secret reeds.' }, { text_state: 'internal_text' }));
		expect(textOf(entry(page, 1))).toContain(`${m.description}: ${m.gap.unknown}`);
		expect(times(page, 'Secret')).toBe(0);
		expect(textOf(entry(await open(at(1, { en: ' ' })), 1))).not.toContain(m.description);
	});
});

describe('the hint about gifts', () => {
	const at = (texts: Row['texts'], state?: Row['state'], id = 21): Row => ({ dataset: 'characters', id, field: 'gift_hint', texts, ...(state && { state }) });
	const open = async (row: Row, locale: Locale = 'en', id = 21) => openMain(`/${locale}/guide/people/${id}`, await load(row));

	it.each(['en', 'ja', 'pl'] as const)('stands beside the gifts under its own name in %s, and leads to no item', async (locale) => {
		const m = messagesFor(locale).messages;
		const hint = { en: 'Likes an invented lamp.', ja: '架空の灯りが好き。', pl: 'Lubi zmyśloną lampę.' };
		const page = await open(at(hint), locale);
		const titles = elements(page, 'h3').map((h) => textOf(h).trim());
		expect(titles).toContain(unmarked(m.giftHint));
		const said = elements(page, 'p').find((p) => textOf(p).includes(hint[locale]))!;
		expect(elements(said, 'a')).toEqual([]);
		expect(textOf(page)).toContain(unmarked(m.giftHintNote));
	});
	it('shows its gap, is not confirmed if no language can show it, and is not mentioned if there is none', async () => {
		const m = messagesFor('en').messages;
		const gap = textOf(await open(at({ en: 'Likes {intGift}.' })));
		expect(gap).toContain(`Likes [${m.systems.gap}].`);
		expect(gap.split(m.systems.template)).toHaveLength(2);
		const withheld = textOf(await open(at({ en: 'Secret lamp.' }, { text_state: 'internal_text' })));
		expect(withheld).toContain(unmarked(m.giftHint));
		expect(withheld).not.toContain(unmarked(m.giftHintNote));
		expect(withheld).not.toContain('Secret');
		expect(textOf(await open(at({ en: ' ' })))).not.toContain(unmarked(m.giftHint));
	});
	it('is enough for the page not to say that nothing is known about gifts', async () => {
		const m = messagesFor('en').messages;
		const last = (root: Element) => textOf(elements(root, 'p').find((p) => textOf(p).startsWith(m.nothingAbout('').split(':')[0]!))!);
		expect(last(await open(at({ en: ' ' }, undefined, 22), 'en', 22))).toContain(m.gifts);
		expect(last(await open(at({ en: 'Likes reeds.' }, undefined, 22), 'en', 22))).not.toContain(m.gifts);
	});
});
