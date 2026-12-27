import type { AcquisitionMethod, LabelRef } from './contracts/web.ts';
import type { Word } from './hints.ts';
import type { Messages } from './messages.ts';
import type { PageContext } from './page-context.ts';

/** Tells one item of the search from another with the same name. `methods` null: it is no item. */
export const sameNameWords = (m: Messages, id: string, methods: AcquisitionMethod[] | null): string =>
	[m.search.sameName(id), ...(methods ? [`${m.search.method}: ${methods.map((k) => m.method[k]).join(m.search.between) || m.unknown}`] : [])].join(' ');

/** The categories of a result. Of those without a name only the number says anything, so they are one word at the end. */
export function categoryWords(page: Pick<PageContext, 'm' | 'labelOf'>, labels: LabelRef[]): ReturnType<PageContext['labelOf']>[] {
	const words = labels.map(page.labelOf);
	const nameless = words.filter((w) => 'nameless' in w && w.nameless).length;
	const ours: Word[] = nameless > 0 ? [{ text: page.m.search.namelessCategories(nameless), fallback: null, ours: true }] : [];
	return [...words.filter((w) => !('nameless' in w && w.nameless)), ...ours];
}
