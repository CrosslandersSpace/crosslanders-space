import { keyOf, type Field, type RecordAxis, type RecordRef, type Step } from '../lib/records/model.ts';
import { answersOf } from '../lib/records/overview.ts';
import { element, find, problemOf, say, shareWords, takeBack, wordsOf, type Own } from './page.ts';

/** The questions that make sense for every item. */
const AXES: RecordAxis[] = ['obtained', 'owned'];

/** What is noted about each thing of a list, and the same note for many of them at once. */
export function connectList(root: HTMLDetailsElement, own: Own) {
	const { m, store, records, show, onShow } = own;
	const rows = [...document.querySelectorAll<HTMLElement>('[data-record]')].map((place, i) => {
		const [type, id] = place.dataset.record!.split(':') as [RecordRef['type'], string];
		const box = element('input', { type: 'checkbox', id: `select-${i}` });
		const name = place.closest('li')?.querySelector('a')?.textContent?.trim() || m.number(id);
		box.setAttribute('aria-label', m.many.selectOne(name));
		const choice = element('label', { htmlFor: box.id, className: 'choice', hidden: true }, box, m.many.select);
		const words = element('span');
		place.append(words, choice);
		return { place, ref: { type, id } as RecordRef, box, choice, words };
	});
	/** Of each collection. The same thing can be in it more than once. */
	const shares = [...document.querySelectorAll<HTMLElement>('[data-share]')].map((place) => ({
		place,
		whole: place.dataset.share === 'whole',
		uncounted: Number(place.dataset.uncounted),
		things: rows.filter((r) => place.parentElement!.contains(r.place)).map((r) => r.ref)
	}));
	onShow((all) => {
		const known = new Map(all.map((r) => [keyOf(r), r]));
		for (const { ref, words } of rows) words.textContent = wordsOf(m, known.get(keyOf(ref)));
		for (const { place, things, whole, uncounted } of shares) {
			const answers = AXES.map((axis) => ({ axis, answers: answersOf(all, axis, things) })).filter((a) => a.answers.yes + a.answers.no > 0);
			const lines = [...answers.map((a) => shareWords(m, a.axis, a.answers, whole)), ...(uncounted > 0 ? [m.notCounted(uncounted)] : [])];
			place.replaceChildren(...lines.map((line) => element('li', {}, line)));
			place.hidden = answers.length === 0;
		}
	});

	const form = find<HTMLFormElement>(root, 'form');
	const what = find<HTMLSelectElement>(root, 'what');
	const status = find(root, 'status');
	const undo = find<HTMLButtonElement>(root, 'undo');
	const count = find(root, 'count');
	/** One thing can stand on the page several times. */
	const selected = () => [...new Map(rows.filter((r) => r.box.checked).map((r) => [keyOf(r.ref), r.ref])).values()];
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

	let back: Step[] = [];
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
		try {
			const saved = await store.change(chosen.map((ref) => ({ ref, set: { [field]: value } })));
			show(saved.records);
			back = saved.steps;
			const replaced = back.filter((s) => s.from !== undefined).length;
			say(status, [m.many.done(chosen.length), ...(replaced > 0 ? [m.many.replaced(replaced)] : [])].join(' '));
			undo.hidden = back.length === 0;
		} catch (error) {
			show(records());
			say(status, m.problem[problemOf(error)]);
		}
	});
	undo.addEventListener('click', () => takeBack(own, back, undo, status, what));
}
