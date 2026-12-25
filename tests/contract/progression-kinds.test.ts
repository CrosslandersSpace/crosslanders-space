import { describe, expect, it } from 'vitest';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

async function load(change: (f: Fixture) => void) {
	const f = fixture();
	change(f);
	const { report, projection } = await withPackage(f, (root) => importPackage(root));
	const progression = projection?.entities.find((e) => e.type === 'progression');
	const listOf = (id: string) => {
		const c = projection?.entities.find((e) => e.type === 'character' && e.id === id);
		return c?.type === 'character' ? c.progressions : null;
	};
	return { report, projection, progression, listOf, codes: report.issues.map((i) => i.code) };
}
const link = (character_id: number | null, reference_state: string) => ({ character: 'int_who', character_id, reference_state });
const state = (f: Fixture, kind: string | null, kind_state: string, sources: string[], character_ref: unknown = null) =>
	Object.assign(f.datasets.progressions![0]!, { kind, kind_state, kind_sources: sources, character_ref });
const self = [{ state: 'resolved', ref: { type: 'progression', id: '51' } }];

describe('what a progression belongs to', () => {
	it('is read, and its character gets it although neither older field says so', async () => {
		const { report, projection, progression, listOf, codes } = await load((f) => {
			state(f, 'character', 'given', ['int_source'], link(22, 'resolved'));
			Object.assign(f.datasets.progressions![0]!, { character: null, character_id: null });
			f.datasets.characters![0]!.progressions = [];
		});
		expect(report.status).toBe('accepted');
		expect(codes).not.toContain('unknown_field');
		expect(progression).toMatchObject({
			progressionKind: 'character',
			character: { state: 'resolved', ref: { type: 'character', id: '22' } }
		});
		expect(listOf('22')).toEqual(self);
		expect(listOf('21')).toEqual([]);
		expect(JSON.stringify(projection)).not.toMatch(/int_who|int_source/);
	});

	it('follows the new link where the older field disagrees', async () => {
		const { listOf, codes } = await load((f) => state(f, 'character', 'given', ['int_source'], link(22, 'resolved')));
		expect(listOf('21')).toEqual([]);
		expect(listOf('22')).toEqual(self);
		expect(codes).toContain('progression_does_not_name_character');
	});

	it('has no character when the new field says none, whatever the older one names', async () => {
		const { progression, listOf } = await load((f) => state(f, 'guild', 'given', ['int_source']));
		expect(progression).toMatchObject({ progressionKind: 'guild', character: { state: 'not_given' } });
		expect(listOf('21')).toEqual([]);
	});

	it.each(['unavailable', 'several'])('keeps the state of a link that is %s', async (word) => {
		const { progression } = await load((f) => state(f, 'character', 'given', ['int_source'], link(null, word)));
		expect(progression).toMatchObject({ character: { state: word } });
	});

	it('is unknown when it is not stated, conflicting or new, and none of these stops the import', async () => {
		for (const [kind, kindState, code] of [
			[null, 'not_given', null],
			[null, 'conflicting', 'conflicting_progression_kind'],
			['int_new', 'given', 'unknown_progression_kind']
		] as const) {
			const { report, progression, codes } = await load((f) => state(f, kind, kindState, ['int_source']));
			expect(report.status).toBe('accepted');
			expect(progression).toMatchObject({ progressionKind: 'unknown' });
			if (code) expect(codes).toContain(code);
			expect(JSON.stringify(report)).not.toContain('int_new');
		}
	});

	it('is not given in an older package, which keeps its own link', async () => {
		const { report, progression, listOf } = await load(() => {});
		expect(report.status).toBe('accepted');
		expect(progression).toMatchObject({ progressionKind: 'not_given', character: { ref: { id: '21' } } });
		expect(listOf('21')).toEqual(self);
	});

	it.each([
		['a kind without a source', 'kind_contradicts_its_state', (f: Fixture) => state(f, 'guild', 'given', [])],
		['a kind that is not given', 'kind_contradicts_its_state', (f: Fixture) => state(f, 'guild', 'not_given', ['int_source'])],
		['no kind that is given', 'kind_contradicts_its_state', (f: Fixture) => state(f, null, 'given', ['int_source'])],
		['a link without an ID', 'reference_contradicts_its_state', (f: Fixture) => state(f, 'character', 'given', ['int_source'], link(null, 'resolved'))],
		['one ID for several', 'reference_contradicts_its_state', (f: Fixture) => state(f, 'character', 'given', ['int_source'], link(21, 'several'))]
	])('rejects %s', async (_, code, change) => {
		const { report } = await load(change);
		expect(report.status).toBe('rejected');
		expect(report.issues[0]!.code).toBe(code);
	});
});
