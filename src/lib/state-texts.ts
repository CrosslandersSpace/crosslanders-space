import type { StateTexts } from './contracts/details.ts';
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
