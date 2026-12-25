import { describe, expect, it } from 'vitest';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import type { WebItem } from '../../src/lib/contracts/web.ts';
import { ENTRIES_PER_LIST, limitEntries, readPage } from '../../src/lib/server/read-model/read.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';

const view = (id: string) => VIEWS.find((v) => v.id === id)!;
const page = (id: string, entity: string | null = null, n = 1) =>
	readPage(view(id), entity, 'en', n);

describe('read model', () => {
	it('has a list for every view in every locale', () => {
		for (const v of VIEWS)
			for (const locale of LOCALES) expect(readPage(v, null, locale), v.id).not.toBeNull();
	});

	it('has no page behind the last one and none for an unknown ID', () => {
		for (const id of ['I01V', 'G06', 'G07', 'G09']) expect(page(id, null, 2), id).toBeNull();
		expect(page('I01V', '999')).toBeNull();
		// A recipe has no page of its own, and an ID of another type is not an item.
		expect(page('G07', '7')).toBeNull();
		expect(page('I01V', '3')).toBeNull();
	});

	it('shows recipes, shops and the progression of a character', () => {
		expect(page('G07')).toMatchObject({ kind: 'records', records: [{ type: 'recipe' }] });
		expect(page('G06')).toMatchObject({ records: [{ type: 'shop' }, { type: 'shop' }] });
		expect(page('G05', '3')).toMatchObject({ progressions: [{ type: 'progression', id: '8' }] });
	});

	it('sends a list only names, and a page no text of unrelated entities', () => {
		const list = page('I01V');
		if (list?.kind !== 'links') throw new Error('not a list');
		expect(list.texts.texts.every((t) => t.field === 'name' && t.ref.type === 'item')).toBe(true);
		const quest = page('G02', '4');
		if (quest?.kind !== 'entity') throw new Error('not an entity');
		const others = quest.texts.texts.filter((t) => t.ref.type !== 'quest' || t.ref.id !== '4');
		expect(others.length).toBeGreaterThan(0);
		expect(others.every((t) => t.field === 'name')).toBe(true);
	});

	it('says how many entries of an item it leaves out', () => {
		const item = sample.entities.find((e): e is WebItem => e.type === 'item' && e.uses.length > 0)!;
		const uses = Array.from({ length: ENTRIES_PER_LIST + 7 }, () => item.uses[0]!);
		const limited = limitEntries({ ...item, uses });
		expect((limited.entity as WebItem).uses).toHaveLength(ENTRIES_PER_LIST);
		expect(limited.omitted.uses).toBe(7);
		expect(limitEntries(item).omitted).toEqual({ acquisition: 0, uses: 0 });
	});
});
