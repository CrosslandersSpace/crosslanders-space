import { bringStyles, pageFrom, TOO_LONG } from './bring.ts';

/**
 * The small card of a thing that is mentioned beside another one. It opens over the same screen, so what is chosen there stays.
 * There is only one: a thing in it changes what it shows, with a way back.
 */
const GAP = 8;
const cards = new Map<string, Promise<HTMLElement>>();
let box: HTMLElement | null = null;
/** What the card has shown, the last one now. */
let steps: string[] = [];
let from: HTMLElement | null = null;
let turn = 0;

function read(address: string): Promise<HTMLElement> {
	const known = cards.get(address);
	if (known) return known;
	const asked = (async () => {
		const answer = await fetch(address, { signal: AbortSignal.timeout(TOO_LONG), headers: { accept: 'text/html' } });
		if (!answer.ok) throw new Error(String(answer.status));
		const page = pageFrom(await answer.text(), address);
		const card = page.querySelector<HTMLElement>('[data-card]');
		if (!card) throw new Error('no card');
		await bringStyles(page);
		return card;
	})();
	cards.set(address, asked);
	asked.catch(() => cards.delete(address));
	return asked;
}

const isWide = () => matchMedia('(min-width: 52.01rem)').matches;
/** Beside what was pressed, and all of it in the window. On a narrow window the style puts it at the lower edge. */
function place(card: HTMLElement, at: HTMLElement): void {
	card.style.inset = '';
	if (!isWide()) return;
	const [own, mark] = [card.getBoundingClientRect(), at.getBoundingClientRect()];
	const below = mark.bottom + GAP + own.height <= innerHeight;
	const top = below ? mark.bottom + GAP : Math.max(GAP, mark.top - GAP - own.height);
	const left = Math.min(Math.max(GAP, mark.left), innerWidth - own.width - GAP);
	card.style.inset = `${top}px auto auto ${left}px`;
}

function open(at: HTMLElement): HTMLElement {
	// In a list that lies open over the screen, which else would close.
	const home = at.closest('[popover]') ?? at.closest('[data-screen]') ?? document.body;
	const made = document.createElement('div');
	made.popover = 'auto';
	made.dataset.smallCard = '';
	made.role = 'dialog';
	made.addEventListener('toggle', (event) => {
		if (event.newState !== 'closed') return;
		made.remove();
		if (box !== made) return;
		box = null;
		steps = [];
		turn++;
		// Closed by its cross or by Escape: back to where the reader was. A press elsewhere has its own aim.
		if (document.activeElement === document.body) from?.focus({ preventScroll: true });
	});
	home.append(made);
	return made;
}

const groups = new WeakMap<Element, string>();
let count = 0;
/** The things of a group stand in the page already. */
function groupAt(mark: HTMLElement): string {
	const known = groups.get(mark);
	if (known) return known;
	const name = `group ${++count}`;
	groups.set(mark, name);
	// The same group further down leads to the first one.
	const home = mark instanceof HTMLAnchorElement ? document.getElementById(mark.hash.slice(1))! : mark.parentElement!;
	cards.set(name, Promise.resolve(home.querySelector<HTMLElement>('[data-card]')!));
	return name;
}

async function show(address: string, at: HTMLElement | null, whole: string): Promise<void> {
	const own = ++turn;
	try {
		const card = document.importNode(await read(address), true);
		if (own !== turn) return;
		if (at) {
			box?.hidePopover();
			turn = own;
			from = at;
			box = open(at);
			steps = [];
		}
		if (!box) return;
		if (steps.at(-1) !== address) steps.push(address);
		card.querySelector<HTMLElement>('[data-card-close]')!.hidden = false;
		card.querySelector<HTMLElement>('[data-card-back]')!.hidden = steps.length < 2;
		box.replaceChildren(card);
		if (at) box.showPopover();
		if (from) place(box, from);
		const name = card.querySelector<HTMLElement>('[data-card-name]')!;
		box.setAttribute('aria-label', name.textContent.trim());
		name.focus({ preventScroll: true });
	} catch {
		if (own === turn) location.assign(whole);
	}
}

/** The name over a picture stays in the part that it is in: moved from the edge, and below the picture where there is no room above. */
function keepInside(event: Event): void {
	const mark = (event.target as Element).closest('a[data-mention], [data-group]');
	const name = mark?.querySelector<HTMLElement>('[data-bubble]');
	if (!mark || !name) return;
	name.style.margin = '';
	let part = mark.parentElement;
	while (part && getComputedStyle(part).overflowY === 'visible') part = part.parentElement;
	const at = part?.getBoundingClientRect() ?? { left: 0, top: 0 };
	const { clientWidth, clientHeight } = part ?? document.documentElement;
	const own = name.getBoundingClientRect();
	const x = Math.max(at.left - own.left, Math.min(0, at.left + clientWidth - own.right));
	const below = mark.getBoundingClientRect().bottom - own.top;
	const y = own.top >= at.top ? 0 : own.bottom + below <= at.top + clientHeight ? below : at.top - own.top;
	// It is placed from the lower left corner.
	if (x || y) name.style.margin = `0 0 ${-y}px ${x}px`;
}
document.addEventListener('pointerover', keepInside);
document.addEventListener('focusin', keepInside);

document.addEventListener(
	'click',
	(event) => {
		const target = event.target as Element;
		if (box && target.closest('[data-card-close]')) return box.hidePopover();
		if (box && target.closest('[data-card-back]')) {
			steps.pop();
			const before = steps.at(-1);
			if (before) void show(before, null, location.href);
			return;
		}
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		const group = target.closest<HTMLElement>('[data-group]');
		if (group) {
			event.preventDefault();
			return void show(groupAt(group), box?.contains(group) ? null : group, location.href);
		}
		const link = target.closest<HTMLAnchorElement>('a[data-mention]');
		if (!link) return;
		// Before the script of the screen, for which it would be a step to another item.
		event.preventDefault();
		void show(link.dataset.mention!, box?.contains(link) ? null : link, link.href);
	},
	{ capture: true }
);
