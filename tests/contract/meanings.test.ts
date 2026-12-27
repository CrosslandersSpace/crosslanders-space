/** What the game client does with values: checks before handing something in, the unit of an offering, tests of a tutorial. */
import { describe, expect, it } from 'vitest';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { withLore } from '../fixtures/lore.ts';
import { withMeanings } from '../fixtures/meanings.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

type Change = (d: Fixture['datasets']) => void;
async function load(change: Change = () => {}, prepare = withMeanings) {
	const f = fixture();
	prepare(f);
	change(f.datasets);
	return withPackage(f, (root) => importPackage(root));
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each test looks at the fields of its own record
const get = (p: WebProjection | null, id: string) => p!.entities.find((e) => e.id === id) as unknown as Record<string, any>;
const contributionOf = (p: WebProjection | null) =>
	p!.entities.flatMap((e) => (e.type === 'item' ? (e.systems?.offering ?? []) : [])).map((o) => o.contribution?.value)[0];

describe('what the client does', () => {
	it('is read without an unknown field or reason', async () => {
		const { report, projection } = await load();
		expect(report.status).toBe('accepted');
		for (const code of ['unknown_field', 'unknown_reason']) expect(report.issues.map((i) => i.code)).not.toContain(code);
		expect(() => assertPublic(projection!)).not.toThrow();
	});
	it('keeps checks, checks that nobody read and an older export apart', async () => {
		const { projection } = await load();
		expect(get(projection, '82').entryChecks).toEqual({ lengthSeconds: 7200, better: 'lower' });
		expect(get(projection, '82').entry).toMatchObject({ state: 'candidate', reasons: ['final_ranking_not_read'] });
		expect(get(projection, '83').entryChecks).toBeNull();
		expect(get((await load(undefined, withLore)).projection, '82')).not.toHaveProperty('entryChecks');
	});
	it('gives the amount of an offering a unit only where the export does', async () => {
		expect(contributionOf((await load()).projection)).toMatchObject({ amount: 70, unit: 'recipient_progression_points' });
		expect(contributionOf((await load(undefined, withLore)).projection)).toMatchObject({ amount: 70, unit: 'unknown' });
	});
	it('says how far the tests of a tutorial were read', async () => {
		expect(get((await load()).projection, '84').conditions).toEqual({ state: 'candidate', value: 'tests_partly_read', reasons: [] });
		const { projection, report } = await load((d) =>
			Object.assign(d.tutorials![0]!.display_conditions, { state: 'confirmed_source', conditions_state: 'tests_read', reasons: [] })
		);
		expect(report.status).toBe('accepted');
		expect(get(projection, '84').conditions).toEqual({ state: 'confirmed_source', value: 'tests_read', reasons: [] });
	});
});

describe('a package does not get in', () => {
	const entry = (over: object): Change => (d) => Object.assign(d.tournaments![0]!.entry, over);
	const conditions = (over: object): Change => (d) => Object.assign(d.tutorials![0]!.display_conditions, over);
	const contribution = (over: object): Change => (d) => Object.assign(d.offerings![0]!.variants[0].contribution, over);
	it.each<[string, Change, string]>([
		['with only some of the checks', entry({ length_seconds: null }), 'value_contradicts_its_state'],
		['with a length of nothing', entry({ length_seconds: 0 }), 'value_contradicts_its_state'],
		['with a check that is not made', entry({ obtained_after_start: false }), 'value_contradicts_its_state'],
		['with checks that do not say what is open', entry({ reasons: [] }), 'value_contradicts_its_state'],
		['with a word for what is better that nobody knows', entry({ better: 'int_new' }), 'unknown_value'],
		['with a final ranking, which nobody has seen yet', entry({ final_ranking: 'int_new' }), 'unknown_value'],
		['with a tutorial read in part and called confirmed', conditions({ state: 'confirmed_source' }), 'candidate_stated_as_confirmed'],
		['with a tutorial read in full and called a candidate', conditions({ conditions_state: 'tests_read' }), 'candidate_stated_as_confirmed'],
		['with a tutorial read in part without a reason', conditions({ reasons: [] }), 'value_contradicts_its_state'],
		['with a unit without its reason', contribution({ reasons: [] }), 'value_contradicts_its_state'],
		['with a unit without an amount', contribution({ amount: null }), 'value_contradicts_its_state']
	])('%s', async (_, change, code) => {
		const { report } = await load(change);
		const status = code === 'value_contradicts_its_state' ? 'rejected' : 'held';
		expect(report.status).toBe(status);
		expect(report.issues.filter((i) => i.level === status).map((i) => i.code)).toContain(code);
		expect(JSON.stringify(report)).not.toContain('int_new');
	});
});
