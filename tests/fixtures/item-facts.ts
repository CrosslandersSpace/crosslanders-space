import type { Fact, ItemFactsPage, Shown } from '../../src/lib/item-facts.ts';
import { tabOf, textOf, type Element } from './html.ts';

const isThere = (value: unknown) => value !== undefined && value !== null && !(Array.isArray(value) && value.length === 0);
/** These lists are divided among facts, so their entries can be in another order. */
const DIVIDED = ['classification', 'acquisition', 'uses'];
const sorted = (field: string, value: unknown) => (DIVIDED.includes(field) ? (value as unknown[]).map((v) => JSON.stringify(v)).sort() : value);
const tidy = (record: Record<string, unknown>) => Object.fromEntries(Object.entries(record).filter(([, v]) => isThere(v)).map(([k, v]) => [k, sorted(k, v)]));

/** The long forms of all facts together. A field that two of them have, other than a divided one, has to be the same in both. */
export function joined(facts: Fact[]) {
	const record: Record<string, unknown> = {};
	for (const { long } of facts)
		for (const [field, value] of Object.entries(long)) {
			if (DIVIDED.includes(field)) record[field] = [...((record[field] as unknown[]) ?? []), ...(value as unknown[])];
			else if (field === 'systems') record[field] = { ...(record[field] as object), ...(value as object) };
			else record[field] = value;
		}
	return tidy({ ...record, ...(record.systems !== undefined && { systems: tidy(record.systems as Record<string, unknown>) }) });
}
/** The record, without what is not about the thing itself and what the block of certainty has. */
export const recordOf = (item: Shown) => {
	const own = tidy((item.systems ?? {}) as Record<string, unknown>);
	const rest = Object.entries(item).filter(([field]) => !['kind', 'testWays', 'type', 'id', 'withheld', 'seenInGame', 'systems'].includes(field));
	return tidy({ ...Object.fromEntries(rest), ...(Object.keys(own).length > 0 && { systems: own }) });
};

const flat = (words: string) => words.replace(/\s+/g, '');
/** The lines about certainty that stand nowhere among the details of the page. */
export function unsaid(body: Element, facts: ItemFactsPage): string[] {
	const details = flat(textOf(tabOf(body, 'about')!));
	// The value can stand between the title and how sure it is.
	const isSaid = (words: string) => {
		const at = words.indexOf(': ');
		return details.includes(flat(words)) || (at > 0 && [words.slice(0, at), words.slice(at + 1)].every((part) => details.includes(flat(part))));
	};
	return facts.certainty.flatMap((l) => ('words' in l && !isSaid(l.words) ? [l.words] : []));
}
