/** What a thing takes after it is there, and the numbers that the game puts into its text. */
import type { ItemNeed, ItemNeeds } from '../../src/lib/contracts/item-needs.ts';
import { claimReader, type Resolver } from './claims.ts';
import type { ItemNeedsSource } from './item-needs-source.ts';
import { Rejected } from './problems.ts';

export function itemNeedsReader(resolver: Resolver) {
	const { slot } = claimReader(resolver);
	const where = 'items[].takes[]';
	type Part = NonNullable<ItemNeedsSource['takes']>[number]['goals'][number]['parts'][number];
	const slotOf = ({ matches, quantity, ...part }: Part) => {
		// A material is one thing, some to choose from or a condition, and never without a number.
		if (Number(part.reference_state !== null) + Number(part.choice !== null) + Number(part.tag_refs.length > 0) !== 1) throw new Rejected('entry_names_two_things', where);
		if ((matches !== null) !== part.tag_refs.length > 0) throw new Rejected('matches_contradict_their_state', where);
		if (quantity === 0) throw new Rejected('link_counts_nothing', where);
		const read = slot(part, quantity, where);
		return read.kind === 'condition' ? { ...read, matches: matches!.map((id) => resolver.target('resolved', id, where, 'item')) } : read;
	};
	return (raw: ItemNeedsSource): ItemNeeds => {
		const all = (raw.takes ?? []).flatMap((setting) =>
			setting.goals.map(({ goal, parts }): ItemNeed => {
				if (parts.length === 0) throw new Rejected('value_contradicts_its_state', where);
				return { goal, slots: parts.map(slotOf) };
			})
		);
		// Settings that say the same need no line each.
		const needs = all.filter((n, i) => all.findIndex((o) => JSON.stringify(o) === JSON.stringify(n)) === i);
		return needs.length > 0 ? { needs } : {};
	};
}

/** The numbers for the gaps of a text, by the name of the gap. One that differs between the settings of a thing stays a gap. */
export function numbersOfText(all: ItemNeedsSource['text_numbers']): Map<string, string> {
	const known = new Map<string, Set<number>>();
	for (const { name, value, in_text } of (all ?? []).flatMap((s) => s.numbers)) if (in_text) known.set(name, (known.get(name) ?? new Set()).add(value));
	return new Map([...known].flatMap(([name, values]) => (values.size === 1 ? [[name, String([...values][0])] as const] : [])));
}

/** A text of the glossary with the numbers of a thing. `word`: the same for the same text with the same numbers. */
export type Told = { key: string; word: string; numbers: Map<string, string> };
/** Each once. A text that only counts to 0 says nothing: a young tree does not rest "for 0 days". */
export function toldAt(all: ItemNeedsSource['inspect_numbers']): Told[] {
	const found = new Map<string, Told>();
	for (const { text_key: key, numbers } of (all ?? []).flatMap((s) => s.texts)) {
		if (numbers.length === 0) throw new Rejected('value_contradicts_its_state', 'items[].inspect_numbers[]');
		if (numbers.every((n) => n.value === 0)) continue;
		const pairs = numbers.map(({ name, value }) => [name, String(value)] as const);
		const word = `item|${key}|${JSON.stringify(pairs)}`;
		found.set(word, { key, word, numbers: new Map(pairs) });
	}
	return [...found.values()];
}
/** What one reads at a thing, without the texts that have numbers: they are said with them. */
export function withoutNumbers<T extends { texts: { text_key: string | null }[] }>(texts: T[] | null | undefined, numbers: ItemNeedsSource['inspect_numbers']) {
	const said = new Set((numbers ?? []).flatMap((s) => s.texts.map((t) => t.text_key)));
	return said.size === 0 ? texts : texts?.map((s) => ({ ...s, texts: s.texts.filter((t) => t.text_key === null || !said.has(t.text_key)) }));
}
