import { add, byName, cleanName, newBoard, remove, type Mode } from '../lib/boards/model.ts';
import { newKey, problemOf, type Boards } from './boards.ts';
import { element, find, say } from './page.ts';

/** On the page of an item: on which boards it is, and putting it on one. */
export function connectBoardPanel(root: HTMLElement, { m, store, boards, show, onShow }: Boards) {
	const id = root.dataset.id!;
	const status = find(root, 'status');
	const list = find(root, 'boards');
	const form = find<HTMLFormElement>(root, 'form');
	const name = find<HTMLInputElement>(root, 'name');
	const mode = find<HTMLSelectElement>(root, 'mode');
	const write = async (task: Promise<Parameters<typeof show>[0]>, words: string) => {
		try {
			show(await task);
			say(status, words);
			return true;
		} catch (error) {
			show(await store.all().catch(() => boards()));
			say(status, m.problem[problemOf(error)]);
			return false;
		}
	};
	const rows = new Map<string, { row: HTMLElement; put: HTMLButtonElement; off: HTMLButtonElement; words: HTMLElement }>();
	const rowOf = (key: string) => {
		const put = element('button', { type: 'button' }, m.put);
		const off = element('button', { type: 'button' }, m.remove);
		put.addEventListener('click', () => void write(store.change(key, add(newKey(), id)), m.saved));
		off.addEventListener('click', () => {
			const last = boards().find((b) => b.key === key)?.pieces.findLast((p) => p.id === id);
			if (last) void write(store.change(key, remove(last.key)), m.saved).then(() => off.hidden && put.focus());
		});
		const words = element('span');
		return { row: element('li', { className: 'own' }, words, put, off), put, off, words };
	};
	onShow((all) => {
		const with_ = all.filter((b) => b.pieces.some((p) => p.id === id)).length;
		find(root, 'summary').textContent = `: ${with_ === 0 ? m.panel.none : m.panel.on(with_)}`;
		for (const key of rows.keys()) if (!all.some((b) => b.key === key)) rows.delete(key);
		const active = document.activeElement as HTMLElement | null;
		list.replaceChildren(
			...byName(all, document.documentElement.lang).map((board) => {
				const made = rows.get(board.key) ?? rowOf(board.key);
				rows.set(board.key, made);
				const times = board.pieces.filter((p) => p.id === id).length;
				made.words.textContent = `${board.name}${times > 0 ? ` – ${m.times(times)}` : ''}`;
				made.put.ariaLabel = m.of(m.put, board.name);
				made.off.ariaLabel = m.of(m.remove, board.name);
				made.off.hidden = times === 0;
				return made.row;
			})
		);
		if (active?.isConnected && active !== document.activeElement) active.focus();
	});
	form.addEventListener('submit', async (event) => {
		event.preventDefault();
		const wanted = cleanName(name.value);
		if (!wanted) {
			say(status, m.noName);
			return name.focus();
		}
		const board = add(newKey(), id)(newBoard(newKey(), wanted, mode.value as Mode, new Date().toISOString()));
		if (await write(store.create(board), m.made(wanted))) name.value = '';
	});
}
