/** Songs and instruments in a package. */
import { describe, expect, it } from 'vitest';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage } from '../fixtures/package.ts';

const SONG = { state: 'confirmed_source', reasons: [], seconds: 61.5, beats_per_minute: 120.5, tempo_changes: false, parts: [{ part: 'melody', notes: 4 }, { part: 'special', notes: 1 }], score_sha256: 'cd'.repeat(32) };
const PIPE = { state: 'confirmed_source', reasons: [], preferred_parts: ['lead', 'melody'], sound: 'synthesized', notes: { lowest: 48, highest: 84 } };
type Row = Record<string, unknown>;
const load = (song?: Row, instrument?: Row) => {
	const f = fixture();
	const [first, second] = f.datasets.items as [Row, Row];
	if (song) first.song = song;
	if (instrument) second.instrument = instrument;
	return withPackage(f, async (root) => ({ ...(await importPackage(root)), ids: [first.id, second.id].map(String) }));
};
const get = (p: WebProjection | null, id: string) => p!.entities.find((e) => e.id === id && e.type === 'item');

describe('a song', () => {
	it('is read with its parts, and nothing of its file is left', async () => {
		const { report, projection, ids } = await load(SONG, PIPE);
		expect(report.status).toBe('accepted');
		for (const code of ['unknown_field', 'unknown_reason']) expect(report.issues.map((i) => i.code)).not.toContain(code);
		const parts = [{ part: 'melody', notes: 4 }, { part: 'special', notes: 1 }];
		expect(get(projection, ids[0]!)).toMatchObject({ song: { state: 'confirmed_source', value: { seconds: 61.5, beatsPerMinute: 120.5, tempoChanges: false, parts } }, instrument: null });
		expect(get(projection, ids[1]!)).toMatchObject({ song: null, instrument: { value: { parts: ['lead', 'melody'] } } });
		expect(JSON.stringify(projection)).not.toMatch(/cdcd|synthesized/);
		expect(() => assertPublic(projection!)).not.toThrow();
	});
	it('that was not read is unknown, without a complaint', async () => {
		const { report, projection, ids } = await load({ state: 'unresolved', reasons: ['score_not_read'] });
		expect(report.issues.map((i) => i.code)).not.toContain('unknown_reason');
		expect(get(projection, ids[0]!)).toMatchObject({ song: { state: 'unknown', value: null } });
	});
	it('is absent where the export has no such field', async () => {
		const { projection, ids } = await load();
		for (const key of ['song', 'instrument']) expect(get(projection, ids[0]!)).not.toHaveProperty(key);
	});
	it.each([{ seconds: 0 }, { parts: [] }, { seconds: null }, { parts: [{ part: 'choir', notes: 1 }] }, { state: 'unresolved' }])('is refused with %o', async (change) => {
		expect((await load({ ...SONG, ...change })).report.status).not.toBe('accepted');
	});
});
