import type { QuestEdge } from './quest-relations.ts';

/* What follows from the connections of quests, and nothing more: which belong together, and which lead to which. */

export type Edge = QuestEdge;
/**
 * Whether one of the two comes first. A connection of an unknown kind does not say it, and a guidance only points to
 * its steps: it puts them into no order with its quest.
 */
export const leads = (edge: Pick<Edge, 'kind'>) => edge.kind !== 'unknown' && edge.kind !== 'guide_step';

/** Quests that are joined by connections, over any number of others. The largest group first. */
export function groupsOf(edges: Edge[]): Edge[][] {
	const parent = new Map<string, string>();
	const rootOf = (id: string): string => {
		let root = id;
		while (parent.has(root) && parent.get(root) !== root) root = parent.get(root)!;
		for (let at = id; at !== root; ) {
			const next = parent.get(at) ?? root;
			parent.set(at, root);
			at = next;
		}
		return root;
	};
	for (const { from, to } of edges) parent.set(rootOf(from), rootOf(to));
	const groups = [...Map.groupBy(edges, (e) => rootOf(e.from)).values()];
	return groups.sort((a, b) => questsOf(b).length - questsOf(a).length);
}
/** Each once, in the order in which they are first named. */
export const questsOf = (edges: Edge[]) => [...new Set(edges.flatMap((e) => [e.from, e.to]))];

export type Columns = {
	/**
	 * The number of a column is the length of the longest chain of arrows that leads up to its quests. Those in one
	 * column have no order among them.
	 */
	columns: string[][];
	/** Quests that lead back to themselves. Each circle stands in one column, because nothing says where it begins. */
	circles: string[][];
};

export function columnsOf(edges: Edge[]): Columns {
	const quests = questsOf(edges);
	const after = new Map<string, string[]>(quests.map((id) => [id, []]));
	for (const e of edges) if (leads(e)) after.get(e.from)!.push(e.to);

	// Tarjan's algorithm, without recursion: a chain can be long. Circles are found after all that they lead to.
	const index = new Map<string, number>();
	const low = new Map<string, number>();
	const open: string[] = [];
	const isOpen = new Set<string>();
	const parts: string[][] = [];
	for (const start of quests) {
		if (index.has(start)) continue;
		const path = [{ id: start, next: 0 }];
		while (path.length > 0) {
			const at = path.at(-1)!;
			if (at.next === 0) {
				index.set(at.id, index.size);
				low.set(at.id, index.get(at.id)!);
				open.push(at.id);
				isOpen.add(at.id);
			}
			const next = after.get(at.id)![at.next++];
			if (next === undefined) {
				// `next` stays above 0, so nothing begins again here.
				path.pop();
				const before = path.at(-1);
				if (before) low.set(before.id, Math.min(low.get(before.id)!, low.get(at.id)!));
				if (low.get(at.id) === index.get(at.id)) {
					const part = open.splice(open.lastIndexOf(at.id));
					for (const id of part) isOpen.delete(id);
					parts.push(part);
				}
			} else if (!index.has(next)) path.push({ id: next, next: 0 });
			else if (isOpen.has(next)) low.set(at.id, Math.min(low.get(at.id)!, index.get(next)!));
		}
	}

	const partOf = new Map(parts.flatMap((part) => part.map((id) => [id, part] as const)));
	const columnOf = new Map<string[], number>(parts.map((part) => [part, 0]));
	for (const part of parts.reverse())
		for (const id of part)
			for (const next of after.get(id)!) {
				const other = partOf.get(next)!;
				if (other !== part) columnOf.set(other, Math.max(columnOf.get(other)!, columnOf.get(part)! + 1));
			}
	const columns: string[][] = [];
	for (const id of quests) (columns[columnOf.get(partOf.get(id)!)!] ??= []).push(id);
	const loops = new Set(edges.filter((e) => leads(e) && e.from === e.to).map((e) => e.from));
	return { columns, circles: parts.filter((part) => part.length > 1 || loops.has(part[0]!)) };
}
