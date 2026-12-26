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
