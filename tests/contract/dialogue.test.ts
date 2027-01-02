/** The dialogue of a quest, from the export to what a page needs of it. */
import { describe, expect, it } from 'vitest';
import { chooseTexts, type DialogueLine, type WebDialogue } from '../../src/lib/contracts/dialogue.ts';
import { findTexts, layOut, linesOf, type Step } from '../../src/lib/dialogue.ts';
import { sampleDialogues } from '../../src/lib/server/read-model/sample-dialogues.ts';
import { dialogueText } from '../../tools/importer/dialogue.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { deltaOf, state, withPackages } from '../fixtures/delta.ts';
import { dialogueOf, withDialogues, wordsOf } from '../fixtures/dialogues.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

async function load(change: (f: Fixture) => void = () => {}) {
	const f = fixture();
	withDialogues(f);
	change(f);
	return withPackage(f, (root) => importPackage(root));
}
async function good(change?: (f: Fixture) => void) {
	const { report, projection } = await load(change);
	expect(report.issues.filter((i) => i.level !== 'warning')).toEqual([]);
	return { report, projection: projection!, dialogue: projection!.dialogues[0]!, texts: Object.fromEntries(projection!.dialogueTexts.map((t) => [t.locale, t.texts])) };
}
const lines = (d: WebDialogue, block = 0) => d.conversations[0]!.versions[0]!.blocks![block]!;

