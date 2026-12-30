import type { Locale } from '../contracts/locales.ts';
import type { EntityRef, WebEntity, WebProjection } from '../contracts/web.ts';
import { cutDetail, entityKey } from '../server/read-model/lists.ts';
import { createMemorySource, entityFactsOf, relationsIn } from '../server/read-model/memory.ts';
import type { CollectionOutline, EntityFacts, ItemDetail, PageSource, ProgressionOutline, Window } from '../server/read-model/source.ts';

/**
 * The page of an item without the records of all the others: by far the most pages are of one, and to open the whole
 * release for each took longer than everything else. What is asked for beyond this is answered by the whole release.
 */

/** So many that one is small. */
export const ITEM_GROUPS = 64;
export const itemFile = (id: string) => `items-${Number(id) % ITEM_GROUPS}` as const;
/** All that a page can say of each item, with its lists in full. */
export type ItemsFile = { id: string; detail: ItemDetail }[];
/** Of what is not in the file of the search. `held`: its own name is not for readers. */
type Other = EntityFacts & { held: boolean };
export type AroundFile = { others: Other[]; progressions: ProgressionOutline[]; collections: CollectionOutline[] };

const ALL: Window = { list: null, page: 1, size: Number.MAX_SAFE_INTEGER };

export function itemFilesOf({ entities, shops }: Pick<WebProjection, 'entities' | 'shops'>, isNamed: (key: string) => boolean): Map<ReturnType<typeof itemFile>, ItemsFile> {
	const byKey = new Map(entities.map((e) => [entityKey(e), e]));
	const { detailOf } = relationsIn({ entities, shops }, (ref) => byKey.get(entityKey(ref)), isNamed);
	const files = new Map(Array.from({ length: ITEM_GROUPS }, (_, i) => [itemFile(String(i)), [] as ItemsFile]));
	for (const e of entities) if (e.type === 'item') files.get(itemFile(e.id))!.push({ id: e.id, detail: detailOf(e, ALL) as ItemDetail });
	return files;
}
export const aroundOf = (entities: WebEntity[], isKnown: (key: string) => boolean): AroundFile => ({
	others: entities.flatMap((e) => (isKnown(entityKey(e)) ? [] : [{ ref: { type: e.type, id: e.id }, ...entityFactsOf(e), held: e.nameWithheld === true }])),
	progressions: entities.flatMap((e) => (e.type === 'progression' ? [{ id: e.id, progressionKind: e.progressionKind, character: e.character }] : [])),
	collections: entities.flatMap((e) => (e.type === 'collection' ? [{ id: e.id, kind: e.kind, categories: e.categories, groups: e.groups }] : []))
});

/** Those of which a page shows one at a time, and most of what is written is about them. */
const WRITTEN_APART: readonly string[] = ['item', 'quest'] satisfies EntityRef['type'][];
/** So many that one is small. */
export const TEXT_GROUPS = 8;
/** What is written of a thing beside its name. null: it is with all that is written of the others. */
export const textGroup = ({ type, id }: EntityRef): number | null => (WRITTEN_APART.includes(type) ? Number(id) % TEXT_GROUPS : null);
export const ownFile = (locale: Locale, group: number) => `own-${locale}-${group}` as const;
type Written = Pick<WebProjection, 'texts' | 'templates' | 'labels' | 'kinds'>;

export type ItemParts = {
	/** Of what the file of the search has. */
	lineOf(key: string): Omit<Other, 'ref'> | undefined;
	around(): Promise<AroundFile>;
	/** All names in this language, the labels, and what is written of things that are in no group. */
	said(): Promise<Written>;
	/** What is written of the things of a group. */
	own(group: number): Promise<Written>;
	items(file: ReturnType<typeof itemFile>): Promise<ItemsFile>;
};
export type ItemSource = Pick<PageSource, 'resultFacts' | 'detail' | 'items' | 'facts' | 'words' | 'progressions' | 'collectionOutline' | 'notShown'>;

export function itemSource({ lineOf, around, said, own, items }: ItemParts, locale: Locale, whole: () => Promise<PageSource>): ItemSource {
	let others: Promise<Map<string, Other>> | undefined;
	const opened = new Map<number | null, Promise<PageSource>>();
	/** `null`: what is in no group. One that did not come is asked for again. */
	const written = (group: number | null) => {
		if (!opened.has(group)) {
			const made = (group === null ? said() : own(group)).then((t) => createMemorySource({ ...NOTHING, ...t }, { concealed: true }));
			made.catch(() => opened.delete(group));
			opened.set(group, made);
		}
		return opened.get(group)!;
	};
	const linesOf = async (refs: EntityRef[]) => {
		const isKnown = refs.every((ref) => lineOf(entityKey(ref)));
		const more = isKnown ? null : await (others ??= around().then((a) => new Map(a.others.map((o) => [entityKey(o.ref), o])))).catch((problem) => ((others = undefined), Promise.reject(problem)));
		return refs.flatMap((ref) => {
			const line = lineOf(entityKey(ref)) ?? more?.get(entityKey(ref));
			return line ? [{ ref: { type: ref.type, id: ref.id }, errand: line.errand, output: line.output, held: line.held }] : [];
		});
	};
	return {
		detail: async (ref, window) => {
			if (ref.type !== 'item') return (await whole()).detail(ref, window);
			// Without the network it can be out of reach, while the whole release is here already.
			const some = await items(itemFile(ref.id)).catch(() => null);
			if (!some) return (await whole()).detail(ref, window);
			const found = some.find((i) => i.id === ref.id);
			return found && cutDetail(found.detail, window);
		},
		items: async (ids, window) => {
			const all = await Promise.all(ids.map((id) => items(itemFile(id)).catch(() => null)));
			if (all.includes(null)) return (await whole()).items(ids, window);
			return ids.flatMap((id, i) => all[i]!.flatMap((of) => (of.id === id ? [cutDetail(of.detail, window) as ItemDetail] : [])));
		},
		resultFacts: async (refs) => {
			// These two have more to say.
			if (refs.some((ref) => ref.type === 'item' || ref.type === 'quest')) return (await whole()).resultFacts(refs);
			return (await linesOf(refs)).map(({ ref }) => ({ ref, kind: null, categories: [], methods: [], quest: null }));
		},
		facts: async (refs) => (await linesOf(refs)).map(({ ref, errand, output }) => ({ ref, errand, output })),
		words: async (wanted, its) => {
			const refs = [...wanted.own, ...wanted.named];
			// The labels are here in English too; everything else only in this language.
			if (its !== locale && refs.length + wanted.kinds.length > 0) return (await whole()).words(wanted, its);
			const apart = Map.groupBy(wanted.own.filter((ref) => textGroup(ref) !== null), textGroup);
			const found = await Promise.all([
				written(null).then((all) => all.words(wanted, its)),
				...[...apart].map(async ([group, own]) => (await written(group)).words({ own, named: [], labels: [], kinds: [] }, its))
			]).catch(() => null);
			// Without the network one can be out of reach, while the whole release is here already.
			if (!found) return (await whole()).words(wanted, its);
			return { ...found[0]!, texts: found.flatMap((f) => f.texts), templates: found.flatMap((f) => f.templates), withheld: (await linesOf(refs)).flatMap((l) => (l.held ? l.ref.id : [])) };
		},
		progressions: async () => (await around()).progressions,
		collectionOutline: async () => (await around()).collections,
		// Only a store has operators.
		notShown: async () => false
	};
}
const NOTHING: WebProjection = { release: null, entities: [], shops: [], labels: [], kinds: [], templates: [], texts: [], textStates: [], dialogues: [], dialogueTexts: [] };
