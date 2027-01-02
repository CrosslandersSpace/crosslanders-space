import type { EntityRef } from './web.ts';

/**
 * `unavailable` would tell that something exists and is not published, so it reaches neither a page
 * nor the store: readers get the same word as for any other thing that is not confirmed.
 * `found` is called for every state that was changed.
 */
export function conceal<T>(value: T, found: () => void = () => {}): T {
	const visit = (inner: unknown): unknown => {
		if (Array.isArray(inner)) return inner.map(visit);
		if (typeof inner !== 'object' || inner === null) return inner;
		return Object.fromEntries(
			Object.entries(inner).map(([name, v]) => {
				if (name !== 'state' || v !== 'unavailable') return [name, visit(v)];
				found();
				return [name, 'unresolved'];
			})
		);
	};
	return visit(value) as T;
}

/**
 * Takes out what an operator has withdrawn, wherever a record names it: a target says `not_shown` and nothing about
 * which thing it was. What only stands for the thing, such as a mark of a list, goes with it.
 */
export function withoutWithdrawn<T>(value: T, withdrawn: EntityRef[]): T {
	if (withdrawn.length === 0) return value;
	const keyOf = (ref: unknown) =>
		typeof ref === 'object' && ref !== null && 'type' in ref && 'id' in ref ? `${String(ref.type)}|${String(ref.id)}` : '';
	const gone = new Set(withdrawn.map(keyOf));
	const visit = (inner: unknown): unknown => {
		if (Array.isArray(inner)) return inner.map(visit).filter((v, i) => v !== null || inner[i] === null);
		if (typeof inner !== 'object' || inner === null) return inner;
		if ('ref' in inner && gone.has(keyOf(inner.ref))) return 'state' in inner ? { state: 'not_shown' } : null;
		return Object.fromEntries(
			// What a recipe makes, as `facts` tells it.
			Object.entries(inner).map(([name, v]) => [name, name === 'output' && gone.has(keyOf(v)) ? 'not_shown' : visit(v)])
		);
	};
	return visit(value) as T;
}
