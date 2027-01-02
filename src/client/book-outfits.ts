import type { BookWords } from '../lib/book/words.ts';
import type { Word } from '../lib/book/make.ts';
import type { DyePlace } from '../lib/contracts/assets.ts';
import type { PieceIndex } from '../lib/contracts/pieces.ts';
import { MAX_NAME, newBoard, rename, type Board } from '../lib/boards/model.ts';
import { dress, dyed, ofBoard, ofLook, putOn, takeOff, toThings, wornOf, type Worn } from '../lib/boards/outfit.ts';
import { openBoards } from '../lib/boards/store.ts';
import { readLook, START_PERSON, writeLook, type Look, type Wardrobe } from '../lib/models/scene.ts';
import type { BoardSide } from './book-boards.ts';
import type { Dyes } from './book-dyes.ts';
import { missingShown, type Priced } from './book-missing.ts';
import { dyeingOf, type Dyeing } from './dyeing.ts';
import { isEasy } from './easy.ts';
import { element, find } from './page.ts';
import { signed, signOf } from './signs.ts';
import { loadPieces } from './pieces.ts';
import { whenLetGo } from './still.ts';
import { openViewer } from './viewer.ts';

/*
 * The mode in which clothes are tried on. As with the mood boards it goes beside every way of showing the list: a plus
 * puts a thing on the figure, a minus takes it off, and what is worn on the same part of the body goes. Every step is
 * kept at once. Outfits are only on the device of the reader.
 */
export type OutfitSide = BoardSide & {
	takeOff(ids: string[]): void;
	/** The thing at the side was opened or closed: the figure and it share one view. */
	turn(): void;
};
type Page = Priced & {
	dyes: Dyes;
	/** All names of dyes. */
	dyeWords(): Promise<Record<string, Word>>;
	/** Opens all there is about it. The way back leads here. */
	whole(id: string): void;
	/** Nothing else lies beside the list while somebody tries things on. */
	shut(): void;
	/** The same in other colours and forms, with itself. */
	formsOf(id: string): string[];
	repaint(): void;
	tell(words: string): void;
	hasIt(id: string): boolean;
	pictureOf(id: string, size?: number): HTMLElement;
	wordOf(id: string): Word;
	onMarks(show: () => void): void;
};
type Left = { making: boolean; folded: boolean; here: string | null };
const PLACE = 'book-outfits';
const HASH = '#look=';

