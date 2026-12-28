/** What somebody saw in the game, beside what the files say, on the pages. */
import { describe, expect, it } from 'vitest';
import { SEEN_WHAT, type SeenAnswer, type SeenFact } from '../../src/lib/contracts/seen.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { sampleSeen, seenOn } from '../../src/lib/server/read-model/sample-seen.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

type Reader = Parameters<typeof openPage>[1];
const PATHS: Record<string, string> = {
	'1': 'items/1', '2': 'items/2', '4': 'guide/tasks/4', '5': 'guide/quests/5', '6': 'items/collection', '7': 'guide/crafting/7', '8': 'guide/people/3',
	'13': 'guide/guild?list=roles', '15': 'guide/explore/15', '16': 'guide/activities/16'
};
const flat = (text: string) => text.replace(/\s+/g, ' ').trim();
async function open(path: string, reader?: Reader) {
	const { body } = await openPage(path, reader);
	const all = elements(body, 'p').filter((e) => e.attributes['data-seen'] !== undefined);
	return { body, text: flat(textOf(body)), seen: all.map((e) => ({ what: e.attributes['data-seen'], state: e.attributes['data-state'], text: flat(textOf(e)) })) };
}
/** A page of the sample with other answers of one record. */
const having = (id: string, seenInGame: SeenFact[] | undefined, change: (e: Record<string, unknown>) => void = () => {}) =>
	changed((copy) => {
		for (const e of copy.entities as unknown as Record<string, unknown>[])
			if (e.id === id) {
				if (seenInGame) e.seenInGame = seenInGame;
				else delete e.seenInGame;
				change(e);
			}
	});
