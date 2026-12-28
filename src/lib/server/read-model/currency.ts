import type { AcquisitionMethod, EntityRef, ItemUse, Match, Quantity, Target } from '../../contracts/web.ts';
import { currencyLists, entityKey, itemPage } from './lists.ts';
import type { RelationGroup } from './read.ts';
import type { PageSource } from './source.ts';

/** Entries of one kind that are looked through. The page of the item has all. */
const READ = 50;
/** Entries of them that the page can choose from. */
const CHOICE = 20;

export type CurrencyRow = { target: Target; level: number | null; quantity: Quantity; match: Match | 'not_given'; preference?: ItemUse['preference'] };
/** `rows`: some entries that differ and that say what they are about, out of the first `read`. `key`: of the whole list on the page of the item. */
export type CurrencyGroup<Kind> = { key: string; kind: Kind; total: number; read: number; rows: CurrencyRow[] };
/** Where a currency comes from and what else it is for. `errands`: an errand names it as a reward. */
export type CurrencyBrief = {
	ref: EntityRef;
	ways: CurrencyGroup<AcquisitionMethod>[];
	uses: CurrencyGroup<ItemUse['use']>[];
	errands: boolean;
};
export type CurrencyEntry = { ref: EntityRef; shops: number; ways: AcquisitionMethod[]; sold: boolean };

const isKnown = (row: CurrencyRow) => row.target.state === 'resolved';

function groupOf<Kind, Row>({ key, kind, total, rows }: RelationGroup<Kind, Row>, rowOf: (row: Row) => CurrencyRow): CurrencyGroup<Kind> {
	const different = new Map(rows.map(rowOf).filter(isKnown).map((row) => [JSON.stringify([row.target.state === 'resolved' && entityKey(row.target.ref), row.level, row.quantity, row.match, row.preference]), row]));
	return { key, kind, total, read: rows.length, rows: [...different.values()].slice(0, CHOICE) };
}

export async function readCurrency(source: PageSource, ref: EntityRef): Promise<CurrencyBrief | null> {
	const window = { list: null, page: 1, size: READ };
	const detail = await source.detail(ref, window);
	const item = detail?.type === 'item' ? itemPage(detail, window) : null;
	if (!item) return null;
	return {
		ref,
		ways: item.acquisition.map((g) => groupOf(g, ({ via, level, quantity, match }) => ({ target: via, level, quantity, match }))),
		// What it pays for stands with the merchants, with the whole price.
		uses: item.uses.map((g) => (g.kind === 'buy' ? { key: g.key, kind: g.kind, total: g.total, read: 0, rows: [] } : groupOf(g, ({ target, quantity, match, preference }) => ({ target, level: null, quantity, match, ...(g.kind === 'gift' && { preference }) })))),
		errands: (await source.held('errand_reward', [ref.id])).some((h) => h.named)
	};
}

export const givesMark = (id: string) => `gives:${id}`;

/** The things that a merchant takes, most common first. What is not known to be a thing has no entry. */
export const currencyRefs = async (source: PageSource) =>
	currencyLists(await source.shopOutline()).flatMap(({ currency, shops }) =>
		currency.state === 'resolved' && currency.ref.type === 'item' ? [{ ref: currency.ref, shops }] : []
	);

export async function currencyEntries(source: PageSource, some: { ref: EntityRef; shops: number }[]): Promise<CurrencyEntry[]> {
	const facts = new Map((await source.resultFacts(some.map((c) => c.ref))).map((f) => [f.ref.id, f]));
	const given = new Set((await source.outline('sales')).flatMap((r) => r.marks.map((k) => k.key)));
	return some.map(({ ref, shops }) => ({ ref, shops, ways: [...(facts.get(ref.id)?.methods ?? [])].sort(), sold: given.has(givesMark(ref.id)) }));
}
