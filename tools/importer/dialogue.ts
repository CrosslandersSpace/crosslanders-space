/** Conversations of quests: scripts with numbers in the place of internal keys and names, and their texts by language. */
import type { Conversation, DialogueLine, DialogueOption, DialoguePiece, DialogueSpeaker, DialogueText, DialogueTextRow, WebDialogue } from '../../src/lib/contracts/dialogue.ts';
import { LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import type { LabelRef, Target } from '../../src/lib/contracts/web.ts';
import type { DialogueSource, DialogueTextSource } from './dialogue-source.ts';
import { markupPieces } from './markup.ts';
import type { NamedRef } from './named-refs.ts';
import { Rejected, type Problems } from './problems.ts';
import { textProblem } from './project.ts';
import type { Source } from './source.ts';

type LineSource = NonNullable<DialogueSource['conversations'][number]['versions'][number]['blocks']>[number]['lines'][number];

/** `{name}|gender(a,b,c)`, and any other gap. */
const FILLED = /\{([^{}]*)\}(?:\|gender\(([^()]*)\))?/g;
const PLAYER_NAME = 'playerName';

/** The words, with a mark for everything that only the game can show. Styles are left out: how they look is not known. */
export function dialogueText(text: string): DialogueText {
	const pieces = markupPieces(text).flatMap((piece): DialoguePiece[] => {
		if (typeof piece !== 'string') return [piece];
		const found: DialoguePiece[] = [];
		let end = 0;
		for (const gap of piece.matchAll(FILLED)) {
			found.push(piece.slice(end, gap.index));
			if (gap[2] !== undefined) found.push({ is: 'player_forms', forms: gap[2].split(',').map((form) => form.trim()) });
			else found.push({ is: gap[1] === PLAYER_NAME ? 'player_name' : 'gap' });
			end = gap.index + gap[0].length;
		}
		return [...found, piece.slice(end)];
	});
	const joined: DialoguePiece[] = [];
	for (const piece of pieces) {
		const last = joined.at(-1);
		if (typeof piece === 'string' && typeof last === 'string') joined[joined.length - 1] = last + piece;
		else if (piece !== '') joined.push(piece);
	}
	if (typeof joined[0] === 'string') joined[0] = joined[0].trimStart();
	const last = joined.length - 1;
	if (typeof joined[last] === 'string') joined[last] = joined[last].trimEnd();
	const left = joined.filter((piece) => piece !== '');
	if (left.length === 0) return '';
	return left.length === 1 && typeof left[0] === 'string' ? left[0] : left;
}

/** Why it is not shown. Every word of it is looked at like any other text of the game. */
const problemOf = (text: DialogueText): string | null => {
	if (typeof text === 'string') return textProblem(text);
	return textProblem(text.map((p) => (typeof p === 'string' ? p : p.is === 'player_forms' ? ` ${p.forms.join(' ')} ` : ' ')).join('').trim() || '-');
};

/** `speaker` and `word` are those of `project.ts`. */
export function projectDialogues(quests: Source['quests'], speaker: (ref: NamedRef) => Target, word: (speaker: string) => LabelRef) {
	const objectives = new Map(quests.map((q) => [q.id, new Map(q.objectives.map((o, position) => [o.name, position]))]));
	/** By quest: the keys in the order of their numbers. */
	const keys = new Map<number, string[]>();

	const of = (source: DialogueSource): Omit<WebDialogue, 'speakers'> => {
		const own = objectives.get(source.id);
		if (!own) throw new Rejected('reference_to_unknown_record', 'dialogues[].id', String(source.id));
		const numbers = new Map<string, number>();
		const said = (line: Pick<LineSource, 'key' | 'speaker' | 'effect'>) => {
			if (line.speaker !== null && line.speaker >= source.speakers.length) throw new Rejected('reference_to_unknown_record', 'dialogues[].speakers[]');
			if (line.key !== null && !numbers.has(line.key)) numbers.set(line.key, numbers.size);
			return { text: line.key === null ? null : numbers.get(line.key)!, speaker: line.speaker, ...(line.effect && { effect: true as const }) };
		};
		const lineOf = (line: LineSource, blocks: number, last: boolean): DialogueLine => {
			const wrong = (): never => {
				throw new Rejected('value_contradicts_its_state', 'dialogues[].conversations[].versions[].blocks[].lines[]');
			};
			const goesTo = ({ after, to }: { after: string; to?: number | undefined }): number | null => {
				if ((after === 'block') !== (to !== undefined) || (to !== undefined && to >= blocks)) wrong();
				return to ?? null;
			};
			const to = goesTo(line);
			if ((line.after === 'choice') !== (line.options !== undefined && line.options.length > 0) || (line.after === 'next_line' && last)) wrong();
			const all = { ...said(line), ...(line.not_reached && { notReached: true as const }) };
			if (line.after === 'choice') return { ...all, after: line.after, options: line.options!.map((o): DialogueOption => ({ ...said(o), to: goesTo(o) })) };
			return line.after === 'block' ? { ...all, after: line.after, to: to! } : { ...all, after: line.after };
		};
		const conversations = source.conversations.map((c): Conversation => {
			const where = 'dialogues[].conversations[]';
			const objective = own.get(c.objective);
			if (objective === undefined) throw new Rejected('reference_to_unknown_record', `${where}.objective`);
			if (c.versions.length === 0 || c.versions.some((v) => (v.condition === 'none') !== (c.versions.length === 1))) throw new Rejected('value_contradicts_its_state', `${where}.versions[]`);
			const versions = c.versions.map(({ start, blocks }) => {
				if (start !== null && start >= (blocks?.length ?? 0)) throw new Rejected('value_contradicts_its_state', `${where}.versions[].start`);
				return { start, blocks: blocks && blocks.map(({ lines }) => lines.map((line, n) => lineOf(line, blocks.length, n === lines.length - 1))) };
			});
			return { objective, stage: c.stage, ordered: c.order_state === 'confirmed', versions };
		});
		keys.set(source.id, [...numbers.keys()]);
		return {
			quest: String(source.id),
			texts: numbers.size,
			conversations
		};
	};

	const texts = (
		source: Map<Locale, DialogueTextSource[]>,
		hidden: { internalKeys: Set<string>; unfinishedKeys: Set<string> },
		withhold: (reason: string) => void,
		problems: Problems
	): DialogueTextRow[] => {
		// Of these texts too, a mark on the English one or a word of the export holds for all languages.
		const marked = new Map<string, string>();
		const mark = (key: string, reason: string) => void (marked.has(key) || marked.set(key, reason));
		for (const [locale, records] of source)
			for (const { texts, text_states: states } of records) {
				for (const key of states.keys()) if (!texts.has(key)) throw new Rejected('value_contradicts_its_state', 'dialogue_texts[].text_states');
				for (const [key, text] of texts) {
					const state = states.get(key);
					if (hidden.internalKeys.has(key) || state?.display_state === 'internal_text') mark(key, 'key_internal_in_english');
					else if (hidden.unfinishedKeys.has(key) || state?.display_state === 'unfinished') mark(key, 'key_unfinished_in_english');
					else if (locale === 'en' && (state?.text_state === 'unfinished' || textProblem(text) === 'marked_unfinished')) mark(key, 'key_unfinished_in_english');
				}
			}
		return LOCALES.flatMap((locale) =>
			(source.get(locale) ?? []).map(({ id, texts, text_states: states }): DialogueTextRow => {
				const own = keys.get(id);
				if (!own) throw new Rejected('reference_to_unknown_record', `dialogue_texts/${locale}: id`, String(id));
				const known = new Set(own);
				if ([...texts.keys()].some((key) => !known.has(key))) throw new Rejected('reference_to_unknown_record', `dialogue_texts/${locale}: texts`);
				return {
					quest: String(id),
					locale,
					texts: own.map((key) => {
						const original = texts.get(key);
						if (original === undefined) return null;
						const text = dialogueText(original);
						const problem = states.get(key)?.text_state ?? marked.get(key) ?? problemOf(text);
						if (problem === null) return text;
						withhold(problem);
						// Not left out by a rule but because it cannot be read: somebody should look at it.
						if (problem === 'damaged_markup' || problem === 'unfilled_placeholder') problems.warn('dialogue_text_not_readable', `dialogue_texts/${locale}`);
						return null;
					})
				};
			})
		);
	};
	/** A dialogue without a text that can be shown in any language is none for readers; its speakers would only tell that there is one. */
	return (dialogues: DialogueSource[], ...rest: Parameters<typeof texts>): { dialogues: WebDialogue[]; texts: DialogueTextRow[]; withoutText: number } => {
		const made = dialogues.map((own) => ({ own, dialogue: of(own) }));
		const rows = texts(...rest);
		const readable = new Set(rows.filter((r) => r.texts.some((t) => t !== null)).map((r) => r.quest));
		const shown = made.filter(({ dialogue }) => readable.has(dialogue.quest));
		return {
			dialogues: shown.map(({ own, dialogue: { quest, ...course } }) => ({
				quest,
				speakers: own.speakers.map((s): DialogueSpeaker => ('player' in s ? s : { ...speaker(s), label: s.label && word(s.label.id) })),
				...course
			})),
			texts: rows.filter((r) => readable.has(r.quest)),
			withoutText: made.length - shown.length
		};
	};
}
