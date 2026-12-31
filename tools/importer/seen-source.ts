/** What was seen in the running game, as the export has it. PRIVATE like `source.ts`. */
import { DISCOVERED_BY, NO_NUMBER, SEEN_STATES, type SeenWhat } from '../../src/lib/contracts/seen.ts';
import { count, flag, id, key, list, nullable, oneOf, optional, type Decoded, type Decoder } from './decode.ts';
import { day, exactly } from './recorded-source.ts';

const shownNumber: Decoder<number | typeof NO_NUMBER> = (v, at, ctx) => (typeof v === 'number' ? count(v, at, ctx) : (oneOf([NO_NUMBER])(v, at, ctx) as typeof NO_NUMBER));

/**
 * The questions that can be answered. `attribute`: the code of the export. `answer`: what an answer is. `entry`: how many
 * numbers name the entry of a list. `of`, `level`, `text`: what else it says it is about.
 */
type Question = { attribute: string; /** The same question about the levels of a character, not of players. */ or?: string; answer: Decoder<unknown>; entry?: 1 | 2; of?: true; level?: true; text?: true };
export const QUESTIONS: Record<SeenWhat, Question> = {
	works_as_text_says: { attribute: 'I09.02', answer: flag, text: true },
	on_floor: { attribute: 'I21.04', answer: flag },
	on_wall: { attribute: 'I21.04', answer: flag },
	on_ceiling: { attribute: 'I21.04', answer: flag },
	on_table: { attribute: 'I21.04', answer: flag },
	at_waystation: { attribute: 'I21.04', answer: flag },
	footprint_width: { attribute: 'I21.05', answer: count, entry: 1 },
	footprint_depth: { attribute: 'I21.05', answer: count, entry: 1 },
	same_speed_as: { attribute: 'I22.04', answer: flag, of: true },
	stated_source: { attribute: 'I23.03', answer: key },
	one_player_can_harvest: { attribute: 'I24.03', answer: flag },
	more_with_two_players: { attribute: 'I24.03', answer: flag },
	can_be_gifted: { attribute: 'I24.04', answer: flag },
	can_be_sold: { attribute: 'I24.04', answer: flag },
	back_next_day: { attribute: 'I17.05', answer: flag },
	can_be_given: { attribute: 'I26.01', answer: flag, level: true },
	points_added: { attribute: 'I26.04', answer: count },
	target_number: { attribute: 'I02.04', answer: count, entry: 1 },
	shown_number: { attribute: 'I02.04', answer: shownNumber, entry: 1 },
	learned_recipe: { attribute: 'I03.03', answer: nullable(id), entry: 1 },
	offered_right_after: { attribute: 'I04.01', answer: flag, of: true },
	offered: { attribute: 'I04.02', answer: flag, of: true, level: true },
	shown_in_game: { attribute: 'I28.01', answer: flag },
	usable_as_member: { attribute: 'I28.01', answer: flag },
	shown_at_station: { attribute: 'I10.04', answer: flag, of: true },
	reward_quantity: { attribute: 'I11.03', answer: count, entry: 1 },
	discovered_by: { attribute: 'I20.03', answer: oneOf(DISCOVERED_BY) },
	is_there: { attribute: 'I20.04', answer: flag, of: true },
	sold_here: { attribute: 'I08.04', answer: flag, of: true },
	given: { attribute: 'I14.04', answer: flag, of: true, level: true },
	level_points: { attribute: 'I24.01', answer: count, level: true },
	between_players: { attribute: 'I24.01', answer: flag },
	unlocked: { attribute: 'I24.01', or: 'I14.05', answer: flag, of: true, level: true },
	awarded_quantity: { attribute: 'I25.04', answer: count, entry: 2 },
	other_song_counts: { attribute: 'I02.03', answer: flag },
	proposals_per_day: { attribute: 'I16.01', answer: count },
	stashes_per_day: { attribute: 'I16.01', answer: count },
	storage_deletes_per_day: { attribute: 'I16.01', answer: count }
};

const fields = <W extends SeenWhat>(questions: readonly W[]) =>
	exactly({
		attribute: oneOf(questions.flatMap((q) => [QUESTIONS[q].attribute, QUESTIONS[q].or ?? []].flat())),
		what: oneOf(questions),
		index: list(count),
		/** The key of the text that it is about. */
		text_key: nullable(key),
		of_id: nullable(id),
		of_state: nullable(oneOf(['resolved', 'unavailable'])),
		level: nullable(count),
		value: ((v) => v) as Decoder<unknown>,
		in_files: ((v) => v) as Decoder<unknown>,
		meaning: nullable(oneOf(['target_number'])),
		state: oneOf(SEEN_STATES),
		/** A role. Another one may have seen it in another way. It stays here. */
		by: oneOf(['Owner']),
		reported_on: day,
		/** Of how many settings of the record it was seen. */
		records: count
	});

/** `questions`: those of the dataset. Another one, or one under another attribute, could mean anything. */
export const seenInGame = <const W extends SeenWhat>(...questions: W[]) => {
	const inner = fields(questions);
	return optional(
		list((v, at, ctx): SeenSource => {
			const entry = inner(v, at, ctx);
			const question = questions.includes(entry.what as W) ? QUESTIONS[entry.what as W] : null;
			if (!question) return entry;
			if (question.attribute !== entry.attribute && question.or !== entry.attribute) ctx.problems.hold('unknown_value', `${at}.attribute`);
			question.answer(entry.value, `${at}.value`, ctx);
			nullable(question.answer)(entry.in_files, `${at}.in_files`, ctx);
			return entry;
		})
	);
};
/** What was seen of another record that works by the same mechanism. No export has had one so far. */
export const inferredFromGame = optional(
	list(
		exactly({
			attribute: key,
			what: key,
			value: ((v) => v) as Decoder<unknown>,
			meaning: nullable(key),
			seen_of_id: nullable(id),
			basis: oneOf(['same_mechanism']),
			state: oneOf(['inferred'])
		})
	)
);
export type InferredSource = NonNullable<Decoded<typeof inferredFromGame>>;
export type SeenSource = Decoded<ReturnType<typeof fields<SeenWhat>>>;
