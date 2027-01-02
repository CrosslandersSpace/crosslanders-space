import type { BookKind } from '../lib/contracts/book.ts';
import { markIn, openMarks, type Marks } from './book-marks.ts';

/** The first page of the book: how much of each kind the reader has. */
const root = document.querySelector<HTMLElement>('[data-book-first]')!;
const counted = JSON.parse(root.querySelector('[data-part="counted"]')!.textContent!) as Partial<Record<BookKind, string[]>>;
const number = new Intl.NumberFormat(document.documentElement.lang);
const show = (marks: Marks | null) => {
	for (const [kind, ids] of Object.entries(counted) as [BookKind, string[]][]) {
		const have = marks ? ids.filter((id) => marks.has(markIn(kind, id))).length : 0;
		root.querySelector(`[data-count="${kind}"]`)!.textContent = `${number.format(have)} / ${number.format(ids.length)}`;
	}
};
show(null);
openMarks().then((marks) => {
	marks.onShow(() => show(marks));
	show(marks);
}, () => {});
