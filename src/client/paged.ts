import type { RecordMessages } from '../lib/messages-records.ts';
import { find } from './page.ts';

/** Also a list of everything is only so long at once. */
const PER_PAGE = 50;

/** A list in pages, in the places of `RecordRows.svelte`. The rows of other pages are not even made. */
export function connectPaged<T>(root: HTMLElement, m: RecordMessages, count: (n: number) => string, row: (entry: T) => HTMLElement, drawn: (page: number) => void = () => {}) {
	const t = m.overview;
	const found = find(root, 'found');
	const before = find<HTMLButtonElement>(root, 'before');
	const next = find<HTMLButtonElement>(root, 'next');
	let list: readonly T[] = [];
	let page = 1;
	const draw = () => {
		const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
		page = Math.min(page, pages);
		find(root, 'rows').replaceChildren(...list.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(row));
		const number = pages > 1 ? t.page(page, pages) : '';
		const words = [count(list.length), ...(number ? [number] : [])].join(' – ');
		if (found.textContent !== words) found.textContent = words;
		find(root, 'pages').hidden = pages === 1;
		find(root, 'number').textContent = number;
		before.disabled = page === 1;
		next.disabled = page === pages;
		drawn(page);
	};
	const turn = (step: number) => {
		page += step;
		draw();
		found.focus();
	};
	before.addEventListener('click', () => turn(-1));
	next.addEventListener('click', () => turn(1));
	return {
		found,
		/** `anew`: another choice, so from the first page (or `at`). Otherwise the reader stays where they are. */
		show(entries: readonly T[], anew: boolean, at = 1) {
			list = entries;
			if (anew) page = at;
			draw();
		}
	};
}
