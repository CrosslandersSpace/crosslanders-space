import { keyOf, notesOf, type Change, type Field, type OwnRecord, type RecordRef } from '../lib/records/model.ts';
import { element, find, problemOf, say, wordsOf, type Own } from './page.ts';

/** What is noted about each thing of a list, and the same note for many of them at once. */
export function connectList(root: HTMLDetailsElement, { m, store, records, show, onShow }: Own) {
	const rows = [...document.querySelectorAll<HTMLElement>('[data-record]')].map((place) => {
		const [type, id] = place.dataset.record!.split(':') as [RecordRef['type'], string];
		const box = element('input', { type: 'checkbox', id: `select-${type}-${id}` });
		const name = place.closest('li')?.querySelector('a')?.textContent?.trim() || m.number(id);
		box.setAttribute('aria-label', m.many.selectOne(name));
		const choice = element('label', { htmlFor: box.id, className: 'choice', hidden: true }, box, m.many.select);
		const words = element('span');
		place.append(words, choice);
		return { ref: { type, id }, box, choice, words };
	});
	onShow((all) => {
		const known = new Map(all.map((r) => [keyOf(r), r]));
		for (const { ref, words } of rows) words.textContent = wordsOf(m, ref.type, known.get(keyOf(ref)));
	});

	const form = find<HTMLFormElement>(root, 'form');
	const what = find<HTMLSelectElement>(root, 'what');
	const status = find(root, 'status');
	const undo = find<HTMLButtonElement>(root, 'undo');
	const count = find(root, 'count');
	const selected = () => rows.filter((r) => r.box.checked);
	const tell = () => (count.textContent = m.many.count(selected().length));
	const select = (all: boolean) => {
		for (const { box } of rows) box.checked = all;
		tell();
	};
	const openRows = () => {
		for (const { choice } of rows) choice.hidden = !root.open;
	};
	root.addEventListener('toggle', openRows);
	for (const { box } of rows) box.addEventListener('change', tell);
	find(root, 'all').addEventListener('click', () => select(true));
	find(root, 'none').addEventListener('click', () => select(false));
	openRows();
	tell();

	let back: Change[] = [];
	const save = async (changes: Change[], words: string) => {
		try {
			show(await store.change(changes));
			say(status, words);
			return true;
		} catch (error) {
			show(records());
			say(status, m.problem[problemOf(error)]);
			return false;
		}
	};
	form.addEventListener('submit', async (event) => {
		event.preventDefault();
		const chosen = selected();
		if (chosen.length === 0 || what.value === '') {
			say(status, chosen.length === 0 ? m.many.nothingSelected : m.many.nothingChosen);
			(chosen.length === 0 ? find(root, 'all') : what).focus();
			return;
		}
		const [field, answer] = what.value.split(':') as [Field, 'yes' | 'no' | 'none'];
		const value = answer === 'none' ? undefined : answer === 'yes';
		const before = new Map(records().map((r) => [keyOf(r), r] as [string, OwnRecord]));
		const old = (ref: RecordRef) => notesOf(before.get(keyOf(ref)))[field];
		const changes = chosen.map(({ ref }): Change => ({ ref, set: { [field]: value } }));
		const replaced = chosen.filter(({ ref }) => old(ref) !== undefined && old(ref) !== value).length;
		const undoing = chosen.filter(({ ref }) => old(ref) !== value).map(({ ref }): Change => ({ ref, set: { [field]: old(ref) } }));
		const words = [m.many.done(chosen.length), ...(replaced > 0 ? [m.many.replaced(replaced)] : [])].join(' ');
		if (!(await save(changes, words))) return;
		back = undoing;
		undo.hidden = back.length === 0;
	});
	undo.addEventListener('click', async () => {
		if (!(await save(back, m.many.undone))) return;
		undo.hidden = true;
		what.focus();
	});
}
