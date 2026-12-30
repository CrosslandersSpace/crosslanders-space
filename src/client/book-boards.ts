import type { BookCost, BookPrice, BookRow, Word } from '../lib/book/make.ts';
import type { BookWords } from '../lib/book/words.ts';
import { PLACES, type BookPlace } from '../lib/contracts/book.ts';
import { add, MAX_NAME, newBoard, remove, rename, setColour, type Board, type Change, type Piece } from '../lib/boards/model.ts';
import { openBoards } from '../lib/boards/store.ts';
import type { DyedPictures } from './dyed-pictures.ts';
import type { Dyeing } from './dyeing.ts';
import { element } from './page.ts';
import { whenLetGo } from './still.ts';

/*
 * The mode in which mood boards are made. It goes beside every way of showing the list: only it puts a plus and a minus
 * on the things. Several boards are open below each other, and one of them is the one that things are pinned to.
 */
export type BoardSide = {
	/** Whether boards are being made now. */
	making(): boolean;
	/** So many are on the board that is pinned to. Without `dye` in every colour; null is its own. */
	countOn(ids: string[], dye?: string | null): number;
	isElsewhere(ids: string[]): boolean;
	/** The same thing in another colour is something else on a board. */
	put(id: string, dye?: string | null, dyeing?: Dyeing): void;
	/** The names of the dyes are there. */
	named(): void;
};
type Page = {
	w: BookWords;
	/** Opens it so that its colour can be chosen. */
	look(id: string, dye: string | null, change: (dye: string | null, dyeing: Dyeing) => void): void;
	/** Shows only what can stand there. */
	place(place: BookPlace | undefined): void;
	repaint(): void;
	tell(words: string): void;
	hasIt(id: string): boolean;
	rowOf(id: string): BookRow | undefined;
	pictureOf(id: string, size?: number): HTMLElement;
	costShown(cost: BookCost): HTMLElement;
	wordOf(id: string): Word;
	fill(words: string, values: Record<string, number>): string;
	hasDye(dye: string): boolean;
	noteDye(dye: string): void;
	/** The name of a dye, as soon as it is known. */
	dyeName(dye: string): Word | undefined;
	pictures: DyedPictures;
	onMarks(show: () => void): void;
};
/** How the reader left it. */
type Left = { making: boolean; folded: boolean; here: string | null };
const PLACE = 'book-boards';
const COLOURS = 6;

