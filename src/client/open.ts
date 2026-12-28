import { keyOf, type RecordAxis, type RecordRef } from '../lib/records/model.ts';
import { openOf, thingsOf, thingsWith, type Things } from '../lib/records/overview.ts';
import { byName, fillCategories } from './choices.ts';
import { loadNames } from './names.ts';
import { element, find, nameIn, say, shownIn, wordsOf, type Own } from './page.ts';
import { connectPaged } from './paged.ts';

/** What is noted besides the question of the list, as a hint: the lists say everything about that one themselves. */
const besides = ({ m, records }: Own, ref: RecordRef, axis: RecordAxis) => {
	const words = wordsOf(m, { ...records().find((r) => keyOf(r) === keyOf(ref)), [axis]: undefined });
	return words ? [element('span', { className: 'own' }, words)] : [];
};
const axisOf = (field: HTMLSelectElement) => field.value as RecordAxis;
/** The headings name the question, so that neither list can be taken for the other. */
function entitle(root: HTMLElement, { m }: Own, axis: RecordAxis) {
	find(root, 'title-no').textContent = m.open.no(m.no[axis]);
	find(root, 'title-none').textContent = m.open.none(m.axes[axis]);
}

/** Of everything or of a category: what the reader has said no to and, apart from it, what nothing is noted about. */
export function connectOpen(root: HTMLDetailsElement, own: Own) {
	const { m, records, onShow } = own;
	const question = find<HTMLSelectElement>(root, 'question');
	const category = find<HTMLSelectElement>(root, 'category');
	const lists = find(root, 'lists');
	let things: Things | null = null;
	let sorted: RecordRef[] = [];
	const row = (ref: RecordRef) =>
		element('li', {}, element('a', { href: root.dataset[ref.type]! + ref.id }, nameIn(m, things, ref)), ...shownIn(m, things, ref), ...besides(own, ref, axisOf(question)));
	const no = connectPaged(find(root, 'no'), m, m.open.count, row);
	const none = connectPaged(find(root, 'none'), m, m.open.count, row);

	function draw(anew = false) {
		if (!things || !root.open) return;
		const axis = axisOf(question);
		// Only items have categories.
		category.disabled = axis === 'learned';
		const chosen = category.disabled || category.value === '' ? null : Number(category.value);
		const asked = new Set(thingsWith(things, axis, { type: null, category: chosen }).map(keyOf));
		const open = openOf(records(), axis, sorted.filter((ref) => asked.has(keyOf(ref))));
		entitle(root, own, axis);
		no.show(open.no, anew);
		none.show(open.none, anew);
		const type = axis === 'learned' ? 'recipe' : 'item';
		const withheld = [...things.values()].filter((t) => t.withheld && t.ref.type === type).length;
		const gone = records().filter((r) => r[axis] === false && !things!.has(keyOf(r))).length;
		find(root, 'left').replaceChildren(
			...[...(withheld > 0 ? [m.open.withheld(withheld)] : []), ...(gone > 0 ? [m.open.gone(gone)] : [])].map((words) => element('li', {}, words))
		);
	}
	root.addEventListener('toggle', async () => {
		if (!root.open) return;
		if (things) return draw();
		say(find(root, 'names'), m.overview.loading);
		// The same request for every reader, whatever is noted.
		const index = await loadNames();
		say(find(root, 'names'), index ? '' : m.open.noNames);
		lists.hidden = !index;
		if (!index || things) return;
		things = thingsOf(index);
		// Once: the order does not depend on what is noted.
		sorted = byName([...things.values()].filter((t) => !t.withheld).map((t) => t.ref), things);
		fillCategories(category, index, m);
		draw();
	});
	find(root, 'choice').addEventListener('submit', (event) => event.preventDefault());
	find(root, 'choice').addEventListener('change', () => draw(true));
	onShow(() => draw());
}

/** What is in the part of a collection, made of the template of the page when it is opened, with IDs of its own. */
function fill(root: HTMLElement) {
	const level = root.dataset.level!;
	const made = document.querySelector<HTMLTemplateElement>(`template[data-open-level="${level}"]`)!.content.cloneNode(true) as DocumentFragment;
	for (const part of made.querySelectorAll('[id], [for], [aria-labelledby]'))
		for (const name of ['id', 'for', 'aria-labelledby']) {
			const id = part.getAttribute(name);
			if (id) part.setAttribute(name, id.replace(`open-${level}`, `open-${root.dataset.id}`));
		}
	root.append(made);
}

/** The same of one collection of the game. Its members stand above with their links, so nothing has to be asked for. */
export function connectOpenOfCollection(root: HTMLDetailsElement, own: Own) {
	root.addEventListener('toggle', () => showOpenOfCollection(root, own), { once: true });
}
function showOpenOfCollection(root: HTMLDetailsElement, own: Own) {
	fill(root);
	const { m, records, onShow } = own;
	const question = find<HTMLSelectElement>(root, 'question');
	const members = new Map(
		[...root.parentElement!.querySelectorAll<HTMLElement>('[data-record]')].map((place) => {
			const [type, id] = place.dataset.record!.split(':') as [RecordRef['type'], string];
			// The link, and the language of the name if there is one.
			const name = [...place.parentElement!.children].filter((e) => e.matches('a, small'));
			return [`${type}:${id}`, { ref: { type, id }, name }];
		})
	);
	const row = (ref: RecordRef) => element('li', {}, ...members.get(keyOf(ref))!.name.map((e) => e.cloneNode(true)), ...besides(own, ref, axisOf(question)));
	const no = connectPaged(find(root, 'no'), m, m.open.count, row);
	const none = connectPaged(find(root, 'none'), m, m.open.count, row);
	const uncounted = Number(root.dataset.uncounted);
	find(root, 'left').replaceChildren(...(uncounted > 0 ? [element('li', {}, m.open.withheldHere(uncounted))] : []));
	const draw = () => {
		if (!root.open) return;
		const axis = axisOf(question);
		const open = openOf(records(), axis, [...members.values()].map((e) => e.ref));
		entitle(root, own, axis);
		no.show(open.no, false);
		none.show(open.none, false);
	};
	root.addEventListener('toggle', draw);
	question.addEventListener('change', draw);
	onShow(draw);
}
