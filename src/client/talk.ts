/**
 * What a resident says and what can be asked stand there whole. This marks a box that moves in itself while more follows
 * below its edge, lets the keyboard reach it, and keeps the place in the questions when an answer comes.
 */
const BOX = '[data-moves]';
const LIST = 'nav[data-key]';

const seen = new ResizeObserver((changed) => {
	for (const { target } of changed) mark(target.closest<HTMLElement>(BOX)!);
});
function mark(box: HTMLElement): void {
	box.toggleAttribute('data-more', box.scrollHeight - box.clientHeight - box.scrollTop > 4);
	// The questions are stops themselves.
	if (box.localName !== 'nav') box.tabIndex = box.scrollHeight > box.clientHeight + 1 ? 0 : -1;
}
/** How far each list was moved. The one of the island is hidden when its first answer comes. */
const places = new Map<string, number>();
const listen = () => document.addEventListener(
	'scroll',
	({ target }) => {
		if (!(target instanceof HTMLElement) || !target.matches(BOX)) return;
		mark(target);
		// A list that is hidden moves to its beginning, which nobody did.
		if (target.matches(LIST) && target.checkVisibility()) places.set(target.dataset['key']!, target.scrollTop);
	},
	{ capture: true, passive: true }
);

function begin(root: ParentNode, isStep: boolean): void {
	for (const box of root.querySelectorAll<HTMLElement>(BOX)) {
		seen.observe(box);
		// A box that is seen only in part grows by what a font or a picture brings.
		for (const child of box.children) seen.observe(child);
		const at = box.matches(LIST) ? places.get(box.dataset['key']!) : undefined;
		if (at !== undefined) box.scrollTop = at;
		const now = box.querySelector<HTMLElement>('a[aria-current]');
		if (!now || box.localName !== 'nav') continue;
		const [outer, inner] = [box.getBoundingClientRect(), now.getBoundingClientRect()];
		if (inner.top < outer.top || inner.bottom > outer.bottom) box.scrollTop += inner.top - outer.top - (outer.height - inner.height) / 2;
		if (!isStep) continue;
		// The keyboard goes on from the question, and a screen reader says the answer with it.
		const says = root.querySelector<HTMLElement>('[data-says]');
		if (says) {
			says.id = 'said-now';
			now.setAttribute('aria-describedby', says.id);
		}
		now.focus({ preventScroll: true });
	}
}
/** The island brings this too. It works once. */
if (!('talks' in document.documentElement.dataset)) {
	document.documentElement.dataset['talks'] = '';
	listen();
	begin(document, false);
	document.addEventListener('screen-in', () => {
		const screen = document.querySelector('[data-screen]');
		if (screen) begin(screen, true);
	});
}