describe('the import of dialogues', () => {
	it('puts numbers in the place of the names of the export', async () => {
		const { dialogue, projection, report } = await good();
		expect(dialogue).toMatchObject({ quest: '31', texts: 6 });
		expect(dialogue.speakers).toEqual([
			{ player: true },
			{ state: 'resolved', ref: { type: 'character', id: '21' }, label: { state: 'resolved', label: expect.any(Number) } },
			{ state: 'unresolved', label: null }
		]);
		expect(dialogue.conversations.map((c) => [c.objective, c.stage, c.ordered, c.versions.length])).toEqual([[0, 0, true, 1], [1, null, false, 2]]);
		expect(lines(dialogue)).toEqual([
			{ text: 0, speaker: 1, after: 'next_line' },
			{ text: 1, speaker: 1, after: 'choice', options: [{ text: 2, speaker: 0, to: 1 }, { text: 3, speaker: 0, to: null }] },
			{ text: 4, speaker: 2, effect: true, after: 'end' }
		]);
		// A text that is said twice is one text.
		expect(lines(dialogue, 1)[1]).toEqual({ text: 0, speaker: null, after: 'end', notReached: true });
		expect(dialogue.conversations[1]!.versions).toEqual([{ start: null, blocks: [[{ text: null, speaker: null, after: 'not_confirmed' }]] }, { start: null, blocks: null }]);
		expect(JSON.stringify([projection.dialogues, projection.dialogueTexts])).not.toMatch(/int_|Int[A-Z]/);
		expect(report).toMatchObject({ projectedDialogues: 1, projectedDialogueTexts: 9 });
		expect(projection.labels.some((l) => l.text === 'Old voice')).toBe(true);
	});
	it('keeps what only the game fills in as a mark, and no unfinished text in any language', async () => {
		const { texts } = await good();
		expect(texts.en).toEqual([
			['Hello, ', { is: 'player_name' }],
			['Ask ', { is: 'player_forms', forms: ['him', 'her', 'them'] }],
			['Count ', { is: 'gap' }, ' pebbles'],
			['Look at ', { is: 'picture' }],
			null,
			'Only in one language.'
		]);
		expect(texts.ja![4]).toBeNull();
		expect(texts.ja![5]).toBeNull();
	});
	it.each(['unfinished', 'internal_text'])('leaves out in every language what the export marks as %s', async (display_state) => {
		const { texts } = await good((f) => (wordsOf(f, 'ja').text_states = { IntSay_1: { display_state } }));
		expect([texts.en![0], texts.ja![0]]).toEqual([null, null]);
	});
	it('has no page for a dialogue of which no text can be shown', async () => {
		const { projection, report } = await good((f) => {
			for (const locale of ['en', 'ja']) for (const key of Object.keys(wordsOf(f, locale).texts)) wordsOf(f, locale).texts[key] = 'TEMP';
		});
		expect([projection.dialogues, projection.dialogueTexts, report.withheldRecords.dialogues_without_a_text]).toEqual([[], [], 1]);
	});
	it('takes an export without any', async () => {
		const { projection } = await good((f) => {
			for (const dataset of ['dialogues', 'dialogue_texts/en', 'dialogue_texts/ja']) delete f.datasets[dataset];
		});
		expect([projection.dialogues, projection.dialogueTexts]).toEqual([[], []]);
	});
	it.each<[string, (f: Fixture) => void, string]>([
		['a quest that is not there', (f) => (dialogueOf(f).id = 999), 'reference_to_unknown_record'],
		['an objective that the quest does not have', (f) => (dialogueOf(f).conversations[0].objective = 'int_other'), 'reference_to_unknown_record'],
		['a speaker that is not there', (f) => (dialogueOf(f).conversations[0].versions[0].blocks[0].lines[0].speaker = 9), 'reference_to_unknown_record'],
		['a way to a block that is not there', (f) => (dialogueOf(f).conversations[0].versions[0].blocks[1].lines[0].to = 9), 'value_contradicts_its_state'],
		['a choice without answers', (f) => (dialogueOf(f).conversations[0].versions[0].blocks[0].lines[1].options = []), 'value_contradicts_its_state'],
		['a beginning that is not there', (f) => (dialogueOf(f).conversations[0].versions[0].start = 5), 'value_contradicts_its_state'],
		['a line that goes on behind the last one', (f) => (dialogueOf(f).conversations[0].versions[0].blocks[0].lines[2].after = 'next_line'), 'value_contradicts_its_state'],
		['variants without a condition', (f) => (dialogueOf(f).conversations[1].versions[0].condition = 'none'), 'value_contradicts_its_state'],
		['a text that no line has', (f) => (wordsOf(f, 'ja').texts.IntSay_9 = 'x'), 'reference_to_unknown_record'],
		['a state of a text that is not there', (f) => (wordsOf(f, 'ja').text_states = { IntSay_9: { display_state: 'unfinished' } }), 'value_contradicts_its_state'],
		['texts without a dialogue', (f) => delete f.datasets.dialogues, 'missing_dataset'],
		['a dialogue without texts', (f) => ['en', 'ja'].forEach((l) => delete f.datasets[`dialogue_texts/${l}`]), 'missing_dataset']
	])('refuses %s', async (_name, change, code) => {
		const { report, projection } = await load(change);
		expect(report.issues.filter((i) => i.level === 'rejected').map((i) => i.code)).toEqual([code]);
		expect(projection).toBeNull();
	});
	it('reads a list of changes like the full package', async () => {
		const start = state(1, 'a', withDialogues);
		const end = state(2, 'b', (f) => {
			withDialogues(f);
			wordsOf(f, 'ja').texts.IntSay_1 = '架空の別の行';
			dialogueOf(f).conversations.pop();
		});
		await withPackages([start, deltaOf(start, end), end], async (from, root, full) => {
			const { report, projection } = await importPackage(root, { onto: [from!], control: full! });
			expect(report.issues.filter((i) => i.level === 'rejected')).toEqual([]);
			expect(report.delta!.control).toMatchObject({ equal: true });
			expect(projection!.dialogueTexts.find((t) => t.locale === 'ja')!.texts[0]).toBe('架空の別の行');
			expect(projection!.dialogues[0]!.conversations).toHaveLength(1);
		});
	});
});

describe('a text of a dialogue', () => {
	it.each([
		['Plain words', 'Plain words'],
		['  <Q>Quiet</> words ', 'Quiet words'],
		['{playerName}', [{ is: 'player_name' }]],
		['One\n{other_thing}', ['One\n', { is: 'gap' }]],
		['', '']
	])('%j is read', (from, to) => expect(dialogueText(from)).toEqual(to));

	it('is that of the first language that has it, each for itself', () => {
		const rows = [{ quest: '1', locale: 'en' as const, texts: ['a', 'b', null, null] }, { quest: '1', locale: 'ja' as const, texts: ['あ', null, null, null] }, { quest: '1', locale: 'fr' as const, texts: [null, null, 'c', null] }];
		expect(chooseTexts(rows, 4, 'ja')).toEqual([{ text: 'あ', fallback: null }, { text: 'b', fallback: 'en' }, { text: 'c', fallback: 'fr' }, null]);
	});
	it('is found by its words, also behind a mark, and not by nothing', () => {
		const texts = [{ text: 'Invented Words', fallback: null }, { text: ['Ask ', { is: 'player_forms' as const, forms: ['him', 'her'] }], fallback: null }, null];
		expect([...findTexts(texts, 'words')]).toEqual([0]);
		expect([...findTexts(texts, 'HER')]).toEqual([1]);
		expect([...findTexts(texts, ' ')]).toEqual([]);
	});
});

