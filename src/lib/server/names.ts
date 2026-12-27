import type { Locale } from '../contracts/locales.ts';
import type { NameIndex } from '../contracts/names.ts';
import type { EntityRef } from '../contracts/web.ts';
import { AXES_OF, type RecordType } from '../records/model.ts';
import { textsOf } from './read-model/read.ts';
import type { PageSource } from './read-model/source.ts';

/** Every thing that a record can be about. A recipe is called by its product, as on its page. */
export async function readNames(source: PageSource, locale: Locale): Promise<NameIndex> {
	const types = Object.keys(AXES_OF) as RecordType[];
	const refs = (await Promise.all(types.map(async (type) => (await source.ids(type)).map((id): EntityRef => ({ type, id }))))).flat();
	const { texts, products } = await textsOf(source, refs.map((ref) => ({ ref })), [], locale);
	const names = new Map(texts.flatMap((t) => (t.field === 'name' && t.part === null ? [[`${t.ref.type}:${t.ref.id}`, t]] : [])));
	const outputs = new Map(products.map((p) => [p.recipe, p.output]));
	const rowOf = (ref: EntityRef): NameIndex['names'][RecordType][number] => {
		const called = ref.type === 'recipe' ? outputs.get(ref.id) : ref;
		const name = called && names.get(`${called.type}:${called.id}`);
		return name ? [ref.id, name.text, ...(name.fallback ? [name.fallback] : [])] as [string, string, Locale?] : [ref.id];
	};
	return {
		language: locale,
		names: Object.fromEntries(types.map((type) => [type, refs.filter((r) => r.type === type).map(rowOf)])) as NameIndex['names']
	};
}
