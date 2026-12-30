import type { AcquisitionMethod, LabelRef } from './contracts/web.ts';
import type { Word } from './hints.ts';
import type { Messages } from './messages.ts';
import type { PageContext } from './page-context.ts';

/** Tells one item of the search from another with the same name. `methods` null: it is no item. */
export const sameNameWords = (m: Messages, methods: AcquisitionMethod[] | null): string => (methods ?? []).map((k) => m.method[k]).join(m.search.between);

/** The categories of a result. Of those without a name only the number says anything, so they are one word at the end. */
export function categoryWords(page: Pick<PageContext, 'm' | 'labelOf'>, labels: LabelRef[]): ReturnType<PageContext['labelOf']>[] {
	const words = labels.map(page.labelOf);
	const nameless = words.filter((w) => 'nameless' in w && w.nameless).length;
	const ours: Word[] = nameless > 0 ? [{ text: page.m.search.namelessCategories(nameless), fallback: null, ours: true }] : [];
	return [...words.filter((w) => !('nameless' in w && w.nameless)), ...ours];
}

/** For one short line: the set first, because it is what things of one name differ in most, and the end of the line is not seen. */
export const setFirst = (labels: LabelRef[], sets: LabelRef[] = []): LabelRef[] => {
	const isSet = (l: LabelRef) => sets.some((s) => JSON.stringify(s) === JSON.stringify(l));
	return [...labels.filter(isSet), ...labels.filter((l) => !isSet(l))];
};
