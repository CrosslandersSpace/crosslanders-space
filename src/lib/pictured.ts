import { getContext, setContext } from 'svelte';
import type { Target } from './contracts/web.ts';
import type { Picture } from './server/assets/shown.ts';

/** The small pictures of the items that a page names, by their ID. */
type Small = Record<string, Picture>;
const SMALL = Symbol('small');

export const setPictures = (small: () => Small) => setContext(SMALL, small);
/** Asked for while a part is made. Of a page that has none, or of what is no item, there is no picture. */
export function pictures(): (target: Target) => Picture | undefined {
	const small = getContext<(() => Small) | undefined>(SMALL);
	return (target) => (target.state === 'resolved' && target.ref.type === 'item' ? small?.()[target.ref.id] : undefined);
}
