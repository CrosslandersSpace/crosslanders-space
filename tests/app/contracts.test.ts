import { describe, expect, it } from 'vitest';
import { ATTRIBUTES_OF, WITHOUT_VIEW } from '../../src/lib/contracts/attributes.ts';
import { entityPath, targetDisplay } from '../../src/lib/contracts/links.ts';
import { isLocale, LOCALES } from '../../src/lib/contracts/locales.ts';
import { resolveView, VIEWS } from '../../src/lib/contracts/views.ts';
import { fillTemplate } from '../../src/lib/hints.ts';
import { aimsAtCondition, nothingProven, numberText, objectiveLines, onlyValues, quantityText, slotText } from '../../src/lib/display.ts';
import { marked } from '../../src/lib/languages/mark.ts';
import { MESSAGES, messagesFor } from '../../src/lib/messages.ts';
import { readPage, sampleSource } from '../../src/lib/server/read-model/read.ts';
import { pageContext } from '../../src/lib/page-context.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { assertPublic } from '../../tools/importer/guard.ts';

describe('view registry', () => {
	it('has the 23 approved views once each', () => {
		const ids = VIEWS.map((v) => v.id);
		const guide = Array.from({ length: 15 }, (_, i) => `G${String(i + 1).padStart(2, '0')}`);
		expect(ids).toEqual([...guide, 'I01V', 'I02V', 'I03V', 'I04V', 'A01', 'C01', 'C02', 'C03']);
		expect(new Set(VIEWS.map((v) => `${v.path}|${v.entityId === 'required'}`)).size).toBe(23);
	});
	it('separates lists, details and unknown paths', () => {
		expect(resolveView('items')).toMatchObject({ view: { id: 'I01V' }, entityId: null });
		expect(resolveView('items/12')).toMatchObject({ view: { id: 'I02V' }, entityId: '12' });
		expect(resolveView('items/collection')).toMatchObject({ view: { id: 'I03V' }, entityId: null });
		expect(resolveView('guide/people/21')).toMatchObject({ view: { id: 'G05' }, entityId: '21' });
		for (const path of ['', 'guide', 'items/int_lamp', 'items/012', 'items/0', 'gallery/1', 'items/12/3'])
			expect(resolveView(path)).toBeNull();
	});
	it('reaches every view by its path', () => {
		for (const v of VIEWS)
			expect(resolveView(v.entityId === 'required' ? `${v.path}/1` : v.path)?.view.id).toBe(v.id);
	});
});

describe('the attributes of the game data', () => {
	const main = Object.values(ATTRIBUTES_OF).flatMap((v) => v.main);
	it('have one responsible view each: 128 in 31 areas, without a gap in the numbers', () => {
		expect(main).toHaveLength(128);
		expect(new Set(main).size).toBe(128);
		const areas = new Map<string, number[]>();
		for (const [area, n] of [...main, ...WITHOUT_VIEW].map((a) => a.split('.') as [string, string]))
			areas.set(area, [...(areas.get(area) ?? []), Number(n)]);
		expect([...areas.keys()].sort()).toEqual(Array.from({ length: 31 }, (_, i) => `I${String(i + 1).padStart(2, '0')}`));
		for (const [area, numbers] of areas) expect(numbers.sort((a, b) => a - b), area).toEqual(numbers.map((_, i) => i + 1));
	});
	it('are shown by the 23 views, each once in a view, and no view shows one that nobody is responsible for', () => {
		expect(Object.keys(ATTRIBUTES_OF).sort()).toEqual(VIEWS.map((v) => v.id).sort());
		for (const [view, { main: own, also }] of Object.entries(ATTRIBUTES_OF)) {
			expect(new Set([...own, ...also]).size, view).toBe(own.length + also.length);
			expect(also.filter((a) => !main.includes(a)), view).toEqual([]);
		}
		expect(WITHOUT_VIEW.filter((a) => main.includes(a))).toEqual([]);
	});
});

