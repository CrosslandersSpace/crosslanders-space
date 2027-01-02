import { keyOf, type Field, type OwnRecord, type RecordAxis, type RecordRef, type Step } from '../lib/records/model.ts';
import { answersOf } from '../lib/records/overview.ts';
import { element, find, problemOf, say, shareWords, signsOf, takeBack, type Own } from './page.ts';

/** The questions that make sense for every item. */
const AXES: RecordAxis[] = ['obtained', 'owned'];

/** What is noted about each thing of a list, and the same note for many of them at once. */
export function connectList(root: HTMLDetailsElement, own: Own) {
	const { m, store, records, show, onShow, onListed } = own;
	let number = 0;
	/** On the picture itself: obtained, or nothing noted. */
	const press = async (ref: RecordRef) => {
		const has = records().find((r) => keyOf(r) === keyOf(ref))?.obtained === true;
		const status = find(document, 'stamped');
		try {
			show((await store.change([{ ref, set: { obtained: has ? undefined : true } }])).records);
			status.textContent = '';
		} catch (error) {
			show(records());
			say(status, m.problem[problemOf(error)]);
		}
	};
	const rowOf = (place: HTMLElement) => {
		const [type, id] = place.dataset.record!.split(':') as [RecordRef['type'], string];
		const box = element('input', { type: 'checkbox', id: `select-${number++}` });
		const name = place.closest('li')?.querySelector('a')?.textContent?.trim() || m.number(id);
		box.setAttribute('aria-label', m.many.selectOne(name));
		const choice = element('label', { htmlFor: box.id, className: 'choice', hidden: true }, box, m.many.select);
		const words = element('span', { className: 'signs' });
		place.append(words, choice);
		const ref = { type, id } as RecordRef;
		const stamp = place.parentElement!.querySelector<HTMLButtonElement>('[data-stamp]');
		if (stamp) {
			stamp.setAttribute('aria-label', m.stamp(name));
			stamp.addEventListener('click', () => void press(ref));
		}
		return { place, ref, box, choice, words, stamp };
	};
	const made = new Map<HTMLElement, ReturnType<typeof rowOf>>();
	/** Of the list that is shown: the search has one of all results and one that is narrowed. */
	let rows: ReturnType<typeof rowOf>[] = [];
	const readRows = () => {
		const places = [...document.querySelectorAll<HTMLElement>('[data-record]')].filter((place) => !place.closest('[data-part][hidden]'));
		const chosen = new Set(rows.filter((r) => r.box.checked).map((r) => keyOf(r.ref)));
		for (const place of made.keys()) if (!place.isConnected) made.delete(place);
		rows = places.map((place) => {
			const row = made.get(place) ?? rowOf(place);
			made.set(place, row);
			return row;
		});
		for (const { ref, box } of rows) box.checked = chosen.has(keyOf(ref));
	};
	readRows();
	/** Of each collection. The same thing can be in it more than once. */
	const shares = [...document.querySelectorAll<HTMLElement>('[data-share]')].map((place) => ({
		place,
		whole: place.dataset.share === 'whole',
		uncounted: Number(place.dataset.uncounted),
		things: rows.filter((r) => place.closest('[data-set], details')!.contains(r.place)).map((r) => r.ref)
	}));
	const describe = (all: OwnRecord[]) => {
		const known = new Map(all.map((r) => [keyOf(r), r]));
		for (const { ref, words, stamp } of rows) {
			const notes = known.get(keyOf(ref));
			words.replaceChildren(...signsOf(m, notes, stamp ? 'obtained' : undefined));
			stamp?.setAttribute('aria-pressed', String(notes?.obtained === true));
		}
	};
	onShow((all) => {
		describe(all);
		for (const { place, things, whole, uncounted } of shares) {
			const answers = AXES.map((axis) => ({ axis, answers: answersOf(all, axis, things) })).filter((a) => a.answers.yes + a.answers.no > 0);
			const lines = answers.map(({ axis, answers: a }) => {
				const total = a.yes + a.no + a.none;
				const words = [shareWords(m, axis, a, whole), ...(uncounted > 0 ? [m.notCounted(uncounted)] : [])].join(m.stop);
				const seen = element('span', { ariaHidden: 'true', title: words }, `${m.yes[axis]} `, ...(whole ? [element('progress', { max: total, value: a.yes }), ' ', element('b', {}, m.of(a.yes, total))] : [element('b', {}, String(a.yes))]));
				return element('span', {}, seen, element('span', { className: 'raw' }, words));
			});
			place.replaceChildren(...lines);
			place.hidden = answers.length === 0;
		}
	}, root);

	const form = find<HTMLFormElement>(root, 'form');
	const what = find<HTMLSelectElement>(root, 'what');
	const status = find(root, 'status');
	const undo = find<HTMLButtonElement>(root, 'undo');
	const count = find(root, 'count');
	/** One thing can stand on the page several times. */
	const selected = () => [...new Map(rows.filter((r) => r.box.checked).map((r) => [keyOf(r.ref), r.ref])).values()];
	const tell = () => (count.textContent = m.many.count(selected().length));
	const select = (all: boolean) => {
		// What is folded away is not on the page for somebody who chooses all of it.
		for (const { place, box } of rows) box.checked = all && place.checkVisibility();
		tell();
	};
	const openRows = () => {
		for (const { choice } of rows) choice.hidden = !root.open;
	};
	root.addEventListener('toggle', openRows);
	document.addEventListener('change', ({ target }) => rows.some((r) => r.box === target) && tell());
	find(root, 'all').addEventListener('click', () => select(true));
	find(root, 'none').addEventListener('click', () => select(false));
	onListed(() => {
		readRows();
		describe(records());
		openRows();
		tell();
	}, root);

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