export async function openBook(root: HTMLElement, page: Page): Promise<BoardSide> {
	const { w, fill } = page;
	const store = await openBoards(typeof indexedDB === 'undefined' ? undefined : indexedDB);
	const side = root.querySelector<HTMLElement>('[data-part="boards"]')!;
	const narrow = matchMedia('(max-width: 45rem)');
	const left: Left = { making: false, folded: narrow.matches, here: null };
	try {
		Object.assign(left, JSON.parse(localStorage.getItem(PLACE) ?? '{}'));
	} catch {
		// It begins anew.
	}
	const keep = () => {
		try {
			localStorage.setItem(PLACE, JSON.stringify(left));
		} catch {
			// Then it is forgotten with the page.
		}
	};
	let boards: Board[] = [];
	/** The question where it is meant for stands open. What waits for the answer is pinned then. */
	let asking: { then: { id: string; dye: string | null } | null } | null = null;
	let removing: string | null = null;
	const take = (all: Board[]) => {
		boards = all.filter((b) => b.mode === 'decoration').sort((a, b) => (a.created < b.created ? -1 : 1));
		if (!boards.some((b) => b.key === left.here)) left.here = boards.at(-1)?.key ?? null;
		later();
	};
	const later = whenLetGo(() => {
		show();
		page.repaint();
	});
	const here = () => boards.find((b) => b.key === left.here);
	const write = (task: Promise<Board[]>) => void task.then(take, () => page.tell(w.failed));
	const change = (board: Board, how: Change) => write(store.change(board.key, how));

	const dyeOf = (piece: Piece) => piece.colours?.item ?? null;
	const pinned = (id: string, dye: string | null): Change => (board) => {
		const key = crypto.randomUUID();
		return setColour(key, 'item', dye)(add(key, id)(board));
	};
	/** What looks the same is one pin, with how many of it there are. */
	const pinsOn = (board: Board) => [...Map.groupBy(board.pieces, (p) => `${p.id}:${dyeOf(p) ?? ''}`).values()];
	const kindsOn = (board: Board) => new Set(board.pieces.map((p) => p.id));
	const buttonFor = (words: string, className: string, act: () => void) => {
		const button = element('button', { type: 'button', className, textContent: words });
		button.addEventListener('click', act);
		return button;
	};
	const choose = (board: Board) => {
		left.here = board.key;
		keep();
		show();
		page.place(board.place);
	};
	const fold = (folded: boolean) => {
		left.folded = folded;
		keep();
		show();
		side.querySelector<HTMLElement>('[data-fold]')?.focus();
	};
	function begin(place: BookPlace | undefined): void {
		const names = new Set(boards.map((b) => b.name));
		let n = boards.length + 1;
		while (names.has(fill(w.boardName, { n }))) n++;
		const board = { ...newBoard(crypto.randomUUID(), fill(w.boardName, { n }), 'decoration', new Date().toISOString()), ...(place && { place }) };
		const first = asking?.then ?? null;
		asking = null;
		left.here = board.key;
		keep();
		write(store.create(first === null ? board : pinned(first.id, first.dye)(board)));
		page.place(place);
	}

	function pinShown(board: Board, own: Piece[]): HTMLElement {
		const { id } = own[0]!;
		const dye = dyeOf(own[0]!);
		const drawn = dye ? page.pictures.get(id, dye) : undefined;
		const name = [page.wordOf(id)[0], ...(dye ? [page.dyeName(dye)?.[0] ?? `#${dye}`] : [])].join(' · ');
		// Drawn on another device, or not yet: then the words say the colour.
		const said = dye && !drawn ? [element('small', { textContent: page.dyeName(dye)?.[0] ?? '…' })] : [];
		const open = element('button', { type: 'button', className: 'thing', title: name, ariaLabel: name }, drawn ? element('img', { src: drawn, alt: '', width: 84, height: 70 }) : page.pictureOf(id, 84), ...said);
		open.addEventListener('click', () => {
			if (narrow.matches) fold(true);
			page.look(id, dye, (to, dyeing) => {
				// What the reader has pinned in the meantime stays as it is.
				const keys = own.map((p) => p.key);
				const paint = () => change(board, (b) => keys.reduce((now, key) => setColour(key, 'item', to)(now), b));
				paint();
				if (to) void page.pictures.draw(id, to, dyeing).then(later, () => {});
			});
		});
		const less = buttonFor('−', 'step', () => change(board, (b) => {
			// Pressed twice before it is drawn again, it takes two.
			const last = b.pieces.findLast((p) => p.id === id && dyeOf(p) === dye);
			return last ? remove(last.key)(b) : b;
		}));
		less.ariaLabel = `${w.takeOff}: ${name}`;
		const more = buttonFor('+', 'step', () => change(board, pinned(id, dye)));
		more.ariaLabel = `${w.put}: ${name}`;
		return element('li', { className: page.hasIt(id) ? '' : 'lacks' }, open, ...(page.hasIt(id) ? [] : [element('i', { textContent: w.notYet })]), element('span', { className: 'steps' }, less, element('b', { textContent: String(own.length) }), more));
	}
	/** What is still missing, once as bought and once as made. */
	function missing(board: Board): HTMLElement | null {
		const wanted = [...kindsOn(board)].filter((id) => !page.hasIt(id)).map((id) => ({ row: page.rowOf(id), times: board.pieces.filter((p) => p.id === id).length }));
		const dyes = [...new Set(board.pieces.flatMap((p) => dyeOf(p) ?? []))];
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
		return element('details', { className: 'needs' }, element('summary', { textContent: w.missing }), element('dl', {}, ...sum('buy'), ...sum('craft'), ...(dyes.length > 0 ? [element('dt', { textContent: w.dyesUsed }), element('dd', {}, ...dyes.map(dyeShown))] : [])), ...(without > 0 ? [element('p', { textContent: fill(w.without, { n: without }) })] : []));
	}
	/** Which of them stand open, so that a new pin does not close them. */
	const open = new Set<string>();
	function boardShown(board: Board, at: number): HTMLElement {
		const isHere = board.key === left.here;
		const kinds = [...kindsOn(board)];
		const name = element('input', { value: board.name, maxLength: MAX_NAME, ariaLabel: w.nameOf, autocomplete: 'off' });
		name.addEventListener('change', () => change(board, rename(name.value)));
		name.addEventListener('keydown', (event) => event.key === 'Enter' && !event.isComposing && name.blur());
		const needs = missing(board);
		if (needs) {
			(needs as HTMLDetailsElement).open = open.has(board.key);
			needs.addEventListener('toggle', () => ((needs as HTMLDetailsElement).open ? open.add(board.key) : open.delete(board.key)));
		}
		const last = removing === board.key
			? element('p', { className: 'sure' }, w.sure, buttonFor(w.yes, 'small', () => { removing = null; write(store.remove(board.key)); }), buttonFor(w.no, 'small', () => { removing = null; show(); }))
			: buttonFor(w.remove, 'small', () => { removing = board.key; show(); });
		const shown = element(
			'section',
			{ className: isHere ? 'board here' : 'board' },
			element('header', {}, element('i', { className: 'dot' }), name, isHere ? element('em', { textContent: w.here }) : buttonFor(w.choose, 'small', () => choose(board))),
			element('p', { className: 'counted' }, `${board.place ? w.places[board.place] : w.undecided}　${fill(w.counted, { n: kinds.length, m: kinds.filter(page.hasIt).length })}`),
			kinds.length > 0 ? element('ul', { className: 'cork' }, ...pinsOn(board).map((own) => pinShown(board, own))) : element('p', { className: 'cork empty', textContent: w.empty }),
			element('div', { className: 'foot' }, ...(needs ? [needs] : []), last)
		);
		shown.dataset.colour = String(at % COLOURS);
		return shown;
	}
	const question = () =>
		element(
			'section',
			{ className: 'question' },
			element('h2', { textContent: w.whereTo }),
			...PLACES.map((p) => buttonFor(w.places[p], 'wide', () => begin(p))),
			buttonFor(w.undecided, 'wide', () => begin(undefined)),
			...(boards.length > 0 ? [buttonFor(w.no, 'small', () => { asking = null; show(); })] : [])
		);
	function show(): void {
		for (const button of root.querySelectorAll('[data-make]')) button.setAttribute('aria-pressed', String(left.making));
		root.classList.toggle('making', left.making);
		root.classList.toggle('folded', left.making && left.folded);
		side.hidden = !left.making;
		if (!left.making) return;
		const top = side.querySelector('.boards')?.scrollTop ?? 0;
		const toggle = buttonFor(left.folded ? '‹' : '›', 'fold', () => fold(!left.folded));
		toggle.dataset.fold = '';
		toggle.ariaLabel = left.folded ? w.unfold : w.fold;
		toggle.setAttribute('aria-expanded', String(!left.folded));
		if (left.folded) {
			const tabs = boards.map((board, at) => {
				const [first] = kindsOn(board);
				const button = element('button', { type: 'button', className: 'tab' }, ...(first ? [page.pictureOf(first, 46)] : []), element('span', { textContent: board.name }), element('b', { textContent: String(board.pieces.length) }));
				button.dataset.colour = String(at % COLOURS);
				button.setAttribute('aria-pressed', String(board.key === left.here));
				button.addEventListener('click', () => (board.key === left.here ? fold(false) : choose(board)));
				return button;
			});
			const more = buttonFor('+', 'tab more', () => { asking = { then: null }; fold(false); });
			more.ariaLabel = w.newBoard;
			side.replaceChildren(toggle, element('div', { className: 'tabs' }, ...tabs, more));
			return;
		}
		const all = element('div', { className: 'boards' }, ...(asking ? [question()] : boards.map(boardShown)));
		side.replaceChildren(toggle, all, ...(asking ? [] : [buttonFor(`+ ${w.newBoard}`, 'new', () => { asking = { then: null }; show(); })]));
		all.scrollTop = top;
	}

	// Before anything can be pressed: a board that is made while this is read would be forgotten with it.
	const start = await store.all();
	for (const button of root.querySelectorAll('[data-make]'))
		button.addEventListener('click', () => {
			left.making = !left.making;
			if (left.making && boards.length === 0) {
				asking = { then: null };
				left.folded = false;
			} else if (left.making) left.folded = narrow.matches;
			keep();
			root.querySelector<HTMLDialogElement>('dialog[open]')?.close();
			show();
			page.repaint();
			if (left.making && here()?.place) page.place(here()!.place);
		});
	page.onMarks(later);
	store.watch(() => void store.all().then(take, () => {}));
	const countOn = (board: Board | undefined, ids: string[], dye?: string | null) => board?.pieces.filter((p) => ids.includes(p.id) && (dye === undefined || dyeOf(p) === dye)).length ?? 0;
	if (left.making && !start.some((b) => b.mode === 'decoration')) asking = { then: null };
	const own: BoardSide = {
		making: () => left.making,
		countOn: (ids, dye) => (left.making ? countOn(here(), ids, dye) : 0),
		isElsewhere: (ids) => left.making && boards.some((b) => b.key !== left.here && countOn(b, ids) > 0),
		named: later,
		put: (id, dye = null, dyeing) => {
			if (dye && dyeing) void page.pictures.draw(id, dye, dyeing).then(later, () => {});
			const board = here();
			if (board) return change(board, pinned(id, dye));
			asking = { then: { id, dye } };
			fold(false);
		}
	};
	take(start);
	return own;
}