describe('locales', () => {
	it('are matched exactly', () => {
		expect(LOCALES).toHaveLength(13);
		expect(isLocale('pt-BR')).toBe(true);
		for (const wrong of ['pt-br', 'xx', '', undefined]) expect(isLocale(wrong)).toBe(false);
	});
	it('have their own words, and English ones with a mark where there are none', () => {
		expect(messagesFor('ja').messages).toBe(MESSAGES.ja);
		const { messages, language } = messagesFor('de');
		expect([language, messages.tag, messages.language, messages.site]).toEqual(['de', 'de', 'Sprache', MESSAGES.en.site]);
		expect(messages.rights.title).toBe(marked(MESSAGES.en.rights.title));
	});
});

describe('display', () => {
	const m = MESSAGES.en;
	const ref = { type: 'item', id: '12' } as const;
	const path = (r: Parameters<typeof entityPath>[0]) => entityPath(r, 'en');
	const word = { text: 'Lamp', fallback: null };
	it('links only a resolved target, with or without a name', () => {
		expect(targetDisplay({ state: 'resolved', ref }, () => word, path)).toEqual({ known: true, word, href: '/en/items/12' });
		const none = pageContext('en', m, { texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } });
		expect(targetDisplay({ state: 'resolved', ref }, none.wordOf, path)).toEqual({
			known: true,
			word: { text: m.nameless, fallback: null, ours: true, nameless: true },
			href: '/en/items/12'
		});
		for (const state of ['unresolved', 'unavailable', 'not_given'] as const)
			expect(targetDisplay({ state }, () => word, path)).toEqual({ known: false, state });
	});
	it('gives no link to a type without a page', () => {
		const target = { state: 'resolved', ref: { type: 'collection', id: '61' } } as const;
		expect(targetDisplay(target, () => word, path)).toMatchObject({ known: true, href: null });
	});
	it('shows a missing quantity as unknown and zero as zero', () => {
		expect(quantityText({ state: 'not_given' }, m)).toBe(m.quantityUnknown);
		expect(quantityText({ state: 'not_given' }, m)).not.toMatch(/\d/);
		expect(quantityText({ state: 'given', value: 0 }, m)).toBe('×0');
	});
	it('calls a goal a condition only when one is stated and nothing is named', () => {
		const targetTags = [{ role: 'any', state: 'no_text' } as const];
		const target = { state: 'not_given' } as const;
		expect(aimsAtCondition({ target, targetTags })).toBe(true);
		expect(aimsAtCondition({ target, targetTags: [] })).toBe(false);
		expect(aimsAtCondition({ target, targetTags: null })).toBe(false);
		expect(aimsAtCondition({ target: { state: 'unresolved' }, targetTags })).toBe(false);
		expect(aimsAtCondition({ target: { state: 'resolved', ref }, targetTags })).toBe(false);
	});
	it('does not name what a choice or condition stands for', () => {
		const quantity = { state: 'not_given' } as const;
		expect(slotText({ kind: 'choice', options: 3, items: null, quantity }, m)).toContain('3');
		expect(slotText({ kind: 'condition', tags: null, matches: null, quantity }, m)).toBe(m.condition);
	});
});

describe('hints', () => {
	const lamp = { state: 'resolved', basis: 'inferred', ref: { type: 'item', id: '12' } } as const;
	const name = () => ({ text: 'Lamp', fallback: null });
	it('are complete only when every gap has a name', () => {
		expect(fillTemplate(['Bring ', 0], [lamp], null, name)).toEqual({
			complete: true,
			parts: [{ text: 'Bring ', fallback: null, inferred: false }, { text: 'Lamp', fallback: null, inferred: true, ref: { type: 'item', id: '12' } }]
		});
		expect(fillTemplate([0], [lamp], null, () => null)).toEqual({
			complete: false,
			parts: [{ gap: 'no_text' }]
		});
	});
	it.each(['several', 'no_text', 'unavailable', 'unresolved', 'not_given', 'unknown'] as const)(
		'keep the gap %s',
		(state) =>
			expect(fillTemplate([0], [{ state }], null, name)).toEqual({
				complete: false,
				parts: [{ gap: state }]
			})
	);
	it('say not given when the export has no arguments', () => {
		for (const [segment, args] of [[null, []], [0, null], [3, [lamp]]] as const)
			expect(fillTemplate([segment], args && [...args], null, name).parts).toEqual([{ gap: 'not_given' }]);
	});
	it('reach the page in the language of the reader or are marked', async () => {
		const hints = async (locale: 'ja' | 'de') => {
			const content = await readPage(sampleSource, resolveView('guide/quests/4')!.view, '4', locale);
			if (content?.kind !== 'entity' || content.entity.type !== 'quest') throw new Error('no quest');
			const { entity, texts } = content;
			const page = pageContext(locale, MESSAGES.en, texts);
			return entity.objectives.map((o) => page.hintOf(entity, o)!);
		};
		expect((await hints('ja')).map((h) => h.complete)).toEqual([true, false]);
		expect((await hints('ja'))[0]!.parts.every((p) => 'text' in p && p.fallback === null)).toBe(true);
		expect((await hints('de'))[0]!.parts.every((p) => 'text' in p && p.fallback === 'en')).toBe(true);
	});
});

