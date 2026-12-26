import { describe, expect, it } from 'vitest';
import { entityPath, targetDisplay } from '../../src/lib/contracts/links.ts';
import { isLocale, LOCALES } from '../../src/lib/contracts/locales.ts';
import { resolveView, VIEWS } from '../../src/lib/contracts/views.ts';
import { fillTemplate } from '../../src/lib/hints.ts';
import { aimsAtCondition, quantityText, slotText } from '../../src/lib/display.ts';
import { MESSAGES, messagesFor } from '../../src/lib/messages.ts';
import { readPage, sampleData } from '../../src/lib/server/read-model/read.ts';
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

describe('locales', () => {
	it('are matched exactly', () => {
		expect(LOCALES).toHaveLength(13);
		expect(isLocale('pt-BR')).toBe(true);
		for (const wrong of ['pt-br', 'xx', '', undefined]) expect(isLocale(wrong)).toBe(false);
	});
	it('say so when the interface is not translated', () => {
		expect(messagesFor('ja').fallback).toBe(false);
		expect(messagesFor('de')).toEqual({ messages: MESSAGES.en, language: 'en', fallback: true });
	});
});

describe('display', () => {
	const m = MESSAGES.en;
	const ref = { type: 'item', id: '12' } as const;
	const path = (r: Parameters<typeof entityPath>[0]) => entityPath(r, 'en');
	it('links only a resolved target with a public name', () => {
		expect(targetDisplay({ state: 'resolved', ref }, () => 'Lamp', path)).toEqual({
			known: true,
			name: 'Lamp',
			href: '/en/items/12'
		});
		expect(targetDisplay({ state: 'resolved', ref }, () => null, path)).toEqual({
			known: false,
			state: 'no_text'
		});
		for (const state of ['unresolved', 'unavailable', 'not_given'] as const)
			expect(targetDisplay({ state }, () => 'Lamp', path)).toEqual({ known: false, state });
	});
	it('gives no link to a type without a page', () => {
		const target = { state: 'resolved', ref: { type: 'collection', id: '61' } } as const;
		expect(targetDisplay(target, () => 'Set', path)).toMatchObject({ known: true, href: null });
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
			parts: [{ text: 'Bring ', fallback: null, inferred: false }, { text: 'Lamp', fallback: null, inferred: true }]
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
			const content = await readPage(sampleData.source, resolveView('guide/quests/4')!.view, '4', locale);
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

it('the sample follows the public contract', () => {
	expect(() => assertPublic(sample)).not.toThrow();
});
