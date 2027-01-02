import { expect, it } from 'vitest';
import type { ItemSystems } from '../../src/lib/contracts/systems.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { viewsOf } from '../../src/lib/models/views.ts';
import type { ModelFacts } from '../../src/lib/server/assets/shown.ts';

const m = MESSAGES.en;
const facts: ModelFacts = { bytes: 1000, sample: false, differs: [], worn: false, beside: 40_000, lamp: 'glow', acting: null };
const claim = <T>(value: T, state = 'confirmed_source') => ({ state, value, reasons: [] });
const systems = (state: string, ...sizes: { width: number; depth: number; height: number }[]) => ({ footprint: claim({ sizes }, state), placement: claim([{ surface: 'ground' }]) }) as unknown as ItemSystems;
const cells = { width: 2, depth: 1, height: 3 };

it('has the buttons of the thing, and its cells in words with what is not certain about them', () => {
	const views = viewsOf(facts, systems('candidate', cells), m);
	expect(views).toMatchObject({ same: true, lamp: 'glow' });
	expect(views.size).toBe(m.models.likely(m.models.cells(2, 1, 3)));
	expect(views.sizeNote).toContain(views.size);
	expect(views.sizeNote).toContain(m.systems.state.candidate);
	expect(viewsOf(facts, systems('confirmed_source', cells), m).size).toBe(m.models.cells(2, 1, 3));
	expect(viewsOf(facts, systems('confirmed_source', cells, { ...cells, width: 4 }), m).sizeNote).toContain(m.models.severalCells);
});
it('names no size of a file on any button', () => {
	for (const { models, boards, fashion } of Object.values(MESSAGES)) for (const words of [models.open, models.same, boards.outfit.open, fashion.open]) expect(words).not.toMatch(/\d ?[KM]?B\b|bytes/i);
});
it('says nothing of cells for what is worn, and has no button for what is not there', () => {
	expect(viewsOf({ ...facts, worn: true, beside: null, lamp: null }, systems('confirmed_source', cells), m)).toEqual({ same: false, cells: false, lamp: null, size: '', sizeNote: '', lacks: '' });
	expect(viewsOf(facts, undefined, m)).toMatchObject({ cells: false, size: '', sizeNote: '' });
});
it('says of a movement what is missing, and nothing if all of it is there', () => {
	const acting = (lacks: NonNullable<ModelFacts['acting']>['lacks']) => viewsOf({ ...facts, worn: true, beside: null, lamp: null, acting: { roles: 1, lacks } }, undefined, m).lacks;
	expect(acting(['effects', 'sound'])).toBe('Still missing from this movement: effects, sound.');
	expect(acting([])).toBe('');
});
