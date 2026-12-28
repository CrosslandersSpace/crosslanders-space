import type { ItemCard, ItemLeaf, ItemOnShelf, ShelfWord } from '../lib/contracts/shelves.ts';
import { fillViews } from './model-views.ts';
import { openViewer } from './viewer.ts';

/** On a line where every byte counts the tray has signs instead of pictures; the card has its picture. */
const sparing = () => {
	const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
	return connection?.saveData === true || /2g/.test(connection?.effectiveType ?? '');
};
/** Milliseconds without a key before what is typed is searched for. The site allows only so many searches at a time. */
const PAUSE = 450;
type Choice = { q: string; kind: string; item: string };
/** What is chosen stands in the address, before the name of the place: so it can be shared, and going back works. */
const chosen = (): Choice => {
	const params = new URLSearchParams(location.search);
	return { q: params.get('q')?.trim() ?? '', kind: params.get('kind') ?? '', item: params.get('item') ?? '' };
};
const query = (values: Partial<Choice> & { page?: string; release?: string }) => {
	const params = new URLSearchParams();
	for (const [name, value] of Object.entries(values)) if (value) params.set(name, value);
	return params.size > 0 ? `?${params}` : '';
};
const leafOf = ({ q, kind }: Choice) => query({ q, kind });
/** For the first leaf. */
export const asked = () => leafOf(chosen());

