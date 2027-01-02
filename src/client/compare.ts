import { COMPARE, comparedQuery, MOST_COMPARED, readCompared } from '../lib/compare-address.ts';

/**
 * Lays two or three things of the list aside, to see them beside each other. What is laid aside is kept for this tab. Once they stand
 * beside each other the address has them, and wins over what was kept.
 */
const KEPT = 'laid-aside';
const BAR = '[data-compare-bar]';
const isId = (id: unknown): id is string => typeof id === 'string' && /^[1-9]\d{0,17}$/.test(id);
function kept(): string[] {
	try {
		const all: unknown = JSON.parse(sessionStorage.getItem(KEPT) ?? '[]');
		return Array.isArray(all) ? all.filter(isId).slice(0, MOST_COMPARED) : [];
	} catch {
		return [];
	}
}
/** Those that stand beside each other now. */
const open = () => readCompared(new URLSearchParams(location.search));
let aside = kept();
/** What the last press asked for, until it is there. */
let asked: string | null = null;

function keep(ids: string[]): void {
	aside = ids;
	try {
		if (ids.length > 0) sessionStorage.setItem(KEPT, JSON.stringify(ids));
		else sessionStorage.removeItem(KEPT);
	} catch {
		// Then it is kept for as long as the page is open.
	}
}
const barNow = () => document.querySelector<HTMLElement>(BAR);
function show(words = ''): void {
	for (const mark of document.querySelectorAll<HTMLButtonElement>('[data-compare]')) {
		mark.hidden = false;
		mark.setAttribute('aria-pressed', String(aside.includes(mark.dataset['compare']!)));
	}
	const bar = barNow();
	if (!bar) return;
	// Beside each other already: there is nothing more to open, and the card itself has the way out.
	const isOpen = aside.length > 1 && open().join() === aside.join();
	bar.hidden = aside.length === 0 || (isOpen && words === '');
	const go = bar.querySelector<HTMLAnchorElement>('[data-compare-go]')!;
	const [path, query = ''] = bar.dataset['list']!.split('?');
	go.href = path + comparedQuery(query, aside);
	go.textContent = go.dataset['words']!.replace('{n}', String(aside.length));
	go.hidden = aside.length < 2 || isOpen;
	bar.querySelector<HTMLElement>('[role=status]')!.textContent = words || (aside.length === 1 ? bar.dataset['one']! : '');
}
/** While they stand beside each other the card follows each press. */
function follow(): void {
	if (open().length === 0) return;
	const go = barNow()?.querySelector<HTMLAnchorElement>('[data-compare-go]');
	if (!go || (asked ?? open().join()) === aside.join()) return;
	asked = aside.join();
	// The link of the list itself, if there are fewer than two.
	go.click();
}
function settle(): void {
	const now = open();
	asked = null;
	if (now.length > 0) keep(now);
	show();
}

document.addEventListener('click', (event) => {
	const target = event.target as Element;
	const out = target.closest<HTMLElement>('[data-compare-out]');
	// The link itself leads on, to a new page if the reader wants one. Then all stays here.
	if (out && !event.ctrlKey && !event.metaKey && !event.shiftKey) keep(aside.filter((id) => id !== out.dataset['compareOut']));
	const mark = target.closest<HTMLElement>('[data-compare]');
	if (mark) {
		const id = mark.dataset['compare']!;
		if (aside.includes(id)) keep(aside.filter((a) => a !== id));
		else if (aside.length < MOST_COMPARED) keep([...aside, id]);
		else return show(barNow()?.dataset['full']);
		show();
		follow();
	} else if (target.closest('[data-compare-clear]')) {
		if (target.closest('a')) {
			if (!event.ctrlKey && !event.metaKey && !event.shiftKey) keep([]);
			return;
		}
		keep([]);
		// The button is gone with what it was for.
		document.querySelector<HTMLElement>('[data-pane=list] input[type=search]')?.focus({ preventScroll: true });
		show();
		follow();
	}
});
/** The links and the form of the list lead on with the things beside it. Their own addresses stay those of the list alone. */
document.addEventListener(
	'click',
	(event) => {
		const link = (event.target as Element).closest<HTMLAnchorElement>('[data-pane=list] a[href]');
		const path = barNow()?.dataset['list']!.split('?')[0];
		if (!link || !path || link.closest(BAR) || link.pathname !== path || open().length === 0) return;
		const own = link.getAttribute('href')!;
		link.search = comparedQuery(link.search, open());
		// After the step has read it.
		setTimeout(() => link.setAttribute('href', own));
	},
	{ capture: true }
);
document.addEventListener('formdata', (event) => {
	if ((event.target as Element).id === 'item-search' && open().length > 0) event.formData.set(COMPARE, open().join(','));
});
document.addEventListener('screen-in', settle);
document.addEventListener('rows-in', () => show());
settle();
