import type { Locale } from '../contracts/locales.ts';
import type { NameIndex } from '../contracts/names.ts';
import { axesFor, keyOf, type OwnRecord, type RecordAxis, type RecordRef, type RecordType } from './model.ts';

/** A thing of the present game data. */
export type Thing = {
	ref: RecordRef;
	name: { text: string; language: Locale } | null;
	/** It has a name that is not for readers. It is here only to say that it is not gone: it is in no share and has no link. */
	withheld: boolean;
	categories: readonly number[];
	axes: readonly RecordAxis[];
};
export type Things = ReadonlyMap<string, Thing>;

export function thingsOf({ language, names, withheld, emotes }: NameIndex): Things {
	const unlockable = new Set(emotes);
	return new Map(
		(Object.keys(names) as RecordType[]).flatMap((type) => [
			...names[type].map(([id, categories, text, own]): [string, Thing] => {
				const ref: RecordRef = { type, id };
				const name = text === undefined ? null : { text, language: own ?? language };
				return [keyOf(ref), { ref, name, withheld: false, categories, axes: axesFor(type, type === 'item' && unlockable.has(id)) }];
			}),
			...withheld[type].map((id): [string, Thing] => {
				const ref: RecordRef = { type, id };
				return [keyOf(ref), { ref, name: null, withheld: true, categories: [], axes: axesFor(type, false) }];
			})
		])
	);
}

/** `none`: nothing is noted. That is no answer, so it is never counted or found as `no`. */
export type Answers = { yes: number; no: number; none: number };
/** Of these things, each counted once. */
export function answersOf(records: readonly OwnRecord[], axis: RecordAxis, things: readonly RecordRef[]): Answers {
	const known = new Map(records.map((r) => [keyOf(r), r]));
	const answers: Answers = { yes: 0, no: 0, none: 0 };
	for (const key of new Set(things.map(keyOf))) {
		const answer = known.get(key)?.[axis];
		answers[answer === undefined ? 'none' : answer ? 'yes' : 'no']++;
	}
	return answers;
}
/** In tenths of a percent, never more than it is: 100 % means all of them. null: there is nothing to have a share of. */
export const shareOf = ({ yes, no, none }: Answers): number | null => {
	const total = yes + no + none;
	return total === 0 ? null : Math.floor((yes * 1000) / total);
};

/** What a list of own records is limited to. `state`: a question with an answer, or things that are gone. */
export type Choice = {
	type: RecordType | null;
	category: number | null;
	state: { axis: RecordAxis; answer: keyof Answers } | 'gone' | null;
	favorite: boolean;
};
/** A thing that is not in the present data has no category. `things`: null if the names could not be loaded. */
export function chosenOf(records: readonly OwnRecord[], things: Things | null, { type, category, state, favorite }: Choice): OwnRecord[] {
	return records.filter((record) => {
		const thing = things?.get(keyOf(record));
		if (type !== null && record.type !== type) return false;
		if (favorite && !record.favorite) return false;
		if (category !== null && !thing?.categories.includes(category)) return false;
		if (state === null) return true;
		if (state === 'gone') return things !== null && !thing;
		const answer = record[state.axis];
		if (state.answer !== 'none') return answer === (state.answer === 'yes');
		// Only where the question makes sense.
		return answer === undefined && (thing?.axes ?? axesFor(record.type, false)).includes(state.axis);
	});
}
/** All things of the present data that have a question, as far as they are chosen. */
export const thingsWith = (things: Things, axis: RecordAxis, { type, category }: Pick<Choice, 'type' | 'category'>): RecordRef[] =>
	[...things.values()]
		.filter((t) => !t.withheld && t.axes.includes(axis) && (type === null || t.ref.type === type) && (category === null || t.categories.includes(category)))
		.map((t) => t.ref);

/** An answer to a question that the things of a list must have. */
export type Wish = { axis: RecordAxis; answer: keyof Answers };
/** Of these items those that have all of the answers, in their order. Nothing noted is an answer of its own and never `no`. */
export function fitting<T extends { id: string }>(records: readonly OwnRecord[], wishes: readonly Wish[], items: readonly T[]): T[] {
	const known = new Map(records.flatMap((r) => (r.type === 'item' ? [[r.id, r]] : [])));
	const answerOf = (id: string, axis: RecordAxis): keyof Answers => {
		const noted = known.get(id)?.[axis];
		return noted === undefined ? 'none' : noted ? 'yes' : 'no';
	};
	return items.filter(({ id }) => wishes.every(({ axis, answer }) => answerOf(id, axis) === answer));
}

/** Two lists that are never one: what the reader has said no to, and what nothing is noted about. */
export type Open = { no: RecordRef[]; none: RecordRef[] };
/** Of these things, each once and in their order. */
export function openOf(records: readonly OwnRecord[], axis: RecordAxis, things: readonly RecordRef[]): Open {
	const known = new Map(records.map((r) => [keyOf(r), r]));
	const unique = [...new Map(things.map((ref) => [keyOf(ref), ref])).values()];
	const answered = (answer: boolean | undefined) => unique.filter((ref) => known.get(keyOf(ref))?.[axis] === answer);
	return { no: answered(false), none: answered(undefined) };
}
