import type { AssetIndex } from '../../contracts/assets.ts';
import type { Locale } from '../../contracts/locales.ts';
import { ITEM_KINDS, type ItemKind, type LabelRef, type Target } from '../../contracts/web.ts';
import { MAX_RESULTS } from '../../search-address.ts';
import { textsOf, type ItemPage, type PageTexts } from './read.ts';
import type { PageSource } from './source.ts';
import { tilesFrom } from './tiles.ts';

type Thing = { target: Target };
/** What leads from one thing to others: to those of its set, and from a dye to what takes it. The list has all of them, a card only the first. */
export type Goes = {
	/** `key`: what the list is asked for with. `total`: with the thing itself. null: the release names no set that a reader knows. */
	set: { key: string; name: LabelRef; total: number; things: Thing[] } | null;
	/** Of a dye, by what they are. None: nothing is known to take it. */
	takers: { kind: ItemKind; total: number; things: Thing[] }[];
	texts: PageTexts;
};
/** Two rows of pictures. */
export const SHOWN = 10;

/** One of each part before a second one of any: a hat, a shirt and shoes and not ten shirts. What is like the thing itself comes last. */
export function oneOfEach(ids: string[], partOf: (id: string) => number | null, own: number | null = null): string[] {
	const parts = [...Map.groupBy(ids, partOf)].sort(([a], [b]) => Number(a === own) - Number(b === own)).map(([, all]) => all);
	return Array.from({ length: Math.max(0, ...parts.map((p) => p.length)) }, (_, i) => parts.flatMap((p) => p[i] ?? [])).flat();
}

/** null: nothing leads on from it. */
export async function readGoes(source: PageSource, item: Pick<ItemPage, 'id' | 'classification'>, locale: Locale, pictures: AssetIndex['pictures'], most = SHOWN): Promise<Goes | null> {
	const { sorts, takers } = tilesFrom(await source.tiles());
	const partOf = (id: string) => sorts.get(id)?.part ?? null;
	/** Those that readers may see, with a name. */
	const readable = async (query: { categories: string[]; only?: string[] }) =>
		(await source.search.find({ text: '', method: null, types: ['item'], locale, offset: 0, limit: MAX_RESULTS, bare: true, ...query })).hits.map((h) => h.ref.id);
	const chosen = (ids: string[]) => {
		const { yes = [], no = [] } = Object.groupBy(ids.filter((id) => id !== item.id), (id) => (pictures[`item|${id}`]?.length ? 'yes' : 'no'));
		return [...oneOfEach(yes, partOf, partOf(item.id)), ...oneOfEach(no, partOf, partOf(item.id))].slice(0, most).map((id): Thing => ({ target: { state: 'resolved', ref: { type: 'item', id } } }));
	};

	const own = item.classification.flatMap(({ kind, label }) => (kind === 'series' && 'label' in label ? label.label : []))[0];
	const series = own === undefined ? undefined : (await source.search.categories()).find((c) => c.kind === 'series' && c.label === own && !c.nameless);
	const members = series ? await readable({ categories: [series.key] }) : [];
	const set = series && members.length > 1 ? { key: series.key, name: { state: 'resolved', label: series.label } as const, total: members.length, things: chosen(members) } : null;

	const taking = takers(item.id);
	const byKind = Map.groupBy(taking.length > 0 ? await readable({ categories: [], only: taking }) : [], (id) => sorts.get(id)?.kind ?? 'other');
	const kinds = ITEM_KINDS.flatMap((kind) => (byKind.has(kind) ? { kind, total: byKind.get(kind)!.length, things: chosen(byKind.get(kind)!) } : []));
	if (!set && kinds.length === 0) return null;
	return { set, takers: kinds, texts: await textsOf(source, [set, kinds], [], locale) };
}
