import type { StateTexts } from './contracts/details.ts';
import type { ShownIn } from './contracts/recorded.ts';
import type { LabelRef } from './contracts/web.ts';

type Lists = NonNullable<StateTexts['value']>;
export type StateGroup = { from: number; to: number; title: LabelRef | null; body: LabelRef | null };

/** Lists that say the same stand together, and so do levels in a row. `numbers`: places of the lists, from 1. */
export function groupStateTexts(lists: Lists): { numbers: number[]; levels: StateGroup[] }[] {
	const groups: { key: string; numbers: number[]; levels: StateGroup[] }[] = [];
	lists.forEach(({ levels }, i) => {
		const rows: StateGroup[] = [];
		for (const { level, title, body } of [...levels].sort((a, b) => a.level - b.level)) {
			const last = rows.at(-1);
			if (last?.to === level - 1 && JSON.stringify([last.title, last.body]) === JSON.stringify([title, body])) last.to = level;
			else rows.push({ from: level, to: level, title, body });
		}
		const key = JSON.stringify(rows);
		const same = groups.find((g) => g.key === key);
		if (same) same.numbers.push(i + 1);
		else groups.push({ key, numbers: [i + 1], levels: rows });
	});
	return groups.map(({ numbers, levels }) => ({ numbers, levels }));
}

/** Where a state stands: by list, with levels in a row as one. */
export function placesInLists(shownIn: ShownIn[]): { list: number | null; from: number; to: number }[] {
	const places: { list: number | null; from: number; to: number }[] = [];
	for (const { list, level } of [...shownIn].sort((a, b) => (a.list ?? Infinity) - (b.list ?? Infinity) || a.level - b.level)) {
		const last = places.at(-1);
		if (last && last.list === list && last.to === level - 1) last.to = level;
		else places.push({ list, from: level, to: level });
	}
	return places;
}
