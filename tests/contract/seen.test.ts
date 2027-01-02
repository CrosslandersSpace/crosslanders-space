/** What somebody saw in the game: read with its place, held if a word is new, refused if it contradicts itself. */
import { describe, expect, it } from 'vitest';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import { SEEN_WHAT, type SeenFact } from '../../src/lib/contracts/seen.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';
import { withRecorded } from '../fixtures/recorded.ts';
import { answer, ANSWERS, countSeen, withSeen } from '../fixtures/seen.ts';

type Row = Record<string, unknown>;
async function load(change: (f: Fixture) => void = () => {}, count = true) {
	const f = fixture();
	withSeen(f);
	change(f);
	if (count) countSeen(f);
	return withPackage(f, (root) => importPackage(root));
}
/** The package with these answers in the place of all others of a record. */
const having = (dataset: string, id: number, ...own: Row[]) => load((f) => (f.datasets[dataset]!.find((r) => r.id === id)!.seen_in_game = own));
const of = (p: WebProjection | null, id: string) => (p!.entities.find((e) => e.id === id) as { seenInGame?: SeenFact[] }).seenInGame;
const to = (type: string, id: string) => ({ state: 'resolved', ref: { type, id } });
const reported = { year: 2026, month: 1, day: 5 };
const codes = (report: { issues: { code: string }[] }) => report.issues.map((i) => i.code);

