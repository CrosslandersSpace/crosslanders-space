import { FIELDS, inOrder, keyOf, type OwnRecord, type RecordAxis, type RecordType, type Step } from '../lib/records/model.ts';
import { answersOf, chosenOf, thingsOf, thingsWith, type Answers, type Choice, type Things } from '../lib/records/overview.ts';
import { loadNames } from './names.ts';
import { element, find, nameIn, problemOf, say, shareWords, shownIn, takeBack, wordsOf, type Own } from './page.ts';

const PER_PAGE = 50;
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
	const found = find(root, 'found');
	const status = find(root, 'status');
	const undo = find<HTMLButtonElement>(root, 'undo');
	let things: Things | null = null;
	/** Whether the names were asked for, with whatever answer. */
	let ready = false;
	let page = 1;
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
	const order = new Intl.Collator(document.documentElement.lang, { numeric: true });
	/** By name; those without one follow, by number. */
	const sorted = (list: OwnRecord[]) => {
		const nameOf = (r: OwnRecord) => things?.get(keyOf(r))?.name?.text;
		return inOrder(list).sort((a, b) => {
			const [x, y] = [nameOf(a), nameOf(b)];
			return x === undefined || y === undefined ? Number(x === undefined) - Number(y === undefined) : order.compare(x, y);
		});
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
	function draw() {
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
		const list = sorted(chosenOf(records(), things, chosen));
		const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
		page = Math.min(page, pages);
		find(root, 'rows').replaceChildren(...list.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(row));
		const number = pages > 1 ? t.page(page, pages) : '';
		const words = [t.found(list.length), ...(number ? [number] : [])].join(' – ');
		if (found.textContent !== words) found.textContent = words;
		find(root, 'pages').hidden = pages === 1;
		find(root, 'number').textContent = number;
		find<HTMLButtonElement>(root, 'before').disabled = page === 1;
		find<HTMLButtonElement>(root, 'next').disabled = page === pages;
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
		index?.categories.forEach((c, i) => {
			const group = category.querySelector<HTMLOptGroupElement>(`[data-kind="${c.kind}"]`)!;
			group.append(
				'name' in c
					? element('option', { value: String(i), lang: c.language ?? index.language }, c.name)
					: element('option', { value: String(i) }, m.namelessLabel(c.label))
			);
			group.hidden = false;
		});
		category.disabled = !index;
		draw();
	}
	all.addEventListener('toggle', () => void open());
	find(root, 'choice').addEventListener('submit', (event) => event.preventDefault());
	find(root, 'choice').addEventListener('change', () => {
		page = 1;
		draw();
	});
	const turn = (step: number) => {
		page += step;
		draw();
		found.focus();
	};
	find(root, 'before').addEventListener('click', () => turn(-1));
	find(root, 'next').addEventListener('click', () => turn(1));
	undo.addEventListener('click', () => takeBack(own, back, undo, status, found));
	onShow((now) => {
		find(root, 'kept').textContent = m.kept(now.length);
		draw();
	});
}