export async function openOutfits(root: HTMLElement, page: Page): Promise<OutfitSide> {
	const { w, fill }: { w: BookWords; fill: Page['fill'] } = page;
	const store = await openBoards(typeof indexedDB === 'undefined' ? undefined : indexedDB);
	const side = root.querySelector<HTMLElement>('[data-part="boards"]')!;
	const fit = find(side, 'fit');
	const place = find(side, 'fitting');
	const [stage, open, undo, dark, dye, choices] = [find(place, 'stage'), find<HTMLButtonElement>(place, 'open'), find<HTMLButtonElement>(place, 'undo'), find(place, 'dark'), find<HTMLButtonElement>(place, 'dye'), find(place, 'choices')];
	const lookSide = root.querySelector<HTMLElement>('[data-part="look"]')!;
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

	let outfits: Board[] = [];
	let wardrobe: Wardrobe | null = null;
	let pieces: PieceIndex | null = null;
	let worn: Worn[] = [];
	let past: Worn[][] = [];
	let chosen: string | null = null;
	/** What was put on last, which is what one wants to dye. */
	let last: string | null = null;
	/** An outfit that came with the address. It is the reader's own only when they say so. */
	let guest = false;
	let removing = false;
	let view: Omit<Look, 'things'> = START_PERSON;
	/** So many steps are on their way to the store: what it says until then is old. */
	let writing = 0;
	const coversOf = (id: string) => (wardrobe && Object.hasOwn(wardrobe.models, id) ? wardrobe.models[id]!.covers : null);
	const later = whenLetGo(() => showAll());
	const here = () => (guest ? undefined : outfits.find((b) => b.key === left.here));
	const nameOf = (id: string) => page.wordOf(id)[0];
	const buttonFor = (words: string, className: string, act: () => void) => {
		const button = element('button', { type: 'button', className, textContent: words });
		button.addEventListener('click', act);
		return button;
	};

	// ——— What is kept ———

	const take = (all: Board[]) => {
		outfits = all.filter((b) => b.mode === 'outfit').sort((a, b) => (a.created < b.created ? -1 : 1));
		if (!outfits.some((b) => b.key === left.here)) left.here = outfits.at(-1)?.key ?? null;
		const board = here();
		if (writing === 0 && !guest) worn = board ? wornOf(ofBoard(board), coversOf) : [];
		later();
	};
	let queue: Promise<void> = Promise.resolve();
	const write = (task: () => Promise<Board[]>) => {
		writing++;
		queue = queue.then(task).then(
			(all) => {
				writing--;
				take(all);
			},
			() => {
				writing--;
				page.tell(w.failed);
			}
		);
	};
	function create(wears: Worn[]) {
		const names = new Set(outfits.map((b) => b.name));
		let n = outfits.length + 1;
		while (names.has(fill(w.outfitName, { n }))) n++;
		const board = dress(wears, [], () => crypto.randomUUID())(newBoard(crypto.randomUUID(), fill(w.outfitName, { n }), 'outfit', new Date().toISOString()));
		outfits.push(board);
		left.here = board.key;
		guest = false;
		worn = wears;
		keep();
		write(() => store.create(board));
	}
	function change(to: Worn[], isStep = true) {
		if (isStep) past.push(worn);
		const before = worn.map((one) => one.id);
		worn = to;
		const key = here()?.key;
		if (key) write(() => store.change(key, dress(to, before, () => crypto.randomUUID())));
		else if (!guest) create(to);
		showAll();
	}
	function go(key: string) {
		left.here = key;
		guest = false;
		[past, chosen, removing] = [[], null, false];
		worn = wornOf(ofBoard(here()!), coversOf);
		keep();
		page.dyes.close();
		showAll();
	}

	// ——— The figure ———

	let asked = false;
	let coming = false;
	const things = () => toThings(worn.filter((one) => coversOf(one.id)).map((one) => ({ ...one, dyes: Object.fromEntries(Object.entries(one.dyes).filter(([, id]) => Object.hasOwn(wardrobe!.dyes, id))) })));
	/** Only one view can be open on the page. */
	function turn() {
		const isWanted = left.making && !left.folded && lookSide.hidden;
		if (!isWanted) {
			coming = false;
			if (!stage.hidden) document.dispatchEvent(new CustomEvent('screen-out', { detail: [place] }));
			return;
		}
		if (!wardrobe || !stage.hidden || coming) return;
		if (!asked && !isEasy()) return void (open.hidden = false);
		coming = true;
		open.disabled = true;
		openViewer(place, { wardrobe, look: { ...view, things: things() } });
	}
	open.addEventListener('click', () => {
		[asked, coming] = [true, false];
		turn();
	});
	place.addEventListener('model-look', () => {
		coming = false;
		dark.hidden = false;
		const look = readLook(place.dataset.look!);
		if (!look) return;
		view = { turn: look.turn, lift: look.lift, near: look.near, ...(look.person && { person: look.person }) };
		showTools();
	});
	// The view makes its lists after it said how it stands.
	new MutationObserver(() => {
		for (const button of place.querySelectorAll<HTMLElement>('[data-choices]')) button.hidden = !place.querySelector(`[data-place="${button.dataset.choices}"]`);
	}).observe(find(place, 'figure'), { childList: true });

	/** The view has them as lists. The skins are shown as what they are. */
	let choosing: string | null = null;
	function showChoices(what: string | null) {
		choosing = what;
		choices.hidden = what === null;
		for (const button of place.querySelectorAll<HTMLElement>('[data-choices]')) button.setAttribute('aria-expanded', String(button.dataset.choices === what));
		const list = what === null ? null : place.querySelector<HTMLSelectElement>(`[data-place="${what}"]`);
		choices.replaceChildren(
			...[...(list?.options ?? [])].map((option, i) => {
				const rgb = what === 'skin' ? wardrobe?.person.skins.find((s) => s.id === option.value)?.rgb : undefined;
				const words = what === 'skin' ? (option.value ? fill(w.tone, { n: i }) : w.usual) : option.text;
				const button = buttonFor(rgb ? '' : words, rgb ? 'tone' : '', () => {
					list!.value = option.value;
					list!.dispatchEvent(new Event('change', { bubbles: true }));
					showChoices(what);
				});
				if (rgb) {
					// The skins are measured as light.
					button.ariaLabel = button.title = words;
					button.style.setProperty('--tone', `color(srgb-linear ${rgb.join(' ')})`);
				}
				button.setAttribute('aria-pressed', String(option.value === list!.value));
				return button;
			})
		);
	}
	for (const button of place.querySelectorAll<HTMLElement>('[data-choices]')) button.addEventListener('click', () => showChoices(choosing === button.dataset.choices ? null : button.dataset.choices!));

	// ——— Dyes ———

	const placesOf = (id: string) => (pieces?.items[id]?.dyed ?? []).filter(([at]) => wardrobe?.models[id]?.places.some((p) => p.place === at));
	const takenBy = (id: string, at: string) => new Set(placesOf(id).flatMap(([one, any]) => (one === at ? any.flatMap((i) => pieces!.dyes[i]!) : [])));
	const wordsOf = (at: string) => (at === 'item' ? w.placeItem : at === 'accent' ? w.placeAccent : fill(w.placePart, { n: Number(at.slice('part-'.length)) }));
	async function openColours(id: string, at = placesOf(id)[0]?.[0]) {
		if (at === undefined) return;
		const names = await page.dyeWords();
		const dyes = [...takenBy(id, at)].flatMap((one) => (names[one] ? [{ id: one, name: names[one][0] }] : []));
		const choose = (to: string | null) => change(dyed(worn, id, at, to));
		const dyeing = dyeingOf(place, { id, at: at as DyePlace, dyes, choose });
		if (!dyeing) return;
		page.dyes.of({
			id,
			name: nameOf(id),
			dyeing,
			host: fit,
			places: placesOf(id).map(([one]) => ({ words: wordsOf(one), isOn: one === at, go: () => void openColours(id, one) })),
			// Only what takes it: a hair colour is none for shoes.
			everywhere: (to) => {
				change(worn.reduce((now, one) => (to === null || takenBy(one.id, 'item').has(to) ? dyed(now, one.id, 'item', to) : now), worn));
				page.dyes.paint();
			}
		});
	}
	dye.addEventListener('click', () => {
		if (page.dyes.close()) return showTools();
		const takes = worn.filter((one) => placesOf(one.id).length > 0).map((one) => one.id);
		const id = [chosen, last, takes[0]].find((one) => one && takes.includes(one));
		if (id) void openColours(id).then(showTools);
	});

	// ——— What is shown ———

	function showTools() {
		undo.disabled = past.length === 0;
		dye.disabled = Boolean(stage.hidden) || !worn.some((one) => placesOf(one.id).length > 0);
		dye.setAttribute('aria-expanded', String(root.classList.contains('dyeing')));
	}
	undo.addEventListener('click', () => {
		const before = past.pop();
		if (before) change(before, false);
		page.dyes.paint();
	});
	const list = find(side, 'worn');
	const one = find(side, 'one');
	function showWorn() {
		if (chosen !== null && !worn.some((w) => w.id === chosen)) chosen = null;
		list.replaceChildren(
			...worn.map(({ id }) => {
				const has = page.hasIt(id);
				const button = element('button', { type: 'button', title: nameOf(id), ariaLabel: `${nameOf(id)}: ${has ? w.has : w.notYet}` }, page.pictureOf(id, 52), element('i', { className: has ? 'has' : '' }, signOf(has ? 'check' : 'lacks'), element('span', { className: 'raw', textContent: has ? w.has : w.notYet })));
				button.dataset.id = id;
				button.setAttribute('aria-pressed', String(id === chosen));
				button.addEventListener('click', () => {
					const isOpen = root.classList.contains('dyeing');
					chosen = chosen === id && !isOpen ? null : id;
					showWorn();
					list.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus();
					if (isOpen) {
						page.dyes.close();
						void openColours(id).then(showTools);
					}
				});
				return element('li', {}, button);
			}),
			...(worn.length === 0 ? [element('li', { className: 'none', textContent: w.nothingWorn })] : [])
		);
		one.hidden = chosen === null;
		if (chosen === null) return;
		const id = chosen;
		const forms = page.formsOf(id);
		const colours = Object.values(worn.find((w) => w.id === id)!.dyes);
		one.replaceChildren(
			element('p', {}, element('b', { textContent: nameOf(id) }), ...colours.map((c) => element('small', { textContent: page.dyeName(c)?.[0] ?? '…' })), ...(coversOf(id) || !wardrobe ? [] : [element('small', { textContent: w.noModel })])),
			...(forms.length > 1 ? [element('div', { className: 'swatches', ariaLabel: w.forms }, ...forms.map((form) => {
				const button = element('button', { type: 'button', title: nameOf(form), ariaLabel: nameOf(form) }, page.pictureOf(form, 48));
				button.dataset.id = form;
				button.setAttribute('aria-current', String(form === id));
				button.addEventListener('click', () => {
					if (form === id) return;
					chosen = last = form;
					change(worn.map((w) => (w.id === id ? { id: form, dyes: {} } : w)));
				});
				return button;
			}))] : []),
			element('div', { className: 'line' },
				signed(buttonFor('', 'small', () => page.whole(id)), 'more', w.widen),
				...(placesOf(id).length > 0 && !stage.hidden ? [signed(buttonFor('', 'small', () => void openColours(id).then(showTools)), 'dye', w.dyeing)] : []),
				signed(buttonFor('', 'small', () => change(takeOff(worn, id))), 'close', w.takeOffIt))
		);
		// Beside the thing, as far as there is room for it.
		const at = list.querySelector<HTMLElement>(`[data-id="${id}"]`)!.offsetTop;
		one.style.top = `${Math.max(0, Math.min(at, one.parentElement!.clientHeight - one.offsetHeight))}px`;
	}
	// It lies beside the figure, and goes as soon as one turns to that.
	stage.addEventListener('pointerdown', () => {
		if (chosen === null) return;
		chosen = null;
		showWorn();
	});
	const tabs = find(side, 'outfits');
	const foot = find(side, 'foot');
	let isOpen = false;
	function showFoot() {
		const board = here();
		const lacking = worn.filter(({ id }) => !page.hasIt(id)).map(({ id }) => ({ id, times: 1 }));
		const needs = missingShown(page, lacking, [...new Set(worn.flatMap((one) => Object.values(one.dyes)))], lacking.length > 0 ? fill(w.missingN, { n: lacking.length }) : w.dyesUsed);
		if (needs) {
			needs.open = isOpen;
			needs.addEventListener('toggle', () => (isOpen = needs.open));
		}
		const share = signed(buttonFor('', 'small', () => {
			const address = `${location.origin}${location.pathname}${HASH}${writeLook({ ...view, things: toThings(worn) })}`;
			void (navigator.clipboard?.writeText(address) ?? Promise.reject(new Error('none'))).then(() => page.tell(w.copied), () => prompt(w.share, address));
		}), 'share', w.share);
		const name = board && element('input', { value: board.name, maxLength: MAX_NAME, ariaLabel: w.nameOfOutfit, autocomplete: 'off' });
		name?.addEventListener('change', () => write(() => store.change(board!.key, rename(name.value))));
		name?.addEventListener('keydown', (event) => event.key === 'Enter' && !event.isComposing && name.blur());
		// A new line under the hands of who writes in it would take their words away.
		if (foot.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement) return;
		const end = !board
			? []
			: removing
				? [element('p', { className: 'sure' }, w.sure, buttonFor(w.yes, 'small', () => { removing = false; past = []; write(() => store.remove(board.key)); }), buttonFor(w.no, 'small', () => { removing = false; showFoot(); }))]
				: [removal()];
		foot.replaceChildren(
			...(needs ? [needs] : []),
			element('div', { className: 'line' }, ...(name ? [name, savedShown()] : []), ...(guest ? [buttonFor(w.keepIt, 'wide', () => { create(worn); history.replaceState(null, '', location.pathname + location.search); showAll(); })] : []), ...(worn.length > 0 ? [share] : []), ...end)
		);
	}
	const savedShown = () => element('small', { className: 'saved', title: writing > 0 ? '' : w.saved }, ...(writing > 0 ? ['…'] : [signOf('check'), element('span', { className: 'raw', textContent: w.saved })]));
	const removal = () => signed(buttonFor('', 'small', () => { removing = true; showFoot(); }), 'bin', w.removeOutfit);
	const toggle = buttonFor('', 'fold', () => fold(!left.folded));
	const folded = element('div', { className: 'tabs' });
	side.prepend(toggle, folded);
	function fold(to: boolean) {
		left.folded = to;
		keep();
		if (to) page.dyes.close();
		showAll();
		toggle.focus();
	}
	const tabsShown = (className: string) => [
		...outfits.map((board) => {
			const button = buttonFor(board.name, className, () => (board.key === left.here && !guest ? left.folded && fold(false) : go(board.key)));
			button.setAttribute('aria-pressed', String(!guest && board.key === left.here));
			return button;
		}),
		...(guest ? [element('button', { type: 'button', className, textContent: w.shared, ariaPressed: 'true' })] : [])
	];
	function showAll() {
		for (const button of root.querySelectorAll('[data-make]')) button.setAttribute('aria-pressed', String(left.making));
		root.classList.toggle('making', left.making);
		root.classList.toggle('folded', left.making && left.folded);
		side.hidden = !left.making;
		fit.hidden = left.folded;
		folded.hidden = !left.folded;
		if (left.making) {
			toggle.textContent = left.folded ? '‹' : '›';
			toggle.ariaLabel = left.folded ? w.unfoldOutfits : w.foldOutfits;
			toggle.setAttribute('aria-expanded', String(!left.folded));
			const more = buttonFor('+', 'more', () => { [past, chosen] = [[], null]; page.dyes.close(); create([]); showAll(); });
			more.ariaLabel = w.newOutfit;
			if (left.folded) folded.replaceChildren(...worn.slice(0, narrow.matches ? 3 : 6).map(({ id }) => page.pictureOf(id, 40)), ...tabsShown('tab'));
			else tabs.replaceChildren(...tabsShown(''), more);
			find(place, 'flat').replaceChildren(...worn.map(({ id }) => page.pictureOf(id, 88)));
			showWorn();
			showFoot();
			showTools();
			if (!stage.hidden && wardrobe) place.dispatchEvent(new CustomEvent('model-wear', { detail: things() }));
		}
		page.repaint();
		turn();
	}

	// ——— The beginning ———

	const start = await store.all();
	/** It is a large answer, so it waits until somebody tries something on. */
	let loading: Promise<void> | null = null;
	const load = () =>
		(loading ??= Promise.all([
			fetch(place.dataset.models!, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then((answer) => (answer.ok ? (answer.json() as Promise<Wardrobe>) : null)).catch(() => null),
			loadPieces()
		]).then(([clothes, index]) => {
			[wardrobe, pieces] = [clothes, index];
			if (!clothes) {
				loading = null;
				find(place, 'status').textContent = place.dataset.failed!;
				return;
			}
			worn = wornOf(worn, coversOf);
			showAll();
		}));
	const make = (on: boolean) => {
		left.making = on;
		if (on) {
			page.shut();
			void load();
		} else page.dyes.close();
		keep();
		showAll();
	};
	for (const button of root.querySelectorAll('[data-make]'))
		button.addEventListener('click', () => {
			left.folded = narrow.matches && !left.making && worn.length > 0;
			make(!left.making);
			root.querySelector<HTMLDialogElement>('dialog[open]')?.close();
		});
	const named = whenLetGo(() => {
		if (!left.making) return;
		showWorn();
		showFoot();
	});
	page.onMarks(named);
	store.watch(() => void store.all().then(take, () => {}));
	/** What an address says is worn. */
	function read() {
		if (!location.hash.startsWith(HASH)) return;
		let look: Look | null = null;
		try {
			look = readLook(decodeURIComponent(location.hash.slice(HASH.length)));
		} catch {
			// Not written by this site.
		}
		if (!look) return page.tell(w.badLook);
		[guest, past, chosen] = [true, [], null];
		worn = wornOf(ofLook(look), coversOf);
		const { turn: to, lift, near } = look;
		view = { turn: to, lift, near };
		left.folded = false;
		make(true);
	}
	addEventListener('hashchange', read);
	take(start);
	read();
	if (!guest && new URLSearchParams(location.search).has('fit')) {
		left.folded = false;
		make(true);
	} else if (left.making) void load();

	return {
		making: () => left.making,
		countOn: (ids, to) => (left.making && worn.some((one) => ids.includes(one.id) && (to === undefined || (one.dyes.item ?? null) === to)) ? 1 : 0),
		isElsewhere: () => false,
		named,
		put(id, to = null, dyeing?: Dyeing) {
			void load().then(() => {
				last = id;
				chosen = page.formsOf(id).length > 1 ? id : null;
				const after = worn.some((one) => one.id === id) ? worn : putOn(worn, id, coversOf);
				const off = worn.filter((one) => !after.some((a) => a.id === one.id));
				change(dyeing ? dyed(after, id, dyeing.place, to) : after);
				if (off.length > 0) page.tell(w.tookOff + off.map((one) => nameOf(one.id)).join('・'));
			});
		},
		takeOff: (ids) => change(worn.filter((one) => !ids.includes(one.id))),
		turn
	};
}