describe('values of objectives', () => {
	const read = async (locale: 'ja' | 'en') => {
		const content = await readPage(sampleSource, resolveView('guide/quests/5')!.view, '5', locale);
		if (content?.kind !== 'entity' || content.entity.type !== 'quest') throw new Error('no quest');
		return { quest: content.entity, page: pageContext(locale, MESSAGES[locale], content.texts) };
	};
	it('are one line for each relation, by subject of the photo', async () => {
		const [photo, brought, song] = (await read('en')).quest.objectives;
		const groups = objectiveLines(photo!).map(({ subject, lines }) => [
			subject,
			...lines.map((l) => ('number' in l ? [l.slot, l.number.quantity.state] : [l.slot, l.relation, l.things.length]))
		]);
		expect(groups).toEqual([
			[0, ['subject', 'is', 1], ['subject', 'all', 2], ['quantity', 'not_given']],
			[1, ['subject', 'one_of', 2], ['quantity', 'given']]
		]);
		expect(objectiveLines(brought!)).toMatchObject([{ subject: null, lines: [{ slot: 'quality', number: { unit: 'unknown' } }] }]);
		expect(objectiveLines(song!)).toEqual([]);
	});
	it('never join plain things, as nothing says how they combine', () => {
		const thing = { slot: 'subject', subject: 0, relation: 'is', target: { state: 'unresolved' } } as const;
		expect(objectiveLines({ things: [thing, thing], numbers: null })[0]!.lines).toHaveLength(2);
	});
	it('show a number with an unknown unit bare, and a missing one never as 1', async () => {
		const { quest, page } = await read('en');
		const [first, second] = quest.objectives[0]!.numbers!;
		expect(numberText(quest.objectives[1]!.numbers![0]!, page.m)).toBe('250 (unit not confirmed)');
		expect(numberText(first!, page.m)).toBe(MESSAGES.en.unknown);
		expect(numberText(second!, page.m)).toBe('×2');
	});
	it('take the place of a target only when nothing is said about it', async () => {
		expect((await read('en')).quest.objectives.map(onlyValues)).toEqual([true, false, false, true, true, true, true]);
	});
	it('tell nothing proven from a field that is not there', () => {
		const empty = { kind: 'serenade', things: [], numbers: [] } as const;
		const open = { things: [...empty.things], numbers: [...empty.numbers] };
		expect(nothingProven({ kind: 'serenade', ...open })).toBe(true);
		expect(nothingProven({ kind: 'talk', ...open })).toBe(false);
		expect(nothingProven({ kind: 'serenade', things: null, numbers: null })).toBe(false);
	});
	it('put a number into the hint without a unit and marked as inferred', async () => {
		for (const [locale, words] of [['en', 'Bring a reed of 250.'], ['ja', '250の葦を届ける。']] as const) {
			const { quest, page } = await read(locale);
			const hint = page.hintOf(quest, quest.objectives[1]!)!;
			expect(hint.complete).toBe(true);
			expect(hint.parts.map((p) => ('text' in p ? p.text : '?')).join('')).toBe(words);
			expect(hint.parts.filter((p) => 'text' in p && p.inferred)).toEqual([{ text: '250', fallback: null, inferred: true }]);
		}
	});
});

it('the sample follows the public contract', () => {
	expect(() => assertPublic(sample)).not.toThrow();
});
