import type { WebProjection } from '../../src/lib/contracts/web.ts';

/**
 * Items that the release has and that nobody has met in the game yet. The site has no page, no name and no list for them,
 * and where a quest asks for one it says that the thing is not published. The release itself keeps them with their IDs.
 */
export function withoutUnseen(projection: WebProjection, unseen: readonly string[]): WebProjection {
	if (unseen.length === 0) return projection;
	const ids = new Set(unseen);
	const there = new Set(projection.entities.flatMap((e) => (e.type === 'item' ? [e.id] : [])));
	const wrong = unseen.filter((id) => !there.has(id));
	if (wrong.length > 0) throw new Error(`no items of the release: ${wrong.join(', ')}`);

	const isUnseen = (x: unknown): boolean => {
		const ref = (x as { ref?: { type?: unknown; id?: unknown } } | null)?.ref;
		return ref?.type === 'item' && ids.has(ref.id as string);
	};
	/** A way to one of them becomes a way to nowhere. */
	const closed = (x: unknown): unknown => {
		if (Array.isArray(x)) return x.map(closed);
		if (x === null || typeof x !== 'object') return x;
		if (isUnseen(x) && (x as { state?: unknown }).state === 'resolved') return 'role' in x ? { role: x.role, state: 'unavailable' } : { state: 'unavailable' };
		return Object.fromEntries(Object.entries(x).map(([key, value]) => [key, closed(value)]));
	};
	const seen = <T,>(rows: T[]) => rows.filter((row) => !isUnseen(row));
	return {
		...projection,
		entities: projection.entities
			.filter((e) => !(e.type === 'item' && ids.has(e.id)))
			.map((e) => closed(e.type === 'item' ? { ...e, uses: e.uses.filter((use) => !isUnseen(use.target)) } : e) as typeof e),
		shops: closed(projection.shops) as typeof projection.shops,
		texts: seen(projection.texts),
		templates: seen(projection.templates),
		textStates: seen(projection.textStates)
	};
}
