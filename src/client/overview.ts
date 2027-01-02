import { FIELDS, keyOf, type OwnRecord, type RecordAxis, type RecordType, type Step } from '../lib/records/model.ts';
import { answersOf, chosenOf, thingsOf, thingsWith, type Answers, type Choice, type Things } from '../lib/records/overview.ts';
import { byName, fillCategories } from './choices.ts';
import { loadNames } from './names.ts';
import { element, find, nameIn, problemOf, say, shareWords, shownIn, takeBack, wordsOf, type Own } from './page.ts';
import { leadTo } from './narrow.ts';
import { connectPaged } from './paged.ts';

const AXES: RecordAxis[] = ['obtained', 'owned', 'unlocked', 'learned'];

/** All records of the reader, what share of the game they are, and a way to narrow them. */
export function connectOverview(root: HTMLElement, own: Own) {
	const { m, store, records, show, onShow } = own;
	const t = m.overview;
	const all = find<HTMLDetailsElement>(root, 'all');
	const type = find<HTMLSelectElement>(root, 'type');
	const category = find<HTMLSelectElement>(root, 'category');
	const state = find<HTMLSelectElement>(root, 'state');
	const favorite = find<HTMLInputElement>(root, 'favorite');
	const status = find(root, 'status');
	const undo = find<HTMLButtonElement>(root, 'undo');
	let things: Things | null = null;
	/** Whether the names were asked for, with whatever answer. */
	let ready = false;
	let back: Step[] = [];

	const choice = (): Choice => {
		const [axis, answer] = state.value.split(':') as [RecordAxis, keyof Answers];
		return {
			type: (type.value || null) as RecordType | null,
			category: category.value === '' ? null : Number(category.value),
			state: state.value === '' ? null : state.value === 'gone' ? 'gone' : { axis, answer },
			favorite: favorite.checked
		};
	};
	function row(record: OwnRecord): HTMLElement {
		const name = nameIn(m, things, record);
		// What is gone has no page any more, and nothing leads to a thing whose name is not shown.
		const thing = things?.get(keyOf(record));
		const linked = !things || (thing && !thing.withheld);
		const forget = element('button', { type: 'button', ariaLabel: t.forgetOne(name.textContent!) }, t.forget);
		forget.addEventListener('click', async () => {
			try {
				const { records: after, steps } = await store.change([{ ref: record, set: Object.fromEntries(FIELDS.map((f) => [f, undefined])) }]);
				back = steps;
				undo.hidden = false;
				show(after);
				say(status, t.forgotten);
				undo.focus();
			} catch (error) {
				say(status, m.problem[problemOf(error)]);
			}
		});
		return element(
			'li',
			{},
			linked ? element('a', { href: root.dataset[record.type]! + record.id }, name) : name,
			...shownIn(m, things, record),
			element('span', { className: 'own' }, element('span', {}, wordsOf(m, record)), forget)
		);
	}
	const paged = connectPaged(find(root, 'list'), m, t.found, row);
	function draw(anew = false) {
		if (!ready || !all.open) return;
		const chosen = choice();
		const shares = AXES.flatMap((axis) => {
			const asked = things ? thingsWith(things, axis, chosen) : records().filter((r) => !chosen.type || r.type === chosen.type);
			const answers = answersOf(records(), axis, asked);
			// Without the names: only what was noted, and only if there is something.
			if (things ? asked.length === 0 : answers.yes + answers.no === 0) return [];
			return [element('li', {}, shareWords(m, axis, answers, things !== null))];
		});
		find(root, 'shares').replaceChildren(...shares);
		paged.show(byName(chosenOf(records(), things, chosen), things), anew);
	}

	async function open() {
		if (!all.open) return;
		if (things) return draw();
		say(find(root, 'names'), t.loading);
		// Asked for whether or not anything is noted.
		const index = await loadNames();
		things = index && thingsOf(index);
		ready = true;
		say(find(root, 'names'), index ? '' : t.noNames);
		fillCategories(category, index, m);
		draw();
	}
	all.addEventListener('toggle', () => void open());
	find(root, 'choice').addEventListener('submit', (event) => event.preventDefault());
	find(root, 'choice').addEventListener('change', () => draw(true));
	undo.addEventListener('click', () => takeBack(own, back, undo, status, paged.found));
	const leads = [...root.querySelectorAll<HTMLAnchorElement>('[data-lead]')];
	for (const lead of leads) lead.addEventListener('click', () => leadTo(lead.dataset.lead!));
	onShow((now) => {
		find(root, 'kept').textContent = m.kept(now.length);
		for (const lead of leads) {
			const [axis, answer] = lead.dataset.lead!.split(':') as [RecordAxis, 'yes' | 'no'];
			const count = now.filter((r) => r.type === 'item' && r[axis] === (answer === 'yes')).length;
			lead.hidden = count === 0;
			lead.querySelector('b')!.textContent = String(count);
		}
		draw();
	});
}
