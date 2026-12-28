import type { PieceIndex } from '../lib/contracts/pieces.ts';
import type { NameIndex } from '../lib/contracts/names.ts';
import { searchKey } from '../lib/contracts/search-key.ts';
import * as model from '../lib/boards/model.ts';
import type { Board, Change, Mode, Piece } from '../lib/boards/model.ts';
import { messagesOf } from '../lib/messages-records.ts';
import { keyOf, type RecordRef } from '../lib/records/model.ts';
import { thingsOf, type Things } from '../lib/records/overview.ts';
import { newKey, problemOf, type Boards } from './boards.ts';
import { byName, fillCategories } from './choices.ts';
import { loadNames } from './names.ts';
import { element, find, languageMark, nameIn, say, shownIn, wordsOf } from './page.ts';
import { connectPaged } from './paged.ts';
import { loadPieces } from './pieces.ts';

const refOf = (id: string): RecordRef => ({ type: 'item', id });

/** For the part of the page that shows the open board on a figure. */
export type Studio = {
	current(): Board | null;
	onDraw(part: () => void): void;
	/** Saves a new board and opens it. */
	keep(board: Board): Promise<boolean>;
};

/** The page of the boards: one of them is open, with everything that can be done to it. Every step is saved at once. */
export function connectStudio(root: HTMLElement, shared: Boards): Studio {
	const { m, store, boards, show, onShow, own } = shared;
	const r = messagesOf(document);
	const language = document.documentElement.lang;
	const ways = JSON.parse(root.dataset.ways!) as Record<string, string>;
	const chooser = find<HTMLSelectElement>(root, 'board');
	const place = find(root, 'open');
	const title = find(root, 'title');
	const status = find(root, 'status');
	const undo = find<HTMLButtonElement>(root, 'undo');
	const sections = find(root, 'sections');

	let names: NameIndex | null = null;
	let things: Things | null = null;
	/** The parts of an outfit in the order of the game data. */
	let parts: number[] = [];
	let pieces: PieceIndex | null = null;
	/** The key of the open board. At first the one that was changed last. */
	let open: string | null = [...boards()].sort((a, b) => (a.changed < b.changed ? 1 : -1))[0]?.key ?? null;
	let back: (() => Promise<Board[]>) | null = null;
	const others: (() => void)[] = [];

	const current = () => boards().find((b) => b.key === open) ?? null;
	const nameOf = (id: string) => nameIn(r, things, refOf(id)).textContent!;
	const thingOf = (id: string) => things?.get(keyOf(refOf(id)));
	const linkTo = (id: string, words: Node | string = nameIn(r, things, refOf(id))) => {
		const thing = thingOf(id);
		return !things || (thing && !thing.withheld) ? element('a', { href: root.dataset.item! + id }, words) : element('span', {}, words);
	};

	/** `undone`: how to take the step back. */
	async function write(task: () => Promise<Board[]>, words: string, undone: (() => Promise<Board[]>) | null = null): Promise<boolean> {
		try {
			const after = await task();
			back = undone;
			undo.hidden = !undone;
			show(after);
			say(status, words);
			return true;
		} catch (error) {
			show(await store.all().catch(() => boards()));
			say(status, m.problem[problemOf(error)]);
			return false;
		}
	}
	const step = (change: Change, words = m.saved, undone: (() => Promise<Board[]>) | null = null) => {
		const key = open!;
		return write(() => store.change(key, change), words, undone);
	};
	undo.addEventListener('click', async () => {
		const task = back;
		if (task && (await write(task, m.undone))) title.focus();
	});

	// ——— One thing on the board ———
	type Row = { node: HTMLElement; show(piece: Piece, board: Board, beside: Piece[]): void };
	const rows = new Map<string, Row>();
	function rowOf(key: string): Row {
		let piece: Piece;
		let beside: Piece[] = [];
		const name = element('span');
		const noted = element('span', { className: 'own' });
		const said = element('div');
		const button = (words: string, act: () => void) => {
			const made = element('button', { type: 'button' }, words);
			made.addEventListener('click', act);
			return made;
		};
		const move = async (by: -1 | 1) => {
			const at = beside.findIndex((p) => p.key === key);
			const total = beside.length;
			const to = Math.min(Math.max(at + by, 0), total - 1);
			await step(model.move(key, beside[to]?.key), m.moved(nameOf(piece.id), to + 1, total));
		};
		const up = button(m.up, () => void move(-1));
		const down = button(m.down, () => void move(1));
		const off = button(m.remove, async () => {
			const [board, taken] = [current()!, piece];
			const at = board.pieces.findIndex((p) => p.key === key);
			const next = beside[beside.findIndex((p) => p.key === key) + 1]?.key;
			if (!(await step(model.remove(key), m.removed(nameOf(taken.id)), () => store.change(board.key, model.putBack(taken, at))))) return;
			// The button is gone. The one of the next thing takes its place.
			(rows.get(next ?? '')?.node.querySelector<HTMLElement>('[data-part="remove"]') ?? undo).focus();
		});
		off.dataset.part = 'remove';
		const more = element('details', {}, element('summary'));
		const fields = element('div');
		more.append(fields);
		more.addEventListener('toggle', async () => {
			if (!more.open) return;
			if (!pieces) {
				fields.replaceChildren(element('p', {}, m.loading));
				await needPieces();
			}
			if (more.open) fill();
		});

		let count = 0;
		const field = <K extends 'select' | 'textarea'>(kind: K, words: string) => {
			const made = element(kind, { id: `piece-${key}-${count++}` } as Partial<HTMLElementTagNameMap[K]>);
			return { made, parts: [element('label', { htmlFor: made.id }, words), made] };
		};
		/** Made when they are opened: most boards are only looked at. */
		function fill() {
			count = 0;
			const board = current()!;
			const form = element('form', { className: 'search', autocomplete: 'off', ariaLabel: nameOf(piece.id) });
			if (board.mode === 'decoration' && board.groups.length > 0) {
				const { made, parts } = field('select', m.group);
				made.append(...[null, ...board.groups].map((g) => element('option', { value: g?.key ?? '', selected: (piece.group ?? '') === (g?.key ?? '') }, g?.name ?? m.noGroup)));
				made.addEventListener('change', () => void step(model.setGroup(key, made.value || null)));
				form.append(...parts);
			}
			const dyed = pieces?.items[piece.id]?.dyed ?? [];
			for (const [at, any] of dyed) {
				const { made, parts } = field('select', wordsOfPlace(at));
				const ids = [...new Set(any.flatMap((i) => pieces!.dyes[i]!))].filter((id) => thingOf(id));
				const chosen = piece.colours?.[at];
				if (chosen && !ids.includes(chosen)) ids.push(chosen);
				made.append(
					element('option', { value: '' }, m.asItComes),
					...byName(ids.map(refOf), things).map(({ id }) => {
						const word = thingOf(id)?.name;
						return element('option', { value: id, selected: id === chosen, ...(word && { lang: word.language }) }, nameOf(id));
					})
				);
				made.addEventListener('change', () => void step(model.setColour(key, at, made.value || null)));
				form.append(...parts);
			}
			form.append(element('p', { className: 'note' }, !pieces ? m.noPieces : dyed.length > 0 ? m.dyesNote : m.noDyes));
			const { made: note, parts } = field('textarea', m.note);
			note.value = piece.note ?? '';
			note.rows = 3;
			form.append(...parts, element('button', { type: 'submit' }, m.saveNote));
			form.addEventListener('submit', (event) => {
				event.preventDefault();
				void step(model.setPieceNote(key, note.value));
			});
			fields.replaceChildren(form);
		}

		const picture = element('div', { className: 'picture', ariaHidden: 'true' }, m.picture);
		const node = element('li', {}, picture, element('div', {}, name, noted, said, element('div', { className: 'own' }, up, down, off), more));
		return {
			node,
			show(now, board, among) {
				piece = now;
				beside = among;
				const words = nameOf(now.id);
				name.replaceChildren(linkTo(now.id), ...shownIn(r, things, refOf(now.id)));
				noted.textContent = wordsOf(r, own?.records().find((o) => keyOf(o) === keyOf(refOf(now.id))));
				said.replaceChildren(...coloursOf(now), ...(now.note ? [element('p', { className: 'template' }, now.note)] : []));
				for (const [made, what] of [[up, m.up], [down, m.down], [off, m.remove]] as const) made.ariaLabel = m.of(what, words);
				more.firstElementChild!.replaceChildren(board.mode === 'outfit' ? m.changeOutfit : m.change, element('span', { className: 'raw' }, ` ${words}`));
			}
		};
	}
	const wordsOfPlace = (at: string) => (at === 'item' || at === 'accent' ? m.places[at] : m.part(at.slice('part-'.length)));
	/** The dyes that the reader has chosen, with a reason where the present data does not have that. */
	const coloursOf = (piece: Piece) =>
		Object.entries(piece.colours ?? {}).map(([at, dye]) => {
			const lists = pieces?.items[piece.id]?.dyed?.find(([p]) => p === at)?.[1];
			const fits = !pieces || lists?.some((i) => pieces!.dyes[i]!.includes(dye));
			return element('p', {}, `${wordsOfPlace(at)}: `, linkTo(dye), ...shownIn(r, things, refOf(dye)), ...(fits ? [] : [' ', element('span', { className: 'unknown' }, m.notFitting)]));
		});
	async function needPieces() {
		pieces = await loadPieces();
		if (pieces) draw();
	}

	// ——— The board ———
	const partOf = (id: string) => thingOf(id)?.categories.find((c) => parts.includes(c)) ?? null;
	const partName = (i: number) => {
		const category = names!.categories[i]!;
		return 'name' in category ? [element('span', { lang: category.language ?? names!.language }, category.name), ...languageMark(r, category.language)] : [r.namelessLabel];
	};
	function sectionsOf(board: Board): { title: (Node | string)[] | null; pieces: Piece[] }[] {
		if (board.mode === 'outfit') return model.inParts(board, parts, partOf).map((s) => ({ title: s.name === null ? [m.noPart] : partName(s.name), pieces: s.pieces }));
		return model.inGroups(board).map((s) => ({ title: s.name === null ? (board.groups.length > 0 ? [m.noGroup] : null) : [s.name], pieces: s.pieces }));
	}
	function draw() {
		const all = model.byName(boards(), language);
		if (!current()) open = all[0]?.key ?? null;
		const board = current();
		find(root, 'kept').textContent = m.kept(all.length);
		find(root, 'chooser').hidden = all.length === 0;
		chooser.replaceChildren(...all.map((b) => element('option', { value: b.key, selected: b.key === open }, b.name)));
		place.hidden = !board;
		for (const part of others) part();
		if (!board) return;
		const active = document.activeElement as HTMLElement | null;
		title.textContent = board.name;
		const gone = things ? board.pieces.filter((p) => !thingOf(p.id)).length : 0;
		find(root, 'facts').replaceChildren(
			...[`${m.modes[board.mode]} – ${m.pieces(board.pieces.length)}`, ...(gone > 0 ? [m.gone(gone)] : []), ...(board.pieces.length === 0 ? [m.empty] : [])].map((words) => element('li', {}, words))
		);
		find(root, 'board-note').textContent = board.note ?? '';
		for (const key of rows.keys()) if (!board.pieces.some((p) => p.key === key)) rows.delete(key);
		sections.replaceChildren(
			...sectionsOf(board).flatMap(({ title, pieces }, i) => {
				const list = element(
					'ul',
					{ className: 'board' },
					...pieces.map((piece) => {
						const row = rows.get(piece.key) ?? rowOf(piece.key);
						rows.set(piece.key, row);
						row.show(piece, board, pieces);
						return row.node;
					})
				);
				if (!title) return [list];
				const heading = element('h3', { id: `section-${i}` }, ...title, ` (${pieces.length})`);
				list.setAttribute('aria-labelledby', heading.id);
				return [heading, list];
			})
		);
		drawSettings(board);
		drawWays(board);
		drawInto(board);
		found.show(result, false);
		// What was moved is the same as before, and so is the place of the keyboard.
		if (active?.isConnected && active !== document.activeElement) active.focus();
	}
	chooser.addEventListener('change', () => {
		open = chooser.value;
		back = null;
		undo.hidden = true;
		find<HTMLDetailsElement>(root, 'settings').open = false;
		draw();
		say(status, '');
	});

	/** Saves a new board and opens it. If that fails, the one before stays open. */
	async function opened(board: Board): Promise<boolean> {
		const before = open;
		open = board.key;
		const made = await write(() => store.create(board), m.made(board.name));
		if (made) title.focus();
		else {
			open = before;
			draw();
		}
		return made;
	}
	const create = find<HTMLFormElement>(root, 'create');
	const first = find<HTMLInputElement>(root, 'create-name');
	create.addEventListener('submit', async (event) => {
		event.preventDefault();
		const name = model.cleanName(first.value);
		const said = find(root, 'create-status');
		if (!name) {
			say(said, m.noName);
			return first.focus();
		}
		const board = model.newBoard(newKey(), name, find<HTMLSelectElement>(root, 'create-mode').value as Mode, new Date().toISOString());
		if (await opened(board)) {
			first.value = '';
			say(said, '');
			(find(root, 'new') as HTMLDetailsElement).open = false;
		} else say(said, status.textContent!);
	});

	// ——— What the board itself is ———
	const settings = find<HTMLDetailsElement>(root, 'settings');
	const rename = find<HTMLInputElement>(root, 'name');
	const mode = find<HTMLSelectElement>(root, 'mode');
	const note = find<HTMLTextAreaElement>(root, 'note');
	const groups = find(root, 'groups');
	/** What the fields were last filled with: what somebody is writing stays when something else changes. */
	let filled: { key: string; name: string; note: string } | null = null;
	function drawSettings(board: Board) {
		const now = { key: board.key, name: board.name, note: board.note ?? '' };
		if (filled?.key !== now.key || filled.name !== now.name) rename.value = now.name;
		if (filled?.key !== now.key || filled.note !== now.note) note.value = now.note;
		filled = now;
		mode.value = board.mode;
		find(root, 'grouping').hidden = board.mode !== 'decoration';
		groups.replaceChildren(...board.groups.map((group) => groupRow(group, board)));
	}
	const groupRows = new Map<string, { node: HTMLElement; words: HTMLElement; buttons: [HTMLButtonElement, string][] }>();
	function groupRow({ key, name }: model.Group, board: Board): HTMLElement {
		let row = groupRows.get(key);
		if (!row) {
			const button = (words: string, act: () => void) => {
				const made = element('button', { type: 'button' }, words);
				made.addEventListener('click', act);
				return [made, words] as [HTMLButtonElement, string];
			};
			const move = (by: -1 | 1) => {
				const all = current()!.groups;
				const to = Math.min(Math.max(all.findIndex((g) => g.key === key) + by, 0), all.length - 1);
				void step(model.moveGroup(key, all[to]!.key), m.moved(all.find((g) => g.key === key)!.name, to + 1, all.length));
			};
			const buttons = [
				button(m.up, () => move(-1)),
				button(m.down, () => move(1)),
				button(m.removeGroup, async () => {
					const before = current()!;
					const taken = before.groups.find((g) => g.key === key)!;
					const [at, inside] = [before.groups.indexOf(taken), before.pieces.filter((p) => p.group === key).map((p) => p.key)];
					const again: Change = (b) =>
						b.groups.some((g) => g.key === key)
							? b
							: { ...b, groups: [...b.groups.slice(0, at), taken, ...b.groups.slice(at)], pieces: b.pieces.map((p) => (inside.includes(p.key) && !p.group ? { ...p, group: key } : p)) };
					if (await step(model.removeGroup(key), m.groupRemoved(taken.name), () => store.change(before.key, again))) undo.focus();
				})
			];
			const words = element('span');
			row = { node: element('li', { className: 'own' }, words, ...buttons.map(([b]) => b)), words, buttons };
			groupRows.set(key, row);
		}
		row.words.textContent = `${name} (${board.pieces.filter((p) => p.group === key).length})`;
		for (const [made, words] of row.buttons) made.ariaLabel = m.of(words, name);
		return row.node;
	}
	find(root, 'rename').addEventListener('submit', (event) => {
		event.preventDefault();
		if (model.cleanName(rename.value)) return void step(model.rename(rename.value));
		say(status, m.noName);
		rename.focus();
	});
	mode.addEventListener('change', () => void step(model.setMode(mode.value as Mode)));
	find(root, 'note-form').addEventListener('submit', (event) => {
		event.preventDefault();
		void step(model.setNote(note.value));
	});
	const groupName = find<HTMLInputElement>(root, 'group-name');
	find(root, 'group-form').addEventListener('submit', async (event) => {
		event.preventDefault();
		const name = model.cleanName(groupName.value);
		if (!name) say(status, m.noName);
		else if (await step(model.addGroup(newKey(), name), m.groupAdded(name))) groupName.value = '';
		groupName.focus();
	});
	find(root, 'copy').addEventListener('click', async () => {
		if (await opened(model.copyOf(current()!, newKey(), m.copyName(current()!.name), new Date().toISOString()))) settings.open = false;
	});
	find(root, 'delete').addEventListener('click', async () => {
		const board = current()!;
		const again = async () => {
			const after = await store.create(board);
			open = board.key;
			return after;
		};
		if (!(await write(() => store.remove(board.key), m.deleted(board.name), again))) return;
		settings.open = false;
		undo.focus();
	});

	// ——— How to get the things ———
	const waysPart = find<HTMLDetailsElement>(root, 'ways');
	function drawWays(board: Board) {
		if (!waysPart.open || !pieces) return;
		const rows = byName([...new Set(board.pieces.map((p) => p.id))].map(refOf), things).map(({ id }) => {
			const about = pieces!.items[id];
			const said = about?.ways.length ? about.ways.map((i) => ways[pieces!.methods[i]!]).join(' / ') : m.noWay;
			const recipe = about?.recipe && things?.get(`recipe:${about.recipe}`);
			return element(
				'li',
				{},
				linkTo(id),
				...shownIn(r, things, refOf(id)),
				...(about ? [element('p', {}, said)] : []),
				...(recipe && !recipe.withheld ? [element('p', { className: 'links' }, element('a', { href: root.dataset.recipe! + about!.recipe }, m.recipe, element('span', { className: 'raw' }, ` ${nameOf(id)}`)))] : [])
			);
		});
		find(root, 'way-list').replaceChildren(...rows);
	}
	waysPart.addEventListener('toggle', async () => {
		if (!waysPart.open) return;
		const said = find(root, 'ways-status');
		if (!pieces) {
			say(said, m.loading);
			await needPieces();
		}
		say(said, pieces ? '' : m.noPieces);
		if (current()) drawWays(current()!);
	});

	// ——— Putting things on it ———
	const search = find<HTMLFormElement>(root, 'search');
	const wanted = find<HTMLInputElement>(root, 'search-text');
	const category = find<HTMLSelectElement>(root, 'search-category');
	const into = find<HTMLSelectElement>(root, 'into');
	let result: RecordRef[] = [];
	const found = connectPaged<RecordRef>(find(root, 'found-rows'), r, m.found, ({ id }) => {
		const times = current()?.pieces.filter((p) => p.id === id).length ?? 0;
		const put = element('button', { type: 'button', ariaLabel: m.of(m.put, nameOf(id)) }, m.put);
		put.id = `put-${id}`;
		put.addEventListener('click', async () => {
			const n = (current()?.pieces.filter((p) => p.id === id).length ?? 0) + 1;
			await step(model.add(newKey(), id, into.value || undefined), m.added(nameOf(id), n));
			document.getElementById(`put-${id}`)?.focus();
		});
		return element('li', {}, linkTo(id), ...shownIn(r, things, refOf(id)), element('span', { className: 'own' }, ...(times > 0 ? [element('span', {}, m.times(times))] : []), put));
	});
	function drawInto(board: Board) {
		const chosen = into.value;
		find(root, 'into-field').hidden = board.mode !== 'decoration' || board.groups.length === 0;
		into.replaceChildren(...[null, ...(board.mode === 'decoration' ? board.groups : [])].map((g) => element('option', { value: g?.key ?? '', selected: g?.key === chosen }, g?.name ?? m.noGroup)));
	}
	search.addEventListener('submit', (event) => {
		event.preventDefault();
		if (!things) return;
		const text = searchKey(wanted.value);
		const chosen = category.value === '' ? null : Number(category.value);
		const fits = [...things.values()].filter(
			(t) => t.ref.type === 'item' && !t.withheld && (chosen === null || t.categories.includes(chosen)) && (!text || (t.name && searchKey(t.name.text).includes(text)))
		);
		result = byName(fits.map((t) => t.ref), things);
		find(root, 'found-things').hidden = false;
		found.show(result, true);
		found.found.focus();
	});

	onShow(draw);
	own?.onShow(() => draw());
	// The same request for every reader, whether or not there is a board.
	void loadNames().then((index) => {
		names = index;
		things = index && thingsOf(index);
		parts = index?.categories.flatMap((c, i) => (c.kind === 'clothing_part' ? i : [])) ?? [];
		fillCategories(category, index, r);
		find<HTMLButtonElement>(root, 'find').disabled = !index;
		say(find(root, 'names'), index ? '' : m.noNames);
		draw();
	});
	return { current, onDraw: (part) => void others.push(part), keep: opened };
}
