import type { ListedCollection } from './server/read-model/read.ts';

/** What stands inside a collection, in the order of the game, with those that it does not name at the end. */
export function partsOf(record: ListedCollection): ListedCollection[] {
	const named = (record.items ?? record.members ?? []).flatMap((t) => (t.state === 'resolved' && t.ref.type === 'collection' ? record.parts.filter((p) => p.id === t.ref.id) : []));
	return [...new Set([...named, ...record.parts])];
}
