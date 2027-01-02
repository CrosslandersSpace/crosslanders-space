import type { Locale } from '../contracts/locales.ts';
import type { NamedCategory, NameIndex, NameRow } from '../contracts/names.ts';
import { CLASSIFICATION_KINDS, type EntityRef } from '../contracts/web.ts';
import { AXES_OF, type RecordType } from '../records/model.ts';
import { textsOf } from './read-model/read.ts';
import type { PageSource } from './read-model/source.ts';

/**
 * Every thing that a record can be about. A recipe is called by its product, as on its page. The languages take the
 * place of each other as on every page: `textsOf` gives a text in the first of `languagesFor` that has it.
 */
export async function readNames(source: PageSource, locale: Locale): Promise<NameIndex> {
	const types = Object.keys(AXES_OF) as RecordType[];
	const all = (await Promise.all(types.map(async (type) => (await source.things(type)).map((thing) => ({ ref: { type, id: thing.id } as EntityRef, ...thing }))))).flat();
	const mentioned = all.map(({ ref, classes }) => ({ ref, classes: classes.map(({ label }) => ({ label })) }));
	const { texts, products, labels, withheld, notShown } = await textsOf(source, mentioned, [], locale);

	const outputs = new Map(products.map((p) => [p.recipe, p.output]));
	const calledBy = (ref: EntityRef) => (ref.type === 'recipe' ? outputs.get(ref.id) : ref);
	// A name that is withdrawn is as little for readers. What is withdrawn itself is not even among the things.
	const kept = new Set([...withheld, ...notShown.names]);
	const isWithheld = ({ ref }: { ref: EntityRef }) => kept.has(ref.id) || kept.has(calledBy(ref)?.id ?? '');
	const { shown = [], hidden = [] } = Object.groupBy(all, (t) => (isWithheld(t) ? 'hidden' : 'shown'));

	// Two of one kind with the same name are one choice: nobody could tell them apart.
	const labelled = new Map(labels.map((l) => [l.label, l]));
	const choices: NamedCategory[] = [];
	const places = new Map<string, number>();
	const classes = [...new Map(shown.flatMap((t) => t.classes.map((c) => [`${c.kind}|${c.label}`, c]))).values()];
	const known = new Map<string, number>();
	for (const { kind, label } of classes.toSorted((a, b) => CLASSIFICATION_KINDS.indexOf(a.kind) - CLASSIFICATION_KINDS.indexOf(b.kind) || a.label - b.label)) {
		const word = labelled.get(label);
		const key = word ? `${kind}|name|${word.text}` : `${kind}|label|${label}`;
		if (!known.has(key))
			known.set(key, choices.push({ kind, ...(word ? { name: word.text, ...(word.fallback && { language: word.fallback }) } : { label }) }) - 1);
		places.set(`${kind}|${label}`, known.get(key)!);
	}

	const names = new Map(texts.flatMap((t) => (t.field === 'name' && t.part === null ? [[`${t.ref.type}:${t.ref.id}`, t]] : [])));
	const rowOf = ({ ref, classes }: (typeof all)[number]): NameRow => {
		const called = calledBy(ref);
		const name = called && names.get(`${called.type}:${called.id}`);
		const categories = [...new Set(classes.map((c) => places.get(`${c.kind}|${c.label}`)!))].sort((a, b) => a - b);
		return [ref.id, categories, ...(name ? [name.text, ...(name.fallback ? [name.fallback] : [])] : [])] as NameRow;
	};
	const byType = <T>(things: typeof all, of: (thing: (typeof all)[number]) => T) =>
		Object.fromEntries(types.map((type) => [type, things.filter((t) => t.ref.type === type).map(of)])) as Record<RecordType, T[]>;
	return {
		language: locale,
		categories: choices,
		names: byType(shown, rowOf),
		withheld: byType(hidden, (t) => t.id),
		emotes: shown.flatMap((t) => (t.emote ? [t.id] : []))
	};
}