/** The bag of items: kinds, a search, a tray of pictures that turns its leaves, and a card for the one that was pressed. */
export function itemBag(shelf: HTMLElement, first: ItemLeaf, words: (all: ShelfWord[]) => HTMLElement[]): { leave: () => void } {
	const part = <E extends HTMLElement>(name: string, within: ParentNode = shelf) => within.querySelector<E>(`[data-part="${name}"]`)!;
	const { list, from } = shelf.dataset as Record<string, string>;
	const field = shelf.querySelector<HTMLInputElement>('input[type=search]')!;
	const kinds = [...shelf.querySelectorAll<HTMLAnchorElement>('[data-kind-choice]')];
	const [bag, rows, card, model] = [part('bag'), part('rows'), part('card'), part('model')];
	const [before, next] = [part<HTMLButtonElement>('before'), part<HTMLButtonElement>('next')];
	const openModel = part<HTMLButtonElement>('open', model);
	const template = (name: string) => part<HTMLTemplateElement>(name).content.firstElementChild!.cloneNode(true) as HTMLElement;

	/** What the tray and the card show now. */
	const shown = { leaf: asked(), item: '' };
	let leaf = first;
	let tray: AbortController | null = null;
	let look: AbortController | null = null;
	let timer = 0;
	const kept = new Map<string, ItemLeaf>([[shown.leaf, first]]);

	const signOf = (kind: string) => shelf.querySelector(`[data-kind-choice="${kind}"] svg`)!.cloneNode(true) as SVGElement;
	const show = (place: HTMLElement, { picture, kind }: ItemOnShelf, lazy: boolean) => {
		if (!picture || (lazy && sparing())) return void place.replaceChildren(signOf(kind));
		const image = document.createElement('img');
		image.alt = '';
		if (lazy) image.loading = 'lazy';
		image.src = picture;
		// A sign is better than an empty frame.
		image.addEventListener('error', () => image.replaceWith(signOf(kind)));
		place.replaceChildren(image);
	};
	const mark = () => {
		const { kind, item } = chosen();
		const now = kinds.find((k) => k.dataset.kindChoice === kind) ?? kinds[0]!;
		part('kind-now').replaceChildren(...[...now.childNodes].map((n) => n.cloneNode(true)));
		for (const link of kinds) link.toggleAttribute('data-chosen', link.dataset.kindChoice === kind);
		for (const link of [...kinds, ...rows.querySelectorAll<HTMLAnchorElement>('[data-item]')]) {
			if (link.dataset.kindChoice === kind || (item !== '' && link.dataset.item === item)) link.setAttribute('aria-current', 'true');
			else link.removeAttribute('aria-current');
		}
	};

	const fill = (to: ItemLeaf) => {
		leaf = to;
		rows.replaceChildren(
			...to.items.map((item) => {
				const row = template('row');
				const link = row.querySelector('a')!;
				link.href = item.page;
				link.dataset.item = item.id;
				show(part('picture', row), item, true);
				part('name', row).replaceChildren(...words([item.name]));
				return row;
			})
		);
		rows.scrollTop = 0;
		const { total, pages, page } = to;
		const n = (of: number) => of.toLocaleString(shelf.dataset.locale);
		part('found').textContent =
			total === 0 ? shelf.dataset.none! : shelf.dataset.found!.replace('{from}', n(to.from)).replace('{to}', n(to.from + to.items.length - 1)).replace('{total}', n(total));
		part('pictured').hidden = !to.pictured;
		before.disabled = page === 1;
		next.disabled = page === pages;
		mark();
	};
	/** Asks for a leaf. What was asked before does not matter any more. */
	const turn = async (address: string) => {
		tray?.abort();
		const old = kept.get(address);
		part('state').textContent = '';
		if (old) return fill(old);
		const { signal } = (tray = new AbortController());
		shelf.setAttribute('aria-busy', 'true');
		let refused = false;
		try {
			const answer = await fetch(from + address, { signal });
			refused = answer.status === 429;
			if (!answer.ok) throw new Error();
			const got = (await answer.json()) as ItemLeaf;
			kept.set(address, got);
			fill(got);
		} catch {
			if (signal.aborted) return;
			part('state').textContent = refused ? shelf.dataset.wait! : shelf.dataset.failed!;
			// The same choice again tries again.
			shown.leaf = '-';
		}
		shelf.removeAttribute('aria-busy');
	};

	/** The model of the item before does not stay on the card of the next one. */
	const endModel = () => {
		const at = document.activeElement as HTMLElement | null;
		if (!part('stage', model).hidden) part('close', model).click();
		at?.focus({ preventScroll: true });
	};
	openModel.addEventListener('click', () => {
		openModel.disabled = true;
		part('status', model).textContent = model.dataset.loading!;
		model.dataset.of = shown.item;
		openViewer(model);
	});
	// It came when the reader was on another card already.
	model.addEventListener('model-look', () => setTimeout(() => model.dataset.of !== shown.item && endModel()));

	const fillCard = ({ name, page, rows: facts, model: view, ...item }: ItemCard) => {
		show(part('picture', card), { name, page, ...item }, false);
		part('name', card).replaceChildren(...words([name]));
		part('facts').replaceChildren(
			...facts.map(({ title, lines, mark: sure }) => {
				const row = template('fact');
				part('title', row).textContent = title;
				part('lines', row).replaceChildren(
					...[...lines, ...(sure ? [[{ text: sure }]] : [])].map((line, i) => {
						const place = document.createElement(i === lines.length ? 'small' : 'span');
						place.append(...words(line));
						return place;
					})
				);
				return row;
			})
		);
		part<HTMLAnchorElement>('page').href = page;
		model.hidden = !view;
		if (!view) return;
		model.dataset.model = `${shelf.dataset.models}/${item.id}`;
		openModel.textContent = view.open;
		part('note', model).textContent = view.note;
		fillViews(model, view.views);
	};
	const openCard = async (id: string) => {
		look?.abort();
		endModel();
		shown.item = id;
		card.hidden = id === '';
		if (id === '') return;
		const { signal } = (look = new AbortController());
		const known = leaf.items.find((i) => i.id === id);
		part('status', model).textContent = '';
		// What the tray knows is there at once.
		if (known) fillCard({ ...known, rows: [] });
		else for (const name of ['picture', 'name', 'facts']) part(name, card).replaceChildren();
		card.scrollTop = 0;
		part('card-state').textContent = shelf.dataset.loading!;
		// On a phone it lies over the bag.
		if (!bag.checkVisibility()) card.focus({ preventScroll: true });
		try {
			const answer = await fetch(from + query({ item: id }), { signal });
			if (!answer.ok) throw new Error();
			fillCard((await answer.json()) as ItemCard);
			part('card-state').textContent = '';
		} catch {
			if (signal.aborted) return;
			part('card-state').textContent = shelf.dataset.failed!;
			part<HTMLAnchorElement>('page').href = known?.page ?? `${list}/${id}`;
		}
	};

	/** Shows what the address says. */
	const sync = () => {
		if (location.hash.slice(1).split('-')[0] !== 'items') return;
		const now = chosen();
		if (document.activeElement !== field) field.value = now.q;
		part<HTMLAnchorElement>('door').href = list + leafOf(now);
		for (const link of kinds) link.href = list + leafOf({ ...now, kind: link.dataset.kindChoice! });
		const address = leafOf(now);
		if (address !== shown.leaf) {
			shown.leaf = address;
			void turn(address);
		}
		if (now.item !== shown.item) void openCard(/^\d{1,18}$/.test(now.item) ? now.item : '');
		mark();
	};
	const go = (to: Partial<Choice>, step = false) => {
		const address = `${location.pathname}${query({ ...chosen(), ...to })}#items`;
		if (step) history.pushState(null, '', address);
		else history.replaceState(null, '', address);
		sync();
	};
	addEventListener('popstate', sync);

	/** With a key for a new tab the links do what links do. */
	const plain = (event: MouseEvent) => event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
	const typed = () => {
		clearTimeout(timer);
		if (field.value.trim() !== chosen().q) go({ q: field.value.trim() });
	};
	field.addEventListener('input', (event) => {
		clearTimeout(timer);
		if (!(event as InputEvent).isComposing) timer = window.setTimeout(typed, PAUSE);
	});
	field.addEventListener('compositionend', () => {
		clearTimeout(timer);
		timer = window.setTimeout(typed, PAUSE);
	});
	shelf.querySelector('form')!.addEventListener('submit', (event) => {
		event.preventDefault();
		typed();
	});
	part('kinds').addEventListener('click', (event) => {
		const link = (event.target as Element).closest<HTMLElement>('[data-kind-choice]');
		if (!link || !plain(event)) return;
		event.preventDefault();
		part('kinds').closest<HTMLElement>('[popover]')!.hidePopover();
		go({ kind: link.dataset.kindChoice! });
	});
	rows.addEventListener('click', (event) => {
		const id = (event.target as Element).closest<HTMLElement>('[data-item]')?.dataset.item;
		if (!id || !plain(event)) return;
		event.preventDefault();
		// Back closes the card. Going from one to the next is no step.
		go({ item: id }, chosen().item === '');
	});
	for (const [button, by] of [[before, -1], [next, 1]] as const)
		button.addEventListener('click', () => {
			const page = leaf.page + by;
			void turn(query({ ...chosen(), item: '', ...(page > 1 && { page: String(page), release: leaf.release }) }));
		});
	const close = () => {
		const id = shown.item;
		go({ item: '' });
		(rows.querySelector<HTMLElement>(`[data-item="${id}"]`) ?? field).focus({ preventScroll: true });
	};
	part('shut').addEventListener('click', close);
	document.addEventListener('keydown', (event) => {
		if (event.key !== 'Escape' || event.defaultPrevented || shown.item === '') return;
		// First the card, then the place.
		event.preventDefault();
		close();
	});

	fill(first);
	part('turn').hidden = false;
	sync();
	return {
		leave: () => {
			clearTimeout(timer);
			look?.abort();
			endModel();
			card.hidden = true;
			shown.item = '';
			if (location.search) history.replaceState(null, '', location.pathname + location.hash);
		}
	};
}
