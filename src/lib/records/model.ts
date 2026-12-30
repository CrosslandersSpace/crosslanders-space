/*
 * What a reader notes about things of the game: only on the device of the reader, never on the server.
 * Nothing here knows a browser or a server.
 */

/** What can be noted, with the questions that make sense for it. The only place that says so, with `axesFor`. */
export const AXES_OF = {
	item: ['obtained', 'owned', 'unlocked'],
	recipe: ['learned']
} as const;
/** Nothing can be unlocked of an item that is no emote. An answer that was once given to such a question is still kept. */
export const axesFor = (type: keyof typeof AXES_OF, emote: boolean): RecordAxis[] =>
	[...AXES_OF[type]].filter((axis) => axis !== 'unlocked' || emote);
export type RecordType = keyof typeof AXES_OF;
export type RecordAxis = (typeof AXES_OF)[RecordType][number];
/** An ID alone says nothing: each type counts for itself. */
export type RecordRef = { type: RecordType; id: string };

/** The library of the game takes a fish, a flower or a mushroom once for each grade, and a lunker apart from them. */
export const GIVEN = ['given0', 'given1', 'given2', 'given3', 'given4', 'given5', 'givenLunker'] as const;
export type Given = (typeof GIVEN)[number];
/** Nothing noted is no answer: it is a missing field, and never `false`. */
export type Notes = Partial<Record<RecordAxis, boolean>> & {
	/** No question with two answers, so there is no `false`. */
	favorite?: true;
} & Partial<Record<Given, true>>;
export type OwnRecord = RecordRef &
	Notes & {
		/** When the reader last changed it. */
		changed: string;
	};
export const FIELDS = ['obtained', 'owned', 'learned', 'unlocked', 'favorite', ...GIVEN] as const satisfies readonly (keyof Notes)[];
export type Field = (typeof FIELDS)[number];
/** Those that have words of their own. What the library was given is said as a number. */
export const SAID = FIELDS.filter((f): f is Said => !(GIVEN as readonly Field[]).includes(f));
export type Said = Exclude<Field, Given>;
export const givenIn = (notes: Notes | undefined): number => GIVEN.filter((f) => notes?.[f]).length;
/** To these there is only yes. */
export const isOnlyYes = (field: Field): boolean => field === 'favorite' || (GIVEN as readonly Field[]).includes(field);

/** `undefined`: back to nothing noted. A field that is not named stays as it is. */
export type Change = { ref: RecordRef; set: { [F in Field]?: Notes[F] | undefined } };
/** One answer that a change has replaced. `undefined`: there was none, or there is none any more. */
export type Step = { ref: RecordRef; field: Field; from: boolean | undefined; to: boolean | undefined };

export const isRecordType = (type: unknown): type is RecordType => typeof type === 'string' && Object.hasOwn(AXES_OF, type);
export const keyOf = ({ type, id }: RecordRef) => `${type}:${id}`;
export const notesOf = (record: Notes | undefined): Notes =>
	Object.fromEntries(FIELDS.flatMap((f) => (record?.[f] === undefined ? [] : [[f, record[f]]])));
export const isEmpty = (record: Notes) => FIELDS.every((f) => record[f] === undefined);

/** null: nothing is noted any more. Returns the record itself if nothing changes, with its time. */
export function changed(before: OwnRecord | undefined, { ref, set }: Change, at: string): OwnRecord | null {
	const notes = notesOf({ ...notesOf(before), ...set } as Notes);
	if (isEmpty(notes)) return null;
	if (before && FIELDS.every((f) => before[f] === notes[f])) return before;
	return { type: ref.type, id: ref.id, ...notes, changed: at };
}

/** By type, then by number: the same records always make the same file. */
export const inOrder = <R extends RecordRef>(records: R[]): R[] =>
	[...records].sort((a, b) => (a.type === b.type ? Number(a.id) - Number(b.id) : a.type < b.type ? -1 : 1));
