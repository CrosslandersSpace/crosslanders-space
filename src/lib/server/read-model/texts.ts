import type { EntityRef, TextRow } from '../../contracts/web.ts';
import { entityKey, inIdOrder } from './lists.ts';
import type { PageTexts, Place } from './read.ts';
import type { EntityFacts, Words, WordsWanted } from './source.ts';

/* Which texts a page needs, and how they reach it. */

/** The names, labels and kinds that a page mentions. `own`: entities whose texts are all shown. */
export function mentionsIn(content: unknown, own: EntityRef[]) {
	const refs = new Map<string, EntityRef>();
	const labels = new Set<number>();
	const kinds = new Set<string>();
	const visit = (value: unknown): void => {
		if (typeof value !== 'object' || value === null) return;
		if ('ref' in value) {
			const { type, id } = value.ref as EntityRef;
			refs.set(`${type}|${id}`, { type, id });
		}
		if ('label' in value && typeof value.label === 'number') labels.add(value.label);
		if ('questKind' in value) kinds.add(String(value.questKind));
		for (const inner of Object.values(value)) visit(inner);
	};
	visit(content);
	// Sorted, because the fields of a record come in another order from a database.
	return {
		own: new Map(own.map((ref) => [entityKey(ref), ref])),
		refs: new Map([...refs].sort(([a], [b]) => (a < b ? -1 : 1))),
		labels: [...labels].sort((a, b) => a - b),
		kinds: [...kinds].sort()
	};
}
type Mentions = ReturnType<typeof mentionsIn>;
type Facts = Map<string, EntityFacts>;

export const allMentioned = ({ own, refs }: Mentions) => [...new Map([...refs, ...own]).values()];
const productsOf = (mentions: Mentions, facts: Facts) =>
	allMentioned(mentions).flatMap((ref) => {
		const output = facts.get(entityKey(ref))?.output;
		return output && output !== 'not_shown' ? [{ recipe: ref.id, output }] : [];
	});

export function wordsWanted(mentions: Mentions, facts: Facts): WordsWanted {
	const named = new Map(mentions.refs);
	// A recipe is called by its product.
	for (const { output } of productsOf(mentions, facts)) named.set(entityKey(output), output);
	for (const key of mentions.own.keys()) named.delete(key);
	// A tutorial is called by the beginning of its first text.
	const called = [...named].filter(([, ref]) => ref.type === 'tutorial');
	for (const [key] of called) named.delete(key);
	return {
		own: [...mentions.own.values(), ...called.map(([, ref]) => ref)],
		named: [...named.values()],
		labels: mentions.labels,
		kinds: mentions.kinds
	};
}

const byPart = <Row extends Pick<TextRow, 'part' | 'field'>>(a: Row, b: Row) => {
	const [x, y] = [a, b].map(({ part, field }) => `${part?.kind ?? ''}|${String(part?.position ?? 0).padStart(9, '0')}|${field}`);
	return x! < y! ? -1 : x! > y! ? 1 : 0;
};

/** The same order whatever order the source has. */
export function pageTexts(
	mentions: Mentions,
	facts: Facts,
	wanted: WordsWanted,
	words: Words,
	places: Map<string, Place>
): PageTexts {
	const inOrder = <Row extends Pick<TextRow, 'ref' | 'part' | 'field'>>(refs: EntityRef[], rows: Row[]) => {
		const byEntity = Map.groupBy(rows, (row) => entityKey(row.ref));
		return refs.flatMap((ref) => byEntity.get(entityKey(ref))?.sort(byPart) ?? []);
	};
	return {
		texts: inOrder([...wanted.own, ...wanted.named], words.texts),
		templates: inOrder(wanted.own, words.templates),
		labels: wanted.labels.flatMap((label) => words.labels.find((row) => row.label === label) ?? []),
		kinds: wanted.kinds.flatMap((kind) => words.kinds.find((row) => row.questKind === kind) ?? []),
		withheld: [...wanted.own, ...wanted.named].flatMap(({ id }) => (words.withheld.includes(id) ? id : [])),
		notShown: {
			names: [
				...words.notShown.flatMap((t) => (t.name ? t.id : [])),
				...allMentioned(mentions).flatMap((ref) => (facts.get(entityKey(ref))?.output === 'not_shown' ? ref.id : []))
			].sort(inIdOrder),
			texts: [...mentions.own.values()].some(({ id }) => words.notShown.some((t) => t.id === id))
		},
		errands: allMentioned(mentions).flatMap((ref) => (facts.get(entityKey(ref))?.errand ? [ref.id] : [])),
		products: productsOf(mentions, facts),
		places: [...mentions.refs.values()].flatMap((ref) => (ref.type === 'progression' && places.get(ref.id)) || [])
	};
}
export const factsByKey = (facts: EntityFacts[]): Facts => new Map(facts.map((f) => [entityKey(f.ref), f]));
