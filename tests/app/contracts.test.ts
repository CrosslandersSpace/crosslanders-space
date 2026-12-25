import { describe, expect, it } from 'vitest';
import { targetDisplay } from '../../src/lib/contracts/links.ts';
import { isLocale, LOCALES } from '../../src/lib/contracts/locales.ts';
import { resolveView, VIEWS } from '../../src/lib/contracts/views.ts';
import { quantityText, slotText } from '../../src/lib/display.ts';
import { MESSAGES, messagesFor } from '../../src/lib/messages.ts';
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
	it('links only a resolved target with a public name', () => {
		expect(targetDisplay({ state: 'resolved', ref }, 'en', () => 'Lamp')).toEqual({
			known: true,
			name: 'Lamp',
			href: '/en/items/12'
		});
		expect(targetDisplay({ state: 'resolved', ref }, 'en', () => null)).toEqual({ known: false });
		for (const state of ['unresolved', 'unavailable', 'not_given'] as const)
			expect(targetDisplay({ state }, 'en', () => 'Lamp')).toEqual({ known: false });
	});
	it('gives no link to a type without a page', () => {
		const target = { state: 'resolved', ref: { type: 'recipe', id: '41' } } as const;
		expect(targetDisplay(target, 'en', () => 'Recipe')).toMatchObject({ known: true, href: null });
	});
	it('shows a missing quantity as unknown and zero as zero', () => {
		expect(quantityText({ state: 'not_given' }, m)).toBe(m.quantityUnknown);
		expect(quantityText({ state: 'not_given' }, m)).not.toMatch(/\d/);
		expect(quantityText({ state: 'given', value: 0 }, m)).toBe('×0');
	});
	it('does not name what a choice or condition stands for', () => {
		const quantity = { state: 'not_given' } as const;
		expect(slotText({ kind: 'choice', options: 3, quantity }, m)).toContain('3');
		expect(slotText({ kind: 'condition', quantity }, m)).toBe(m.condition);
	});
});

it('the sample follows the public contract', () => {
	expect(() => assertPublic(sample)).not.toThrow();
});
