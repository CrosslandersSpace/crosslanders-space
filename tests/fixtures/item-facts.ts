import type { Fact, ItemFactsPage, Shown } from '../../src/lib/item-facts.ts';
import type { Messages } from '../../src/lib/messages.ts';
import { elements, textOf, type Element } from './html.ts';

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
/**
 * The sentences that the page of today says in its boxes about certainty and the block does not. Left out: what
 * stands in place of a missing name, and what is about the site or the reader's own records.
 */
export function doubtsOf(body: Element, facts: ItemFactsPage, m: Messages): string[] {
	const said = flat(facts.certainty.map((l) => ('words' in l ? l.words : '')).join(' '));
	const { mark, state } = m.systems;
	/** Beside a value the page has a shorter form of the same. */
	const whole = new Map([[m.systems.notStated, state.not_observed], ...(Object.keys(mark) as (keyof typeof mark)[]).flatMap((k) => [mark[k], `(${mark[k]})`].map((short) => [short, state[k]] as const))].map(([a, b]) => [flat(a), flat(b)]));
	const others = [...Object.values(m.gap), m.unknown, m.sampleData, m.records.where, m.boards.where].map(flat);
	return elements(elements(body, 'main')[0] ?? body)
		.filter((e) => /\b(claim|unknown|note)\b/.test(e.attributes.class ?? '') && e.attributes['data-seen'] === undefined)
		.map((e) => flat(textOf(e)))
		.filter((words) => words !== '' && !others.includes(words))
		.flatMap((words) => (whole.has(words) ? [whole.get(words)!] : words.split(/(?<=[.。])/)))
		.filter((words) => !said.includes(words) && !said.includes(whole.get(words) ?? words));
}
