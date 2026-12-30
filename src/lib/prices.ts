import type { Slot, Target } from './contracts/web.ts';

export type Cost = { target: Extract<Target, { state: 'resolved' }>; amount: number };
/** What a price asks for, if pictures and numbers can say it. null: something is asked for that one chooses, or that meets a condition. */
export const costsOf = (costs: Slot[] | null): Cost[] | null => {
	const plain = (costs ?? []).flatMap((c) => (c.kind === 'target' && c.target.state === 'resolved' && c.quantity.state === 'given' ? [{ target: c.target, amount: c.quantity.value }] : []));
	return costs !== null && costs.length > 0 && plain.length === costs.length ? plain : null;
};
