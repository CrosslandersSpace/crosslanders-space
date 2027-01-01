import type { Acquisition, Slot } from '../contracts/web.ts';
import { isKnown } from '../item-brief.ts';
import { isStandIn } from '../item-facts.ts';
import type { ItemPage } from '../server/read-model/read.ts';
import { levelsOf, sellersOf, type BookLevel, type BookSeller } from './make.ts';

/** One line of who sells a thing: what is asked for it there, and what somebody saw of the place. */
export type Offered = { row?: Acquisition; seller?: BookSeller; costs: Slot[] | null };
export type Ways = { buy: Offered[]; /** What it is made of, each once. */ made: Acquisition[]; benches: BookSeller[]; recipe: Acquisition[]; /** Levels that no other way names. */ levels: BookLevel[] };

const idOf = ({ via }: Acquisition, type: string) => (via.state === 'resolved' && via.ref.type === type ? via.ref.id : undefined);
const once = <T>(all: T[], key: (one: T) => unknown) => [...new Map(all.map((one) => [JSON.stringify(key(one)), one])).values()];

/** To buy and to make a thing, with what the files say of the price and what was seen in the game in one place. */
export function waysOf(item: Pick<ItemPage, 'acquisition' | 'kind' | 'offeredIn' | 'atLevels' | 'seenInGame'>): Ways {
	const rowsOf = (method: string) => item.acquisition.filter((g) => g.kind === method).flatMap((g) => g.rows).filter((r) => isKnown(r) && !isStandIn(r, item.kind));
	const own = (r: Acquisition) => r.gives !== 'recipe';
	const bought = rowsOf('buy').filter(own);
	const [named, nameless] = [bought.filter((r) => r.via.state === 'resolved' || r.holders?.length), once(bought.filter((r) => r.via.state !== 'resolved' && !r.holders?.length), (r) => [r.costs, r.quantity])];
	const sellers = sellersOf(item, 'shop');
	const without = sellers.filter((s) => s.who === undefined || !named.some((r) => idOf(r, 'character') === s.who));
	// Only the price of all shops without their own is that of a seller for whom none is given.
	const common = nameless.length === 1 && nameless[0]!.anyShop ? nameless[0]! : null;
	const taken = common !== null && without.length > 0;
	const levels = item.acquisition.filter((g) => g.kind === 'level_reward' || g.kind === 'level_unlock').flatMap((g) => g.rows);
	return {
		buy: [
			...named.map((row): Offered => { const seller = sellers.find((s) => s.who !== undefined && s.who === idOf(row, 'character')); return { row, ...(seller && { seller }), costs: row.costs }; }),
			...without.map((seller): Offered => ({ ...(common && { row: common }), seller, costs: common?.costs ?? null })),
			...(taken ? [] : nameless.map((row): Offered => ({ row, costs: row.costs })))
		],
		made: once(rowsOf('craft').filter((r) => own(r) && !!r.costs?.length), (r) => [r.costs, r.quantity]),
		benches: sellersOf(item, 'bench'),
		recipe: item.acquisition.flatMap((g) => g.rows).filter((r) => !own(r) && isKnown(r)),
		levels: levelsOf(item).filter((l) => !levels.some((r) => r.level === l.level && (!('who' in l) || idOf(r, 'character') === l.who || r.via.state === 'resolved' && r.via.ref.type === 'progression')))
	};
}
