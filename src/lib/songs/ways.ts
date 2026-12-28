import type { Acquisition } from '../contracts/web.ts';

export type Way = Pick<Acquisition, 'method' | 'via' | 'level' | 'costs'>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What it costs, and how else one gets it. Each is said once. */
export function waysTo<W extends Way>(ways: W[]): { prices: W[]; others: W[] } {
	const bought = ways.filter((w) => w.method === 'buy');
	const others = ways.filter((w) => w.method !== 'buy');
	return {
		// The same price without a seller says nothing more where a seller is named with it.
		prices: bought.filter((w) => w.via.state === 'resolved' || !bought.some((o) => o.via.state === 'resolved' && same(o.costs, w.costs))),
		others: [...new Map(others.map((w) => [JSON.stringify([w.method, w.via.state === 'resolved' ? w.via.ref : null, w.level]), w])).values()]
	};
}
