/**
 * A resident says one piece after the other. All pieces are in the page: the others are only out of sight, so that a
 * screen reader reads on, and a link in one of them brings it back when the keyboard comes to it.
 */
const PIECE = '[data-piece]';

/** What moves in itself can be reached with the keyboard, and only then it is a stop. */
const moves = new ResizeObserver((seen) => {
	for (const { target } of seen) mark(target as HTMLElement);
});
const mark = (says: HTMLElement) => (says.tabIndex = says.scrollHeight > says.clientHeight + 1 ? 0 : -1);

function begin(says: HTMLElement): void {
	moves.observe(says);
	const pieces = [...says.querySelectorAll<HTMLElement>(PIECE)];
	const turn = says.parentElement!.querySelector<HTMLElement>('[data-turn]');
	if (!turn || pieces.length < 2) return;
	const buttons = [...turn.querySelectorAll<HTMLButtonElement>('[data-turn-by]')];
	const place = turn.querySelector('[data-at]')!;
	let at = -1;
	function show(next: number): void {
		if (next === at || !pieces[next]) return;
		at = next;
		pieces.forEach((p, i) => p.toggleAttribute('data-off', i !== at));
		place.textContent = `${at + 1} / ${pieces.length}`;
		const had = document.activeElement;
		for (const b of buttons) b.disabled = !pieces[at + Number(b.dataset['turnBy'])];
		// A button that is gone must not take the keyboard with it.
		if (had instanceof HTMLButtonElement && buttons.includes(had) && had.disabled) buttons.find((b) => !b.disabled)?.focus();
		says.scrollTop = 0;
		mark(says);
	}
	for (const b of buttons) b.addEventListener('click', () => show(at + Number(b.dataset['turnBy'])));
	says.addEventListener('focusin', (event) => {
		const piece = (event.target as Element).closest<HTMLElement>(PIECE);
		if (piece) show(pieces.indexOf(piece));
	});
	// As in the game: a press on the words goes on. Not if they were marked or something else was pressed.
	says.addEventListener('click', (event) => {
		if (!(event.target as Element).closest('a, button, summary, details, input') && getSelection()?.isCollapsed !== false) show(at + 1);
	});
	turn.hidden = false;
	show(0);
}

const all = (elements: Iterable<Element>) => {
	for (const e of elements) for (const says of [...(e.matches('[data-says]') ? [e] : []), ...e.querySelectorAll('[data-says]')]) begin(says as HTMLElement);
};
all([document.body]);
document.addEventListener('screen-in', (event) => all((event as CustomEvent<Element[]>).detail));
