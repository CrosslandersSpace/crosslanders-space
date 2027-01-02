/** The conversations of quests as a product export has them, and their texts by language. PRIVATE like `source.ts`. */
import { LINE_ENDS } from '../../src/lib/contracts/dialogue.ts';
import { DISPLAY_STATES, TEXT_STATES } from '../../src/lib/contracts/web.ts';
import { claimed } from './claim-source.ts';
import { count, flag, id, ignored, int, key, list, nullable, object, oneOf, text, type Context, type Decoded, type Decoder } from './decode.ts';
import { namedRefFields } from './named-refs.ts';
import { Rejected } from './problems.ts';

/** Absent wherever it does not apply, so that it is missing is no gap of the export. */
const rare =
	<T>(inner: Decoder<T>): Decoder<T | undefined> =>
	(v, at, ctx) =>
		v === undefined ? undefined : inner(v, at, ctx);
const said = {
	key: nullable(key),
	/** Place in `speakers`. */
	speaker: nullable(count),
	effect: rare(oneOf(['not_defined'])),
	/** Place in `blocks`. */
	to: rare(count)
};
const option = object({ ...said, condition: oneOf(['player_choice']), after: oneOf(['block', 'not_confirmed']) });
const line = object({ ...said, after: oneOf(LINE_ENDS), options: rare(list(option)), not_reached: rare(flag) });
/** `label`: what the dialogue writes for the speaker. */
const other = object({ ...namedRefFields, label: nullable(object({ dataset: oneOf(['speakers']), id: key, field: oneOf(['text']) })) });
/** Of the player there is nothing but the type. */
const speaker = (v: unknown, at: string, ctx: Context): { player: true } | ReturnType<typeof other> =>
	typeof v === 'object' && v !== null && 'type' in v && v.type === 'player' ? { player: true } : other(v, at, ctx);

export const dialogues = claimed({
	id,
	order_in_stage: oneOf(['not_given']),
	speakers: list(speaker),
	/** What fills the gaps of the texts, by its internal name. Where they are is in the texts themselves. */
	text_args: ignored,
	conversations: list(
		object({
			/** Name of the objective of the quest. */
			objective: key,
			stage: nullable(int),
			order: nullable(int),
			order_state: oneOf(['confirmed', 'not_confirmed']),
			versions: list(object({ condition: oneOf(['none', 'unknown']), start: nullable(count), blocks: nullable(list(object({ lines: list(line) }))) }))
		})
	)
});
export type DialogueSource = Decoded<typeof dialogues>;

/** By the key of the text, which is private. */
const byKey =
	<T>(inner: Decoder<T>): Decoder<Map<string, T>> =>
	(v, at, ctx) => {
		if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Rejected('invalid_field', `${at} (line ${ctx.line})`);
		return new Map(Object.entries(v).map(([k, one]) => [k, inner(one, `${at}[]`, ctx)]));
	};
/** `text_states`: only of the texts that are marked. */
export const dialogueTexts = object({
	id,
	texts: byKey(text),
	text_states: byKey(
		object({
			text_state: rare(oneOf(TEXT_STATES)),
			text_state_reason: ignored,
			text_state_evidence: ignored,
			display_state: rare(oneOf(DISPLAY_STATES)),
			display_state_reason: ignored,
			display_state_evidence: ignored,
			display_state_locale: ignored
		})
	)
});
export type DialogueTextSource = Decoded<typeof dialogueTexts>;

/** Every language is a dataset of its own whose name begins so. */
export const DIALOGUE_TEXTS = 'dialogue_texts/';