describe('the layout of a dialogue', () => {
	const line = (text: number, more: Partial<DialogueLine> = {}) => ({ text, speaker: 0, after: 'end', ...more }) as DialogueLine;
	const to = (block: number) => ({ after: 'block', to: block }) as Partial<DialogueLine>;
	const kinds = (steps: Step[]) => steps.map((s) => (s.kind === 'go' ? `go ${s.part}` : s.kind));
	const count = (start: number | null, blocks: DialogueLine[][]) => {
		const { parts, loose } = layOut({ start, blocks });
		return [...parts.flatMap((p) => [...linesOf(p.steps)]), ...loose.flatMap((s) => [...linesOf(s)])].map((l) => l.said.text);
	};
	it('puts what only one line leads to behind it, and the common end in a part of its own', () => {
		const { start, blocks } = sampleDialogues[0]!.conversations[0]!.versions[0]!;
		const { parts, loose } = layOut({ start, blocks: blocks! });
		expect(parts.map((p) => [p.number, p.reached, kinds(p.steps)])).toEqual([[1, true, ['line', 'line', 'choice']], [2, true, ['line', 'end']]]);
		const choice = parts[0]!.steps[2] as Extract<Step, { kind: 'choice' }>;
		expect(choice.options.map((o) => kinds(o.next))).toEqual([['line', 'go 2'], ['line', 'line', 'go 2'], ['open']]);
		expect(loose.map(kinds)).toEqual([['line', 'end']]);
	});
	it('goes on behind a choice with what all of its answers lead to, unless something else leads there too', () => {
		const choice = (...ways: (number | null)[]) => ({ after: 'choice', options: ways.map((way, n) => ({ text: 10 + n, speaker: 0, to: way })) }) as Partial<DialogueLine>;
		const all = layOut({ start: 0, blocks: [[line(0, choice(1, 2))], [line(1, to(2))], [line(2)]] });
		expect(all.parts.map((p) => kinds(p.steps))).toEqual([['line', 'choice', 'joined', 'line', 'end']]);
		const other = layOut({ start: 0, blocks: [[line(0, choice(1, 2))], [line(1, to(2))], [line(2, to(2))]] });
		expect(other.parts.map((p) => kinds(p.steps))).toEqual([['line', 'choice'], ['line', 'go 2']]);
		// An answer of which nobody knows where it leads.
		expect(layOut({ start: 0, blocks: [[line(0, choice(null, 1)), line(3)], [line(1)]] }).parts.map((p) => kinds(p.steps))).toEqual([['line', 'choice', 'after_open', 'line', 'end']]);
	});
	it('says of no part that it is reached if the beginning is not known', () => {
		expect(layOut({ start: null, blocks: [[line(0, to(1))], [line(1)]] }).parts.map((p) => p.reached)).toEqual([false]);
	});
	it('ends with circles, and shows every line once', () => {
		expect(count(0, [[line(0, to(1))], [line(1, to(0))]])).toEqual([0, 1]);
		expect(count(null, [[line(0, to(1))], [line(1, to(0))]]).toSorted()).toEqual([0, 1]);
		expect(count(0, [[line(0, to(0))], [line(1, to(2))], [line(2, to(2))]]).toSorted()).toEqual([0, 1, 2]);
	});
	it('shows every line once, whatever leads where', () => {
		let seed = 7;
		const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
		for (let round = 0; round < 300; round++) {
			const size = 1 + random(9);
			let text = 0;
			const blocks = Array.from({ length: size }, () =>
				Array.from({ length: 1 + random(3) }, (_, n, last = random(4)) =>
					line(text++, last === 0 ? to(random(size)) : last === 1 ? ({ after: 'choice', options: [0, 1].map(() => ({ text: text++, speaker: 0, to: random(size) })) } as Partial<DialogueLine>) : last === 2 && n > 0 ? { notReached: true } : {})
				)
			);
			const seen = count(random(2) ? 0 : null, blocks);
			expect(seen.toSorted((a, b) => a! - b!)).toEqual(Array.from({ length: text }, (_, n) => n));
		}
	});
});
