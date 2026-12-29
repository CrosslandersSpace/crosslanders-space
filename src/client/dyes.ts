import { bringStyles, TOO_LONG } from './bring.ts';

/**
 * The dyes beside the model. The viewer has one choice for each part that takes one; here they are tiles with a colour and a
 * name, and a press on one makes that choice. Nothing closes, and what the dye costs comes below from its own small card.
 */
const SEEN = new WeakSet<Element>();
async function fragment(address: string, what: string): Promise<HTMLElement> {
	const answer = await fetch(address, { signal: AbortSignal.timeout(TOO_LONG), headers: { accept: 'text/html' } });
	if (!answer.ok) throw new Error(String(answer.status));
	const page = new DOMParser().parseFromString(await answer.text(), 'text/html');
	const found = page.querySelector<HTMLElement>(what);
	if (!found) throw new Error('not there');
	await bringStyles(page);
	return document.importNode(found, true);
}
const plain = (text: string) => text.normalize('NFKC').toLocaleLowerCase();

function connect(look: HTMLElement): void {
	const open = look.querySelector<HTMLAnchorElement>('[data-dye-open]');
	const model = look.querySelector<HTMLElement>('[data-model]');
	if (!open || !model || SEEN.has(look)) return;
	SEEN.add(look);
	const screen = look.closest<HTMLElement>('[data-screen]')!;
	const box = look.querySelector<HTMLElement>('[data-dye-box]')!;
	const cost = look.querySelector<HTMLElement>('[data-dye-cost]')!;
	let turn = 0;
	const choose = async (place: string, tile: HTMLElement) => {
		const select = model.querySelector<HTMLSelectElement>(`select[data-place="${place}"]`);
		if (!select) return;
		select.value = tile.dataset.dye!;
		select.dispatchEvent(new Event('change', { bubbles: true }));
		for (const t of box.querySelectorAll(`[data-dye-place="${place}"] [data-dye]`)) t.setAttribute('aria-pressed', String(t === tile));
		const own = ++turn;
		if (!tile.dataset.cardOf) return cost.replaceChildren();
		const card = await fragment(tile.dataset.cardOf, '[data-card]').catch(() => null);
		if (own === turn) cost.replaceChildren(...(card ? [card] : []));
	};
	const fill = async () => {
		const tiles = await fragment(open.dataset.dyeOpen!, '[data-dye-tiles]');
		for (const e of tiles.querySelectorAll<HTMLElement>('[data-dye=""], [data-dye-find]')) e.hidden = false;
		for (const a of tiles.querySelectorAll('a[data-dye]')) {
			a.setAttribute('role', 'button');
			a.setAttribute('aria-pressed', 'false');
		}
		// What was chosen in the choice itself stays chosen.
		for (const part of tiles.querySelectorAll<HTMLElement>('[data-dye-place]')) {
			const now = model.querySelector<HTMLSelectElement>(`select[data-place="${part.dataset.dyePlace}"]`)?.value ?? '';
			for (const t of part.querySelectorAll<HTMLElement>('[data-dye]')) t.setAttribute('aria-pressed', String(t.dataset.dye === now));
		}
		const find = tiles.querySelector<HTMLInputElement>('[data-dye-find]')!;
		find.addEventListener('input', () => {
			const asked = plain(find.value.trim());
			for (const t of tiles.querySelectorAll<HTMLElement>('a[data-dye]')) t.parentElement!.hidden = !plain(t.textContent).includes(asked);
			const none = tiles.querySelector<HTMLElement>('[data-dye-none]')!;
			none.textContent = tiles.querySelector('li:not([hidden]) > a') ? '' : none.dataset.dyeNone!;
		});
		box.replaceChildren(tiles);
	};
	const show = (now: boolean) => {
		screen.toggleAttribute('data-dyeing', now);
		open.setAttribute('aria-expanded', String(now));
		box.hidden = cost.hidden = !now;
	};
	// Before the script of the screen, for which a link is a step.
	look.addEventListener('click', (event) => {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		const target = event.target as Element;
		const tile = target.closest<HTMLElement>('[data-dye]');
		if (tile) {
			event.preventDefault();
			void choose(tile.closest<HTMLElement>('[data-dye-place]')!.dataset.dyePlace!, tile);
		} else if (target.closest('[data-dye-open]')) {
			event.preventDefault();
			const now = open.getAttribute('aria-expanded') !== 'true';
			if (!now || box.childElementCount > 0) return show(now);
			open.setAttribute('aria-busy', 'true');
			fill()
				.then(() => show(true))
				.catch(() => location.assign(open.href))
				.finally(() => open.removeAttribute('aria-busy'));
		}
	});
	// What is a button by its role is pressed with the space bar too.
	look.addEventListener('keydown', (event) => {
		const button = (event.target as Element).closest<HTMLElement>('a[role="button"]');
		if (event.key !== ' ' || !button) return;
		event.preventDefault();
		button.click();
	});
	open.setAttribute('role', 'button');
	open.setAttribute('aria-expanded', 'false');
	// Only over a model that is there is there something to colour.
	const ready = () => (open.hidden = !model.querySelector('select[data-place]:not([data-place="form"], [data-place="pose"], [data-place="skin"])'));
	ready();
	new MutationObserver(ready).observe(model, { childList: true, subtree: true });
}
const all = () => {
	// The next thing comes with its colours closed.
	for (const screen of document.querySelectorAll('[data-dyeing]')) if (!screen.querySelector('[data-dye-open][aria-expanded="true"]')) screen.removeAttribute('data-dyeing');
	document.querySelectorAll<HTMLElement>('[data-look-of]').forEach(connect);
};
all();
document.addEventListener('screen-in', all);
