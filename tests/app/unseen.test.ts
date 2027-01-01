import { describe, expect, it } from 'vitest';
import { bookProblems } from '../../src/lib/contracts/book.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { sample as sampleProjection } from '../../src/lib/server/read-model/sample.ts';
import { withoutUnseen } from '../../tools/test-site/unseen.ts';

const refs = (x: unknown): string[] => (Array.isArray(x) ? x.flatMap(refs) : x === null || typeof x !== 'object' ? [] : [...('type' in x && 'id' in x ? [`${x.type}/${x.id}`] : []), ...Object.values(x).flatMap(refs)]);
const items = (p: WebProjection) => p.entities.flatMap((e) => (e.type === 'item' ? [e.id] : []));

describe('what nobody has met in the game', () => {
	it.each(items(sampleProjection))('is nowhere in the data of the site: %s', async (id) => {
		const before = JSON.stringify(sampleProjection);
		const now = withoutUnseen(sampleProjection, [id]);
		expect(items(now)).toEqual(items(sampleProjection).filter((other) => other !== id));
		expect(refs(now)).not.toContain(`item/${id}`);
		expect(now.texts.length).toBeLessThanOrEqual(sampleProjection.texts.length);
		// All else stays, and the release is as it was.
		expect(now.entities.filter((e) => e.type !== 'item').map((e) => e.id)).toEqual(sampleProjection.entities.filter((e) => e.type !== 'item').map((e) => e.id));
		expect(JSON.stringify(sampleProjection)).toBe(before);
		expect(createMemorySource(now)).toBeTruthy();
	});

	it('changes nothing without a list, and refuses a number that is no item', () => {
		expect(withoutUnseen(sampleProjection, [])).toBe(sampleProjection);
		expect(() => withoutUnseen(sampleProjection, ['999999'])).toThrow('999999');
	});

	it('cannot stand in the book as well', () => {
		const source = { items: [{ id: '2', kind: 'currencies' as const }], faces: {}, tiles: {} };
		expect(bookProblems({ ...source, unseen: ['3'] })).toEqual([]);
		expect(bookProblems({ ...source, unseen: ['2'] })).toEqual(['unseen']);
		expect(bookProblems({ ...source, unseen: ['x'] })).toEqual(['unseen']);
	});
});
