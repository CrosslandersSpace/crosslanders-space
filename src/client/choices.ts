import type { NameIndex } from '../lib/contracts/names.ts';
import type { RecordMessages } from '../lib/messages-records.ts';
import { inOrder, keyOf, type RecordRef } from '../lib/records/model.ts';
import type { Things } from '../lib/records/overview.ts';
import { element } from './page.ts';

/** Puts the categories of the present data into the groups of a field. Without them it stays closed. */
export function fillCategories(field: HTMLSelectElement, index: NameIndex | null, m: RecordMessages) {
	index?.categories.forEach((c, i) => {
		const group = field.querySelector<HTMLOptGroupElement>(`[data-kind="${c.kind}"]`)!;
		group.append(
			'name' in c
				? element('option', { value: String(i), lang: c.language ?? index.language }, c.name)
				: element('option', { value: String(i) }, m.namelessLabel(c.label))
		);
		group.hidden = false;
	});
	field.disabled = !index;
}

/** By name; those without one follow, by number. */
export function byName<R extends RecordRef>(refs: R[], things: Things | null): R[] {
	const order = new Intl.Collator(document.documentElement.lang, { numeric: true });
	const nameOf = (r: RecordRef) => things?.get(keyOf(r))?.name?.text;
	return inOrder(refs).sort((a, b) => {
		const [x, y] = [nameOf(a), nameOf(b)];
		return x === undefined || y === undefined ? Number(x === undefined) - Number(y === undefined) : order.compare(x, y);
	});
}
