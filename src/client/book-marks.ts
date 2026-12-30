import { openRecords, type RecordStore } from '../lib/records/store.ts';
import { GIVEN, keyOf, type Given, type RecordAxis, type RecordRef } from '../lib/records/model.ts';
import type { BookRow, LibrarySlot } from '../lib/book/make.ts';
import type { BookKind } from '../lib/contracts/book.ts';

/* What the reader has of the book, in the same records as everywhere on the site. */
export type Mark = { ref: RecordRef; axis: RecordAxis | Given };
const mark = (type: RecordRef['type'], id: string, axis: Mark['axis']): Mark => ({ ref: { type, id }, axis });
/** The question that a kind asks: an emote is unlocked, a find was got once, and the rest one has. */
export const markOf = (row: Pick<BookRow, 'id' | 'kind' | 'emote'>): Mark => mark('item', row.id, row.kind === 'emotes' && row.emote ? 'unlocked' : row.kind === 'emotes' || row.kind === 'finds' ? 'obtained' : 'owned');
export const recipeMark = (recipe: string): Mark => mark('recipe', recipe, 'learned');
/** A place in the library: of what has grades each one counts for itself. */
export const slotMark = ([id, grade]: LibrarySlot, row: Parameters<typeof markOf>[0]): Mark => (grade === undefined ? markOf(row) : mark('item', id, GIVEN[grade]!));
/** From the short form in which the first page has them. */
export const markIn = (kind: BookKind, short: string): Mark => {
	const [id = '', grade] = short.split('.');
	if (grade !== undefined) return grade === 'g' ? markOf({ id, kind: 'gifts' }) : mark('item', id, GIVEN[Number(grade)]!);
	return kind === 'recipes' ? recipeMark(id) : id.endsWith('e') ? mark('item', id.slice(0, -1), 'unlocked') : markOf({ id, kind: kind as BookRow['kind'] });
};

export type Marks = { has(mark: Mark): boolean; set(marks: Mark[], yes: boolean): Promise<void>; onShow(tell: () => void): void };
export async function openMarks(): Promise<Marks> {
	const store: RecordStore = await openRecords(typeof indexedDB === 'undefined' ? undefined : indexedDB);
	let yes = new Set<string>();
	const tellers: (() => void)[] = [];
	const nameOf = ({ ref, axis }: Mark) => `${keyOf(ref)} ${axis}`;
	const take = (all: Awaited<ReturnType<RecordStore['all']>>) => {
		yes = new Set(all.flatMap((r) => (['obtained', 'owned', 'unlocked', 'learned', ...GIVEN] as const).flatMap((axis) => (r[axis] ? [nameOf({ ref: r, axis })] : []))));
		for (const tell of tellers) tell();
	};
	const again = () => void store.all().then(take, () => {});
	take(await store.all());
	store.watch(again);
	addEventListener('pageshow', (event) => event.persisted && again());
	return {
		has: (m) => yes.has(nameOf(m)),
		// Taken away it is nothing noted: the reader has not said no.
		set: async (marks, on) => take((await store.change(marks.map(({ ref, axis }) => ({ ref, set: { [axis]: on || undefined } })))).records),
		onShow: (tell) => void tellers.push(tell)
	};
}
/** For when the browser keeps nothing: everything is seen, and nothing noted. */
export const noMarks = (failed: () => void): Marks => ({ has: () => false, set: async () => failed(), onShow: () => {} });