const answer = (value: SeenAnswer['value'], over: Partial<SeenAnswer> = {}): SeenAnswer => ({ value, inFiles: null, state: 'confirmed_observation', reported: seenOn(5), ...over });

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale].seen;
	const day = (n: number) => (locale === 'en' ? `January ${n}, 2026` : `2026年1月${n}日`);

	it.each(Object.entries(PATHS))('every answer of record %s is on its page once', async (id, path) => {
		const { seen } = await open(`/${locale}/${path}`);
		const lines = sampleSeen[id]!.flatMap((f) => [...new Set(f.answers.map((a) => a.state))].map((state) => `${f.what} ${state}`));
		expect(seen.map((s) => `${s.what} ${s.state}`).sort()).toEqual(lines.sort());
		for (const s of seen) {
			expect(s.text).toContain(day(5));
			expect(s.text.startsWith(`${s.state === 'conflict' ? m.conflict : m.checked}: `)).toBe(true);
			expect(s.text).not.toMatch(/undefined|\{|\}/);
		}
	});
	it('the sample has every question', () => {
		expect(new Set(Object.values(sampleSeen).flat().map((f) => f.what))).toEqual(new Set(SEEN_WHAT));
	});
	it('a conflict has both values, and neither is called checked', async () => {
		const { seen } = await open(`/${locale}/items/2`);
		const { text } = seen.find((s) => s.what === 'footprint_width')!;
		expect(text).toContain(`${m.inGame}: 4`);
		expect(text).toContain(`${m.inFiles}: 3`);
		expect(text).toContain(m.filesDiffer);
		expect(text).not.toContain(m.checked);
		expect(text).toContain(m.only([m.about.entry]));
	});
	it('answers that do not agree are both there with their days', async () => {
		const { seen } = await open(`/${locale}/items/1`);
		const { text } = seen.find((s) => s.what === 'can_be_sold')!;
		expect(text).toContain(m.seenDiffer);
		expect(text).not.toContain(m.filesDiffer);
		for (const words of [m.yes, m.no, day(5), day(6)]) expect(text).toContain(words);
		// The same answer twice is one answer with two days.
		expect(seen.find((s) => s.what === 'can_be_gifted')!.text).toContain(m.reported([day(5), day(6)].join(MESSAGES[locale].search.between)));
	});
	it('says how far an answer goes', async () => {
		const { seen } = await open(`/${locale}/guide/quests/5`);
		const text = (what: string) => seen.find((s) => s.what === what)!.text;
		expect(text('target_number')).toContain(m.only([m.about.objective]));
		expect(text('shown_number')).toContain(m.noNumber);
		expect(text('offered')).toContain(m.only([m.about.thing, m.about.level]));
		expect(text('offered')).toContain(m.open.offered);
		expect(text('offered_right_after')).toContain(m.open.offered_right_after);
		expect(text('usable_as_member')).toContain(m.no);
		expect((await open(`/${locale}/items/1`)).seen.find((s) => s.what === 'back_next_day')!.text).toContain(m.partly);
	});
	it('a difference that is not published is said without what it is', async () => {
		const conflict = answer({ recipe: { state: 'unavailable' } }, { state: 'conflict' });
		const { seen } = await open(`/${locale}/guide/tasks/4`, having('4', [{ what: 'learned_recipe', place: [0], answers: [conflict] }]));
		expect(seen).toHaveLength(1);
		expect(seen[0]!.text).toContain(m.hiddenDiffer);
		// Not that there is something that is not published.
		expect(seen[0]!.text).not.toMatch(/publish|公開/);
	});
	it('a thing that is open is not named, and the sentence stays one', async () => {
		const { seen } = await open(`/${locale}/items/1`);
		expect(seen.find((s) => s.what === 'same_speed_as')!.text).toContain(m.ask.same_speed_as.replace('{of}', m.something));
	});
	it('an answer about a part that the item does not have is on its page all the same', async () => {
		const bare = having('2', sampleSeen['2']!.concat(sampleSeen['1']!.filter((f) => f.text === undefined)), (e) => {
			delete e.systems;
		});
		const { seen, body } = await open(`/${locale}/items/2`, bare);
		expect(seen.map((s) => s.what).sort()).toEqual([...sampleSeen['2']!, ...sampleSeen['1']!.filter((f) => f.text === undefined)].map((f) => f.what).sort());
		expect(elements(body, 'h2').map((h) => flat(textOf(h)))).toContain(m.title);
	});
	it.each([['9', 'guide/guild'], ['10', 'guide/activities'], ['14', 'guide/activities']])('an answer about the levels of progression %s is on its page, whatever its kind', async (id, path) => {
		const facts = sampleSeen['8']!.map((f) => (f.level === undefined ? f : { ...f, level: 1 }));
		const { seen } = await open(`/${locale}/${path}`, having(id, facts));
		expect(seen.map((s) => s.what).sort()).toEqual(facts.map((f) => f.what).sort());
	});
	it('a general note about what is open leaves out what was checked, and only then', async () => {
		const note = MESSAGES[locale].recorded.tradeOpen;
		const [gift] = sampleSeen['1']!.filter((f) => f.what === 'can_be_gifted');
		const [sold] = sampleSeen['1']!.filter((f) => f.what === 'can_be_sold');
		const said = async (facts: SeenFact[]) => (await open(`/${locale}/items/1`, having('1', facts))).text;
		expect(await said([gift!])).toMatch(new RegExp(`${note} ?${m.exception}`));
		for (const facts of [[], [sold!]]) {
			const text = await said(facts);
			expect(text).toContain(note);
			expect(text).not.toContain(m.exception);
		}
		expect((await open(`/${locale}/items/2`)).text.split(m.exception)).toHaveLength(4);
	});
	it('words that somebody read have no language that nobody gave', async () => {
		const { body } = await open(`/${locale}/items/1`);
		const said = elements(body, 'span').filter((e) => textOf(e).includes('Sample words of a screen'));
		expect(said.some((e) => e.attributes.lang === '')).toBe(true);
	});
	it('a page without an answer says nothing of them', async () => {
		for (const [id, path] of Object.entries(PATHS)) {
			const { seen, text } = await open(`/${locale}/${path}`, having(id, undefined));
			expect(seen).toEqual([]);
			expect(text).not.toContain(m.title);
		}
	});
});