describe('what was seen in the game', () => {
	it('is read for every question, and nothing internal is left', async () => {
		const { report, projection } = await load();
		expect(report.status).toBe('accepted');
		expect(codes(report)).not.toContain('unknown_field');
		const all = projection!.entities.flatMap((e) => ('seenInGame' in e ? e.seenInGame! : []));
		expect(all.map((f) => f.what).sort()).toEqual([...SEEN_WHAT].sort());
		expect(JSON.stringify(projection)).not.toMatch(/\bint_|Int[A-Z]|Owner|2026-01-05|I\d\d\.\d\d/);
		expect(() => assertPublic(projection!)).not.toThrow();
	});
	it('says what it is about', async () => {
		const { projection } = await load();
		const one = (id: string, what: string) => of(projection, id)!.find((f) => f.what === what);
		const seen = (value: unknown, inFiles: unknown = null, state = 'confirmed_observation') => [{ value, inFiles, state, reported }];
		expect(one('12', 'footprint_width')).toEqual({ what: 'footprint_width', place: [0], answers: seen(4, 3, 'conflict') });
		expect(one('12', 'can_be_given')).toEqual({ what: 'can_be_given', level: 4, answers: seen(false) });
		expect(one('11', 'back_next_day')).toEqual({ what: 'back_next_day', answers: seen(true) });
		expect(one('14', 'stated_source')).toEqual({ what: 'stated_source', answers: seen({ words: 'Seen beside a pond' }) });
		expect(one('31', 'shown_number')).toEqual({ what: 'shown_number', place: [1], answers: seen('not_shown') });
		expect(one('31', 'offered')).toEqual({ what: 'offered', of: to('character', '21'), level: 2, answers: seen(true) });
		expect(one('31', 'learned_recipe')).toEqual({ what: 'learned_recipe', place: [0], answers: seen({ recipe: to('recipe', '41') }) });
		expect(one('82', 'awarded_quantity')).toEqual({ what: 'awarded_quantity', place: [0, 0], answers: seen(3, 300, 'conflict') });
		// The text is the one that the item has.
		const item = projection!.entities.find((e) => e.id === '11') as { howToUse?: { value: unknown }[] };
		expect(one('11', 'works_as_text_says')!.text).toEqual(item.howToUse![1]!.value);
	});
	it('changes nothing else that a record says', async () => {
		const f = fixture();
		withRecorded(f);
		const { projection: before, report } = await withPackage(f, (root) => importPackage(root));
		expect(report.status).toBe('accepted');
		const { projection } = await load();
		const without = projection!.entities.map((e) => Object.fromEntries(Object.entries(e).filter(([field]) => field !== 'seenInGame')));
		expect(without).toEqual(before!.entities);
		expect(projection!.texts).toEqual(before!.texts);
		expect(referencesOf(projection!.entities)).toEqual(referencesOf(before!.entities));
	});
	it('joins the answers to one question, and only those', async () => {
		const offered = (over: Row) => answer('I04.02', 'offered', true, { of_id: 21, of_state: 'resolved', level: 2, ...over });
		const { projection, report } = await having('quests', 31, offered({}), offered({ reported_on: '2026-01-06' }), offered({ level: 1 }), offered({ of_id: 51 }));
		expect(report.status).toBe('accepted');
		expect(of(projection, '31')!.map((f) => [f.of, f.level, f.answers.length])).toEqual([
			[to('character', '21'), 2, 2],
			[to('character', '21'), 1, 1],
			[to('progression', '51'), 2, 1]
		]);
	});
	it('does not take two things that are not published for one', async () => {
		const hidden = (value: boolean) => answer('I04.01', 'offered_right_after', value, { of_state: 'unavailable' });
		const { projection, report } = await having('quests', 31, hidden(true), hidden(false));
		expect(report.status).toBe('accepted');
		expect(of(projection, '31')!.map((f) => f.answers.length)).toEqual([1, 1]);
	});
	it('keeps answers that differ, and a conflict with a recipe that is not published', async () => {
		const sold = (value: boolean) => answer('I24.04', 'can_be_sold', value, { state: 'conflict' });
		expect(of((await having('items', 14, sold(true), sold(false))).projection, '14')).toMatchObject([{ answers: [{ value: true, state: 'conflict' }, { value: false }] }]);
		const hidden = answer('I03.03', 'learned_recipe', null, { index: [0], state: 'conflict' });
		expect(of((await having('quests', 31, hidden)).projection, '31')).toMatchObject([{ answers: [{ value: { recipe: { state: 'unavailable' } }, state: 'conflict' }] }]);
	});
	it('says if it is about some settings of an item only', async () => {
		const { projection } = await load((f) => {
			const lamp = f.datasets.items![1]!;
			lamp.config_names = ['int_lamp', 'int_lamp_b'];
			lamp.seen_in_game = [answer('I21.04', 'on_table', true), answer('I21.04', 'at_waystation', true, { records: 2 })];
		});
		expect(of(projection, '12')!.slice(0, 2)).toMatchObject([{ partly: true }, { what: 'at_waystation' }]);
		expect(of(projection, '12')![1]).not.toHaveProperty('partly');
	});
	it('is absent for an older export', async () => {
		const f = fixture();
		withRecorded(f);
		const { projection, report } = await withPackage(f, (root) => importPackage(root));
		expect(report.status).toBe('accepted');
		for (const e of projection!.entities) expect(e).not.toHaveProperty('seenInGame');
	});

	const sold = (over: Row = {}, value: unknown = true) => answer('I24.04', 'can_be_sold', value, over);
	it.each<[string, string, number, Row]>([
		['a question', 'items', 11, answer('I24.04', 'can_be_eaten', true)],
		['a question of another kind of record', 'items', 11, answer('I04.01', 'offered_right_after', true, { of_id: 32, of_state: 'resolved' })],
		['a question under another attribute', 'items', 11, { ...sold(), attribute: 'I24.03' }],
		['a state', 'items', 11, sold({ state: 'candidate' })],
		['a field', 'items', 11, sold({ place: 'int_place' })],
		['somebody else', 'items', 11, sold({ by: 'Visitor' })],
		['a meaning', 'quests', 31, answer('I02.04', 'target_number', 7, { index: [0], meaning: 'shown_number' })],
		['a way to discover', 'landmarks', 81, answer('I20.03', 'discovered_by', 'int_way')],
		['a word for no number', 'quests', 31, answer('I02.04', 'shown_number', 'hidden', { index: [0] })],
		['unfinished words', 'items', 14, answer('I23.03', 'stated_source', 'TEMP')]
	])('holds the package for %s that is new', async (_, dataset, id, own) => {
		const { report } = await having(dataset, id, own);
		expect(report.status).toBe('held');
		expect(JSON.stringify(report)).not.toMatch(/int_place|int_way|Visitor|can_be_eaten/);
	});
	it.each<[string, string, number, Row[]]>([
		['no answer', 'items', 11, []],
		['one answer twice', 'items', 11, [sold(), sold()]],
		['no setting', 'items', 11, [sold({ records: 0 })]],
		['a place that it has none of', 'items', 11, [sold({ index: [0] })]],
		['a level that it is not about', 'items', 11, [sold({ level: 1 })]],
		['a text that it is not about', 'items', 11, [sold({ text_key: 'IntPress' })]],
		['another thing that it is not about', 'items', 11, [sold({ of_id: 12, of_state: 'resolved' })]],
		['a meaning that it has none of', 'items', 11, [sold({ meaning: 'target_number' })]],
		['no other thing', 'quests', 31, [answer('I04.01', 'offered_right_after', true)]],
		['no level', 'offerings', 12, [answer('I26.01', 'can_be_given', true)]],
		['no meaning', 'quests', 31, [answer('I02.04', 'target_number', 7, { index: [0] })]],
		['an objective that is not there', 'quests', 31, [answer('I02.04', 'shown_number', 7, { index: [9] })]],
		['a level that is not there', 'progressions', 51, [answer('I24.01', 'level_points', 5, { level: 9 })]],
		['something unlocked at a level that is not there', 'progressions', 51, [answer('I24.01', 'unlocked', true, { of_id: 12, of_state: 'resolved', level: 9 })]],
		['a reward that is not there', 'collections', 61, [answer('I11.03', 'reward_quantity', 5, { index: [9] })]],
		['a text of another item', 'items', 12, [answer('I09.02', 'works_as_text_says', true, { text_key: 'IntPress' })]],
		['another number than the files', 'items', 12, [answer('I21.05', 'footprint_width', 4, { index: [0], in_files: 4 })]],
		['points that no setting adds', 'offerings', 12, [answer('I26.04', 'points_added', 71, { in_files: 71 })]],
		['a number per day that the role does not have', 'guild_roles', 71, [answer('I16.01', 'stashes_per_day', 3, { in_files: 3 })]],
		['a difference that is no conflict', 'collections', 61, [answer('I11.03', 'reward_quantity', 6, { index: [0], in_files: 5 })]],
		['a conflict without a difference', 'items', 11, [sold({ state: 'conflict' })]],
		['a thing of another kind', 'recipes', 41, [answer('I10.04', 'shown_at_station', true, { of_id: 21, of_state: 'resolved' })]],
		['yes for a number', 'items', 12, [answer('I21.05', 'footprint_width', true, { index: [0], in_files: 3, state: 'conflict' })]]
	])('refuses %s', async (_, dataset, id, own) => {
		expect((await having(dataset, id, ...own)).report.status).toBe('rejected');
	});
	it('refuses a package that counts another number of answers', async () => {
		const { report } = await load((f) => (f.validation.seen_in_game.shown += 1), false);
		expect(report.status).toBe('rejected');
		expect(codes(report)).toContain('observation_count_mismatch');
		expect((await load((f) => delete f.validation.seen_in_game, false)).report.status).toBe('rejected');
	});
	it('has an answer to every question in the invented package', () => {
		expect(Object.values(ANSWERS).flatMap((r) => Object.values(r).flat().map((a) => a.what)).sort()).toEqual([...SEEN_WHAT].sort());
	});
});
