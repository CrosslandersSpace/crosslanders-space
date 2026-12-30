/** Where the maps of the game have something. */
import { expect, it } from 'vitest';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { withGuidance } from '../fixtures/guidance.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';
import { stand, withStands } from '../fixtures/stands.ts';

async function load(change: (d: Fixture['datasets']) => void = () => {}, prepare = withStands) {
	const f = fixture();
	prepare(f);
	change(f.datasets);
	const { report, projection } = await withPackage(f, (root) => importPackage(root));
	return { report, projection, get: (id: string) => projection!.entities.find((e) => e.id === id) as unknown as Record<string, unknown> };
}
const to = (type: string, id: string) => ({ state: 'resolved', ref: { type, id } });

it('is a kind of place with its name and each landmark once, and nothing of maps, cells or versions is left', async () => {
	const { report, projection, get } = await load();
	expect(report.status).toBe('accepted');
	expect(report.issues.map((i) => i.code)).not.toContain('unknown_field');
	const [one] = get('21').stands as { name: { label: number } }[];
	expect(one).toEqual({ place: 'village', name: { state: 'resolved', label: expect.any(Number) }, changes: false, at: [to('landmark', '81')] });
	expect(projection!.labels).toContainEqual({ label: one!.name.label, locale: 'en', text: 'Reed Village' });
	expect(JSON.stringify(projection)).not.toMatch(/int_map_hash|1\.2\.3|\[12,34\]|other_landmarks/);
	expect(() => assertPublic(projection!)).not.toThrow();
});

it('names no landmark of a map that is made anew, neither there nor at the landmark', async () => {
	const { get } = await load();
	expect(get('11').stands).toEqual([{ place: 'wilderness', name: { state: 'resolved', label: expect.any(Number) }, changes: true, at: [] }]);
	expect(get('81').standingThere).toEqual([to('character', '21')]);
	expect(get('81').stands).toMatchObject([{ place: 'village', at: [] }]);
});

it('is that of its shop for whom the maps do not have, and else its own', async () => {
	expect((await load()).get('12').stands).toMatchObject([{ place: 'village', at: [] }]);
	const { get } = await load((d) => (d.items![1]!.stands_in = [stand('house_peak', null, [])]));
	expect(get('12').stands).toEqual([{ place: 'house_peak', name: { state: 'unavailable' }, changes: false, at: [] }]);
});

it('is null where no map has it, and absent in an older export', async () => {
	const { get } = await load((d) => delete d.characters![0]!.stands_in);
	expect(get('21').stands).toBeNull();
	expect(get('81').standingThere).toBeNull();
	const older = await load(undefined, withGuidance);
	for (const id of ['21', '11', '81']) expect(older.get(id)).not.toHaveProperty('stands');
	expect(older.get('81')).not.toHaveProperty('standingThere');
});

it('holds a package with a place or a certainty that nobody knows yet, and refuses a landmark that is not there', async () => {
	for (const strange of [stand('moon', 'IntVillage', []), stand('village', 'IntVillage', [], { always_there: 'yes' }), stand('village', 'IntVillage', [], { state: 'confirmed_source' })]) {
		const { report } = await load((d) => (d.characters![0]!.stands_in = [strange]));
		expect(report.status).toBe('held');
	}
	const { report } = await load((d) => (d.characters![0]!.stands_in = [stand('village', 'IntVillage', [[999]])]));
	expect(report.status).not.toBe('accepted');
});
