import { getContext, setContext } from 'svelte';
import type { EntityRef, Target } from './contracts/web.ts';
import type { Picture } from './server/assets/shown.ts';

/** Who gives a quest, or whose friendship a progression is. `quest|7`. A merchant is there as itself. */
export type Givers = Record<string, Target>;
type Known = { givers: Givers; /** Of the people, by their ID. */ faces: Record<string, Picture> };
const GIVERS = Symbol('givers');
export const giverKey = ({ type, id }: EntityRef) => `${type}|${id}`;

export const setGivers = (known: () => Known) => setContext(GIVERS, known);
/** null: nobody is known, so nobody is named. */
export function giverOf(via: Target): { who: Extract<Target, { state: 'resolved' }>; face: Picture | null; sells: boolean } | null {
	const known = getContext<(() => Known) | undefined>(GIVERS)?.();
	if (via.state !== 'resolved') return null;
	const sells = via.ref.type === 'character';
	const who = sells ? via : known?.givers[giverKey(via.ref)];
	return who?.state === 'resolved' ? { who, face: known?.faces[who.ref.id] ?? null, sells } : null;
}
