import type { NameIndex } from '../lib/contracts/names.ts';
import type { PieceIndex } from '../lib/contracts/pieces.ts';
import { cleanName, newBoard, type Board } from '../lib/boards/model.ts';
import { dress, dyed, ofBoard, ofLook, putOn, takeOff, toThings, wornOf, type Worn, rankOf } from '../lib/boards/outfit.ts';
import { fashionMessagesOf } from '../lib/messages-fashion.ts';
import { messagesOf } from '../lib/messages-records.ts';
import { readLook, START_PERSON, writeLook, type Look, type Wardrobe } from '../lib/models/scene.ts';
import { keyOf, type RecordRef } from '../lib/records/model.ts';
import { thingsOf, type Thing, type Things } from '../lib/records/overview.ts';
import { newKey, problemOf, type Boards } from './boards.ts';
import { byName } from './choices.ts';
import { loadNames } from './names.ts';
import { element, find, nameIn, say, shownIn } from './page.ts';
import { loadPieces } from './pieces.ts';
import { roomForMark } from './test-mark.ts';
import { searchKey } from '../lib/contracts/search-key.ts';
import { tell } from './told.ts';
import { openViewer } from './viewer.ts';

const HASH = '#look=';
const refOf = (id: string): RecordRef => ({ type: 'item', id });
/** On a slow or counted line, and on a weak device, the figure comes only when the reader asks for it. */
function isEasy(): boolean {
	const { connection, deviceMemory } = navigator as { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
	return !connection?.saveData && !/2g|3g/.test(connection?.effectiveType ?? '') && (deviceMemory ?? 8) >= 4;
}
/** The first colors of a strip that stand for something. The rest of it are marks of the game files. */
function paint(picture: HTMLImageElement) {
	const canvas = element('canvas', { width: 16, height: 1 });
	const place = canvas.getContext('2d')!;
	place.drawImage(picture, 0, 0, 16, 1);
	const { data } = place.getImageData(0, 0, 16, 1);
	const colors = Array.from({ length: 16 }, (_, i) => [...data.slice(i * 4, i * 4 + 3)]).filter((c) => c.some((v) => v > 0) && !(c[2] === 255 && c[1]! % 255 === 0 && c[0]! < 255));
	const few = [...new Set(colors.map((c) => `rgb(${c.map((v) => Math.min(255, Math.round(v * 1.35))).join()})`))].slice(0, 6);
	if (few.length === 0) return;
	// Sharp edges between them.
	const stops = few.map((c, i) => `${c} ${(i * 100) / few.length}% ${((i + 1) * 100) / few.length}%`);
	picture.style.background = `linear-gradient(135deg, ${stops.join()})`;
	picture.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
}

/** The place for outfits. `shared` null: this browser keeps nothing. What is worn stands in the address, behind the #, which no browser sends. */
export function connectFashion(place: HTMLElement, shared: Boards | null) {
	const f = fashionMessagesOf(document);
	const r = messagesOf(document);
	const ways = JSON.parse(place.dataset.ways!) as Record<string, string>;
	const status = find(place, 'status');
	const tray = find(place, 'tray');
	const list = find(place, 'things');
	const wanted = find<HTMLInputElement>(place, 'find');
	const undo = find<HTMLButtonElement>(place, 'undo');
	const chosenPlace = find(place, 'chosen');
	const open = find<HTMLButtonElement>(place, 'open');
	const [saving, sharing] = [find<HTMLDialogElement>(place, 'saving'), find<HTMLDialogElement>(place, 'sharing')];

	let names: NameIndex | null = null;
	let things: Things | null = null;
	let pieces: PieceIndex | null = null;
	let wardrobe: Wardrobe | null = null;
	let worn: Worn[] = [];
	const before: Worn[][] = [];
	/** From which side, and in which pose. */
	let view: Omit<Look, 'things'> = START_PERSON;
	let chosen: string | null = null;
	/** A part of the outfit by its number in the list of categories. */
	let part: number | 'worn' | 'figure' | 'other' = 'worn';
	/** The saved outfit that is open, and what of it was worn then. */
	let opened: { key: string; ids: string[] } | null = null;

	const nameOf = (id: string) => nameIn(r, things, refOf(id));
	const coversOf = (id: string) => (wardrobe && Object.hasOwn(wardrobe.models, id) ? wardrobe.models[id]!.covers : null);
	const isWorn = (id: string) => worn.some((w) => w.id === id);
	const button = (act: () => void, set: Partial<HTMLButtonElement>, ...inside: (Node | string)[]) => {
		const made = element('button', { type: 'button', ...set }, ...inside);
		made.addEventListener('click', act);
		return made;
	};
	const pictureOf = (id: string) => {
		const src = wardrobe?.pictures[id];
		return src ? [element('img', { src, alt: '', loading: 'lazy', width: 512, height: 512 })] : [];
	};

	// ——— What is worn ———
	const lookNow = (): Look => ({ ...view, things: toThings(worn) });
	let later = 0;
	const note = () => {
		clearTimeout(later);
		// Browsers allow only some changes of the address in a minute.
		later = window.setTimeout(() => history.replaceState(history.state, '', worn.length > 0 ? HASH + writeLook(lookNow()) : location.pathname + location.search), 400);
	};
	const inViewer = () => toThings(worn.filter((w) => coversOf(w.id)).map((w) => ({ ...w, dyes: Object.fromEntries(Object.entries(w.dyes).filter(([, dye]) => Object.hasOwn(wardrobe!.dyes, dye))) })));
	function draw() {
		undo.disabled = before.length === 0;
		find(place, 'flat').replaceChildren(...(worn.length > 0 ? worn.flatMap(({ id }) => (pictureOf(id).length > 0 ? pictureOf(id) : [nameOf(id)])) : [f.empty]));
		drawParts();
		for (const made of list.querySelectorAll<HTMLElement>('[data-id]')) made.ariaPressed = String(isWorn(made.dataset.id!));
		drawChosen();
		note();
		if (!find(place, 'stage').hidden) place.dispatchEvent(new CustomEvent('model-wear', { detail: inViewer() }));
	}
	function change(to: Worn[]) {
		before.push(worn);
		worn = to;
		draw();
	}
	function put(id: string) {
		chosen = id;
		const after = putOn(worn, id, coversOf);
		const off = worn.filter((w) => !after.some((a) => a.id === w.id));
		change(after);
		say(status, off.length > 0 ? f.instead(off.map((w) => nameOf(w.id).textContent).join(', ')) : '');
	}
	undo.addEventListener('click', () => {
		const last = before.pop();
		if (!last) return;
		worn = last;
		say(status, '');
		draw();
		drawThings();
		if (undo.disabled) find(place, 'save-open').focus();
	});

	// ——— What can be put on ———
	/** Parts of which something can be seen on the figure come first. */
	let clothes = new Map<number | 'other', Thing[]>();
	function sortClothes() {
		const parts = names!.categories.flatMap((c, i) => (c.kind === 'clothing_part' ? i : []));
		const all = byName([...things!.values()].filter((t) => t.ref.type === 'item' && !t.withheld).map((t) => t.ref), things).map((ref) => things!.get(keyOf(ref))!);
		// What can be seen on the figure comes first.
		const order = [...all.filter((t) => coversOf(t.ref.id)), ...all.filter((t) => !coversOf(t.ref.id))];
		for (const i of parts) clothes.set(i, order.filter((t) => t.categories.includes(i)));
		clothes.set('other', order.filter((t) => coversOf(t.ref.id) && !t.categories.some((c) => parts.includes(c))));
		const rank = new Map([...clothes].map(([key, some]) => [key, key === 'other' ? 99 : rankOf(some.flatMap((t) => (coversOf(t.ref.id) ? [coversOf(t.ref.id)!] : [])))]));
		clothes = new Map([...clothes].filter(([, some]) => some.length > 0).sort(([a], [b]) => rank.get(a)! - rank.get(b)!));
	}
	function drawParts() {
		const nameOfPart = (key: number | 'other') => {
			const category = key === 'other' ? null : names!.categories[key]!;
			return !category ? f.other : 'name' in category ? element('span', { lang: category.language ?? names!.language }, category.name) : r.namelessLabel;
		};
		const active = document.activeElement?.id;
		const row = find(place, 'parts');
		const at = row.scrollLeft;
		row.replaceChildren(
			...(['worn', ...(find(place, 'stage').hidden ? [] : (['figure'] as const)), ...clothes.keys()] as const).map((key) =>
				button(
					() => {
						part = key;
						wanted.value = '';
						drawThings();
						drawParts();
						find(place, 'choices').scrollTo({ top: 0 });
					},
					{ id: `part-${key}`, ariaPressed: String(part === key && !wanted.value) },
					key === 'worn' ? f.worn(worn.length) : key === 'figure' ? f.pose : nameOfPart(key)
				)
			)
		);
		row.scrollLeft = at;
		// The pressed one is always seen, with a bit of its neighbours.
		const pressed = row.querySelector<HTMLElement>('[aria-pressed="true"]');
		if (pressed) {
			const [own, all] = [pressed.getBoundingClientRect(), row.getBoundingClientRect()];
			if (own.left < all.left + 40) row.scrollLeft += own.left - all.left - 40;
			else if (own.right > all.right - 40) row.scrollLeft += own.right - all.right + 40;
		}
		if (active?.startsWith('part-')) document.getElementById(active)?.focus();
	}
	function drawThings() {
		const text = searchKey(wanted.value);
		const posing = part === 'figure' && !text;
		find(place, 'posing').hidden = !posing;
		list.hidden = posing;
		if (posing) return;
		const shown = text
			? [...new Set([...clothes.values()].flat())].filter((t) => t.name && searchKey(t.name.text).includes(text)).map((t) => t.ref.id)
			: part === 'worn'
				? worn.map((w) => w.id)
				: (clothes.get(part as number | 'other') ?? []).map((t) => t.ref.id);
		list.replaceChildren(
			...shown.map((id) => {
				const made = button(
					() => {
						// Pressed once it is put on, and then again it comes off.
						if (isWorn(id) && chosen === id) return change(takeOff(worn, id));
						if (!isWorn(id)) return put(id);
						chosen = id;
						draw();
					},
					{ ariaPressed: String(isWorn(id)) },
					...pictureOf(id),
					nameOf(id),
					...(coversOf(id) ? [] : [element('small', {}, f.flat)])
				);
				made.dataset.id = id;
				made.toggleAttribute('data-glows', Boolean(wardrobe?.models[id]?.glow));
				return element('li', {}, made);
			}),
			...(shown.length === 0 ? [element('li', {}, text ? f.nothing : f.empty)] : [])
		);
	}
	wanted.addEventListener('input', () => {
		drawThings();
		drawParts();
	});

	// ——— The one that was pressed last ———
	let waysOpen = false;
	const wordsOf = (at: string) => (at === 'item' ? f.color : at === 'accent' ? f.accent : f.part(at.slice('part-'.length)));
	function drawChosen() {
		chosenPlace.hidden = chosen === null;
		if (chosen === null) return chosenPlace.replaceChildren();
		const id = chosen;
		const now = worn.find((w) => w.id === id);
		const active = chosenPlace.contains(document.activeElement) ? document.activeElement!.id : '';
		const scrolled = new Map([...chosenPlace.querySelectorAll<HTMLElement>('.colors')].map((c) => [c.id, c.scrollLeft]));
		const about = pieces?.items[id];
		const colors = !now
			? []
			: (about?.dyed ?? []).flatMap(([at, any]) => {
					if (coversOf(id) && !wardrobe!.models[id]!.places.some((p) => p.place === at)) return [];
					const words = wordsOf(at);
					const ids = byName([...new Set(any.flatMap((i) => pieces!.dyes[i]!))].filter((dye) => things!.has(keyOf(refOf(dye)))).map(refOf), things).map((ref) => ref.id);
					const dye = (to: string | null, name: string, ...inside: (Node | string)[]) =>
						button(() => change(dyed(worn, id, at, to)), { id: `dye-${at}-${to ?? ''}`, title: name, ariaLabel: `${words}: ${name}`, className: inside[0] instanceof Element ? '' : 'plain', ariaPressed: String((now.dyes[at] ?? null) === to) }, ...inside);
					return [
						element(
							'div',
							{ className: 'colors', role: 'group', id: `colors-${at}`, ariaLabel: words, ...(ids.some((one) => wardrobe!.dyes[one]?.glow) && { ariaDescription: find(place, 'about-glow').textContent }) },
							dye(null, f.asItComes, f.asItComes),
							...ids.map((one) => {
								const glows = wardrobe!.dyes[one]?.glow;
								const name = glows ? `${nameOf(one).textContent} ✦` : nameOf(one).textContent!;
								const strip = wardrobe!.dyes[one]?.path;
								if (!strip) return dye(one, name, name);
								const picture = element('img', { alt: '', loading: 'lazy', width: 44, height: 44 });
								picture.addEventListener('load', () => paint(picture), { once: true });
								picture.src = strip;
								const made = dye(one, name, picture);
								made.toggleAttribute('data-glows', Boolean(glows));
								return made;
							})
						)
					];
				});
		const got = element('div', { hidden: !waysOpen, id: 'ways-of-chosen' });
		const more = button(
			() => {
				waysOpen = !waysOpen;
				got.hidden = !waysOpen;
				more.ariaExpanded = String(waysOpen);
			},
			{ id: 'chosen-ways', ariaExpanded: String(waysOpen) },
			f.ways
		);
		const recipe = about?.recipe && things?.get(`recipe:${about.recipe}`);
		got.append(
			element('p', {}, !pieces ? f.noWays : about?.ways.length ? about.ways.map((i) => ways[pieces!.methods[i]!]).join(' / ') : f.noWay),
			element(
				'p',
				{ className: 'links' },
				element('a', { href: place.dataset.item! + id }, f.page),
				...(recipe && !recipe.withheld ? [' ', element('a', { href: place.dataset.recipe! + about!.recipe }, f.recipe)] : [])
			)
		);
		chosenPlace.replaceChildren(
			element(
				'div',
				{ className: 'row' },
				element(
					'div',
					{},
					element('h2', {}, nameOf(id), ...shownIn(r, things, refOf(id))),
					...(coversOf(id) ? [] : [element('p', { className: 'note' }, f.flat)]),
					...Object.entries(now?.dyes ?? {}).map(([at, dye]) => element('p', { className: 'note' }, `${wordsOf(at)}: `, nameOf(dye)))
				),
				more,
				button(() => (now ? change(takeOff(worn, id)) : put(id)), { id: 'chosen-off' }, now ? f.takeOff : f.putOn)
			),
			got,
			...colors
		);
		for (const [key, left] of scrolled) document.getElementById(key)?.scrollTo({ left });
		if (active) document.getElementById(active)?.focus();
	}

	// ——— Keeping it ———
	const saved = find(place, 'saved');
	const name = find<HTMLInputElement>(place, 'name');
	const again = find<HTMLButtonElement>(place, 'save-again');
	const outfits = () => (shared?.boards() ?? []).filter((b) => b.mode === 'outfit').sort((a, b) => (a.changed < b.changed ? 1 : -1));
	const current = () => outfits().find((b) => b.key === opened?.key) ?? null;
	function drawSaved() {
		const now = current();
		again.hidden = !now;
		again.textContent = now ? f.saveAgain(now.name) : '';
		find(place, 'mine').replaceChildren(
			...outfits().map((board) => element('li', {}, button(() => wear(board), { ariaLabel: f.wear(board.name) }, `${board.name} (${f.things(board.pieces.length)})`))),
			...(outfits().length === 0 ? [element('li', {}, f.none)] : [])
		);
	}
	function wear(board: Board) {
		const now = wornOf(ofBoard(board), coversOf);
		opened = { key: board.key, ids: now.map((w) => w.id) };
		chosen = null;
		part = 'worn';
		change(now);
		drawThings();
		saving.close();
	}
	async function keep(task: () => Promise<Board[]>, key: string, words: string) {
		try {
			const all = await task();
			// Before the list is drawn, which offers to save into the open one again.
			opened = { key, ids: worn.map((w) => w.id) };
			shared!.show(all);
			say(saved, f.saved(words));
		} catch (error) {
			shared!.show(await shared!.store.all().catch(() => shared!.boards()));
			say(saved, shared!.m.problem[problemOf(error)]);
		}
	}
	find(place, 'save-open').addEventListener('click', () => {
		find(place, 'store').hidden = !shared;
		find(place, 'no-store').hidden = !!shared;
		name.value = f.newName(outfits().length + 1);
		say(saved, '');
		saving.showModal();
	});
	again.addEventListener('click', () => {
		const board = current()!;
		void keep(() => shared!.store.change(board.key, dress(worn, opened!.ids, newKey)), board.key, board.name);
	});
	find(place, 'save-new').addEventListener('submit', (event) => {
		event.preventDefault();
		const board = newBoard(newKey(), cleanName(name.value) || f.newName(outfits().length + 1), 'outfit', new Date().toISOString());
		void keep(() => shared!.store.create(dress(worn, [], newKey)(board)), board.key, board.name);
	});
	shared?.onShow(drawSaved);
	find(place, 'share').addEventListener('click', async () => {
		const field = find<HTMLInputElement>(place, 'address');
		field.value = `${location.origin}${location.pathname}${location.search}${HASH}${writeLook(lookNow())}`;
		sharing.showModal();
		field.select();
		const copied = await navigator.clipboard?.writeText(field.value).then(
			() => true,
			() => false
		);
		say(find(place, 'copied'), copied ? f.copied : '');
	});

	// ——— The beginning ———
	function show(asked: boolean) {
		open.disabled = true;
		tell(status, f.loading, true);
		openViewer(place, { wardrobe, look: { ...view, things: inViewer() }, turning: !asked });
	}
	open.addEventListener('click', () => show(true));
	place.addEventListener('model-look', () => (find(place, 'dark').hidden = find(place, 'stage').hidden));
	place.addEventListener('model-look', () => {
		if (!document.getElementById('part-figure')) drawParts();
		const look = readLook(place.dataset.look!);
		if (!look) return;
		const { turn, lift, near, person } = look;
		view = { turn, lift, near, ...(person && { person }) };
		note();
	});
	/** What the address names. */
	function read(): boolean {
		if (!location.hash.startsWith(HASH)) return false;
		let look: Look | null = null;
		try {
			look = readLook(decodeURIComponent(location.hash.slice(HASH.length)));
		} catch {
			// Not written by this site.
		}
		if (!look) {
			say(status, f.badAddress);
			return false;
		}
		const { things: named, person, ...from } = look;
		worn = wornOf(ofLook({ things: named }), coversOf);
		// What a later release does not have is left out.
		const known = wardrobe!.person;
		view = { ...from, ...(person && known.poses.some((p) => p.id === person.pose) && { person: { pose: person.pose, skin: known.skins.some((s) => s.id === person.skin) ? person.skin : null } }) };
		return true;
	}
	addEventListener('hashchange', () => {
		if (!wardrobe) return;
		before.push(worn);
		opened = null;
		if (!read()) return void before.pop();
		chosen = null;
		draw();
		drawThings();
	});
	tell(status, f.loading, true);
	void Promise.all([
		loadNames(),
		fetch(place.dataset.fashion!, { credentials: 'omit', referrerPolicy: 'no-referrer' })
			.then((answer) => (answer.ok ? (answer.json() as Promise<Wardrobe>) : null))
			.catch(() => null)
	]).then(([index, clothing]) => {
		if (!index || !clothing) return say(status, f.failed);
		[names, wardrobe, things] = [index, clothing, thingsOf(index)];
		status.textContent = '';
		sortClothes();
		read();
		// What there is most of, unless something is worn already.
		if (worn.length === 0) part = [...clothes].sort(([, a], [, b]) => b.length - a.length)[0]?.[0] ?? 'worn';
		tray.hidden = false;
		find(place, 'tools').hidden = false;
		open.hidden = false;
		draw();
		drawThings();
		if (isEasy()) show(false);
		roomForMark();
		// Only for the colors and the ways.
		void loadPieces().then((found) => {
			pieces = found;
			drawChosen();
		});
	});
}
