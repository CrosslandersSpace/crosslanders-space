import type { BookCost, BookPrice, BookRow, Word } from '../lib/book/make.ts';
import type { BookWords } from '../lib/book/words.ts';
import { element } from './page.ts';
import { signOf } from './signs.ts';

/** What the page tells about prices and dyes. */
export type Priced = {
	w: BookWords;
	fill(words: string, values: Record<string, number>): string;
	rowOf(id: string): BookRow | undefined;
	costShown(cost: BookCost): HTMLElement;
	hasDye(dye: string): boolean;
	noteDye(dye: string): void;
	/** The name of a dye, as soon as it is known. */
	dyeName(dye: string): Word | undefined;
};
/** What is still missing of a board or an outfit, once as bought and once as made, and the dyes that it needs. */
export function missingShown(page: Priced, lacking: { id: string; times: number }[], dyes: string[], title = page.w.missing): HTMLDetailsElement | null {
	const { w, fill } = page;
	const wanted = lacking.map(({ id, times }) => ({ row: page.rowOf(id), times }));
	const dyeShown = (dye: string) => {
		const word = page.dyeName(dye);
		const one = element('button', { type: 'button', className: 'used', textContent: word?.[0] ?? '…', ...(word?.[1] && { lang: word[1] }) });
		one.setAttribute('aria-pressed', String(page.hasDye(dye)));
		one.addEventListener('click', () => page.noteDye(dye));
		return one;
	};
	if (wanted.length === 0 && dyes.length === 0) return null;
	const sum = (way: 'buy' | 'craft') => {
		const total = new Map<string, BookCost>();
		let n = 0;
		for (const { row, times } of wanted) {
			const price: BookPrice | undefined = row?.[way];
			if (!price) continue;
			n += times;
			for (const cost of price.costs) {
				const key = `${cost.id}${cost.any ? '*' : ''}`;
				total.set(key, { ...cost, amount: (total.get(key)?.amount ?? 0) + cost.amount * times });
			}
		}
		return n === 0 ? [] : [element('dt', { textContent: fill(way === 'buy' ? w.toBuy : w.toCraft, { n }) }), element('dd', {}, ...[...total.values()].map(page.costShown))];
	};
	const without = wanted.reduce((n, { row, times }) => (row?.buy || row?.craft ? n : n + times), 0);
	const summary = element('summary', { title }, signOf(wanted.length > 0 ? 'lacks' : 'dye'), element('span', { className: 'raw', textContent: title }));
	if (wanted.length > 0) summary.dataset.n = String(wanted.reduce((n, { times }) => n + times, 0));
	return element('details', { className: 'needs' }, summary, element('div', {}, element('dl', {}, ...sum('buy'), ...sum('craft'), ...(dyes.length > 0 ? [element('dt', { textContent: w.dyesUsed }), element('dd', {}, ...dyes.map(dyeShown))] : [])), ...(without > 0 ? [element('p', { textContent: fill(w.without, { n: without }) })] : [])));
}
