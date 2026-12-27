import type { Locale } from '../contracts/locales.ts';
import type { NameIndex, NameRow } from '../contracts/names.ts';
import { CLASSIFICATION_KINDS, type EntityRef } from '../contracts/web.ts';
import { AXES_OF, type RecordType } from '../records/model.ts';
import { textsOf } from './read-model/read.ts';
import type { PageSource } from './read-model/source.ts';

/** Every thing that a record can be about. A recipe is called by its product, as on its page. */
export async function readNames(source: PageSource, locale: Locale): Promise<NameIndex> {
	const types = Object.keys(AXES_OF) as RecordType[];
	const things = (await Promise.all(types.map(async (type) => (await source.things(type)).map((thing) => ({ ref: { type, id: thing.id } as EntityRef, ...thing }))))).flat();
	const classes = [...new Map(things.flatMap((t) => t.classes.map((c) => [`${c.kind}|${c.label}`, c]))).values()];
	const mentioned = [things.map(({ ref }) => ({ ref })), classes.map(({ label }) => ({ state: 'resolved', label }))];
	const { texts, products, labels } = await textsOf(source, mentioned, [], locale);

	const names = new Map(texts.flatMap((t) => (t.field === 'name' && t.part === null ? [[`${t.ref.type}:${t.ref.id}`, t]] : [])));
	const outputs = new Map(products.map((p) => [p.recipe, p.output]));
	// Two of one kind with the same name are one choice: nobody could tell them apart. One without a name is none.
	const labelled = new Map(labels.map((l) => [l.label, l]));
	const named = classes
		.toSorted((a, b) => CLASSIFICATION_KINDS.indexOf(a.kind) - CLASSIFICATION_KINDS.indexOf(b.kind) || a.label - b.label)
		.flatMap(({ kind, label }) => {
			const word = labelled.get(label);
			return word ? [{ kind, label, word, key: `${kind}|${word.text}` }] : [];
		});
	const choices = [...new Map(named.map((c) => [c.key, c])).values()];
	const places = new Map(named.map((c) => [`${c.kind}|${c.label}`, choices.findIndex(({ key }) => key === c.key)]));

	const rowOf = ({ ref, classes }: (typeof things)[number]): NameRow => {
		const called = ref.type === 'recipe' ? outputs.get(ref.id) : ref;
		const name = called && names.get(`${called.type}:${called.id}`);
		const categories = [...new Set(classes.flatMap((c) => places.get(`${c.kind}|${c.label}`) ?? []))].sort((a, b) => a - b);
		return [ref.id, categories, ...(name ? [name.text, ...(name.fallback ? [name.fallback] : [])] : [])] as NameRow;
	};
	return {
		language: locale,
		categories: choices.map(({ kind, word }) => ({ kind, name: word.text, ...(word.fallback && { language: word.fallback }) })),
		names: Object.fromEntries(types.map((type) => [type, things.filter((t) => t.ref.type === type).map(rowOf)])) as NameIndex['names'],
		emotes: things.flatMap((t) => (t.emote ? [t.id] : []))
	};
}
