import { chooseTexts } from '../../contracts/dialogue.ts';
import { conceal } from '../../contracts/conceal.ts';
import { referencesOf, type ReferenceRow } from '../../contracts/references.ts';
import type { Locale } from '../../contracts/locales.ts';
import { isQuestLink } from '../../contracts/quest-relations.ts';
import { methodsOf } from '../../item-facts.ts';
import type { ItemSystems } from '../../contracts/systems.ts';
import type {
	EntityRef,
	KindRow,
	LabelRow,
	Target,
	TemplateRow,
	WebEntity,
	WebProjection,
} from '../../contracts/web.ts';
import { cutBacklinks, cutItem, cutQuest, entityKey, inIdOrder, inLocale, textKey } from './lists.ts';
import type { FilteredList } from '../../filters.ts';
import { openingsIn, type OpeningRecords } from './openings.ts';
import { songsIn, type SongRecord } from './songs.ts';
import { tileRowsIn, type TileRows } from './tiles.ts';
import { heldIn, holdersIn, isErrand, labelsIn, outlineOf, rawRows, type OutlineRow } from './outline.ts';
import type { ErrandList, InLocale, PageText } from './read.ts';
import { createNameSearch, type NameSearch } from './search.ts';
import { allBrings } from './quest-brings.ts';
import type { Backlink, CharacterDetail, EntityFacts, ItemDetail, Made, PageSource, QuestDetail, QuestOutline, RecordType, ResultFacts, Window, Words, WordsWanted } from './source.ts';

type Index = {
	/** Of one thing. Chosen when it is asked for: a page shows a few of many thousand. */
	textsOf: (key: string) => PageText[] | undefined;
	templates: Map<string, InLocale<TemplateRow>[]>;
	labels: Map<string, InLocale<LabelRow>>;
	kinds: Map<string, InLocale<KindRow>>;
};

/** In an errand list, even if the list has no name. `not_given`: the export does not have the field. */
const isName = (t: PageText) => t.field === 'name' && t.part === null;

export function entityFactsOf(e: WebEntity): Omit<EntityFacts, 'ref'> {
	const made = e.type === 'recipe' ? e.output : null;
	return { errand: isErrand(e), output: made?.state === 'resolved' ? made.ref : made?.state === 'not_shown' ? made.state : null };
}
export function resultFactsOf(e: WebEntity): Omit<ResultFacts, 'ref'> {
	const item = e.type === 'item' ? e : null;
	return {
		kind: item?.kind ?? null,
		categories: (item?.classification ?? []).map((c) => c.label).filter((l) => l.state === 'resolved'),
		methods: item ? methodsOf(item) : [],
		quest: e.type === 'quest' ? { questKind: e.questKind, giver: e.giver } : null
	};
}

type Published = Pick<WebProjection, 'entities' | 'shops'>;
/** What names what. `isNamed`: it has a name in any language, as `named` of a shop says. */
export function relationsIn(published: Published, entityOf: (ref: EntityRef) => WebEntity | undefined, isNamed: (key: string) => boolean) {
	/** Made when the first page asks for them. */
	let allReferences: ReferenceRow[] | undefined;
	const referenceRows = () => (allReferences ??= referencesOf(published.entities));
	let references: Map<string, ReferenceRow[]> | undefined;
	const referencesTo = (ref: EntityRef) =>
		(references ??= Map.groupBy(referenceRows(), (r) => entityKey(r.to))).get(entityKey(ref)) ?? [];
	const backlinksOf = (ref: EntityRef) =>
		Object.fromEntries(
			[...Map.groupBy(referencesTo(ref), (r) => r.kind)].map(([kind, rows]) => [
				kind,
				rows.map(({ from, state, condition, listPosition }): Backlink => ({ ref: from, state, condition, at: listPosition }))
			])
		);
	const isNamedShop = ({ merchant }: (typeof published.shops)[number]) => merchant.state === 'resolved' && isNamed(entityKey(merchant.ref));
	const makesOf = (item: Extract<WebEntity, { type: 'item' }>): Made[] => {
		const used = new Set(item.uses.flatMap((u) => (u.use === 'craft' && u.target.state === 'resolved' ? entityKey(u.target.ref) : [])));
		return referencesTo(item).flatMap(({ kind, from, state, condition }) => {
			if (kind !== 'recipe' && kind !== 'building') return [];
			const output = kind === 'building' ? from : entityFactsOf(entityOf(from)!).output;
			return { ref: from, kind, output, state, condition, listed: output !== null && output !== 'not_shown' && used.has(entityKey(output)) };
		});
	};
	const detailOf = (ref: EntityRef, window: Window): ItemDetail | QuestDetail | CharacterDetail | undefined => {
		const e = entityOf(ref);
		if (e?.type !== 'item' && e?.type !== 'quest' && e?.type !== 'character') return undefined;
		const own = published.shops.map((s) => s.merchant.state === 'resolved' && entityKey(s.merchant.ref) === entityKey(e));
		const more = {
			backlinks: cutBacklinks(e.type === 'item' ? { ...backlinksOf(e), recipe: [], building: [] } : backlinksOf(e), window),
			shops: own.includes(true) ? published.shops.map(({ stock }, position) => ({ position, offers: stock.length, own: own[position]!, named: isNamedShop(published.shops[position]!) })) : []
		};
		return { ...(e.type === 'item' ? { ...cutItem(e, window), makes: makesOf(e) } : e.type === 'quest' ? cutQuest(e, window) : { type: 'character', rest: e }), ...more };
	};
	return { referenceRows, referencesTo, isNamedShop, detailOf };
}

/** A whole projection, kept in memory. For the sample, the test site, and to compare other sources with. `concealed`: `conceal` was done before. */
export function createMemorySource(projection: WebProjection, { concealed = false } = {}): PageSource {
	const published = concealed ? projection : conceal({ entities: projection.entities, shops: projection.shops, dialogues: projection.dialogues });
	const entities = new Map(published.entities.map((e) => [entityKey(e), e]));
	const entityOf = (ref: EntityRef) => entities.get(entityKey(ref));
	const progressions = published.entities.filter((e) => e.type === 'progression');
	const quests = published.entities.filter((e) => e.type === 'quest');

	const textsBy = Map.groupBy(projection.texts, (t) => entityKey(t.ref));
	const indexes = new Map<Locale, Index>();
	const indexOf = (locale: Locale): Index => {
		let index = indexes.get(locale);
		if (!index) {
			const chosen = new Map<string, PageText[]>();
			index = {
				textsOf: (key) => {
					if (!chosen.has(key) && textsBy.has(key)) chosen.set(key, [...inLocale(textsBy.get(key)!, locale, textKey).values()]);
					return chosen.get(key);
				},
				templates: Map.groupBy(inLocale(projection.templates, locale, textKey).values(), (t) => entityKey(t.ref)),
				labels: inLocale(projection.labels, locale, (row) => String(row.label)),
				kinds: inLocale(projection.kinds, locale, (row) => row.questKind)
			};
			indexes.set(locale, index);
		}
		return index;
	};
	const facts = (refs: EntityRef[]): EntityFacts[] =>
		refs.flatMap(({ type, id }) => {
			const e = entityOf({ type, id });
			return e ? [{ ref: { type, id }, ...entityFactsOf(e) }] : [];
		});
	const words = ({ own, named, labels, kinds }: WordsWanted, locale: Locale): Words => {
		const index = indexOf(locale);
		return {
			texts: [
				...own.flatMap((ref) => index.textsOf(entityKey(ref)) ?? []),
				...named.flatMap((ref) => index.textsOf(entityKey(ref))?.filter(isName) ?? [])
			],
			templates: own.flatMap((ref) => index.templates.get(entityKey(ref)) ?? []),
			labels: labels.flatMap((label) => index.labels.get(String(label)) ?? []),
			kinds: kinds.flatMap((kind) => index.kinds.get(kind) ?? []),
			withheld: [...own, ...named].flatMap((ref) => (entityOf(ref)?.nameWithheld ? ref.id : [])),
			notShown: []
		};
	};

	const withName = new Set(projection.texts.flatMap((t) => (t.field === 'name' && t.part === null ? entityKey(t.ref) : [])));
	const { referenceRows, referencesTo, isNamedShop, detailOf } = relationsIn(published, entityOf, (key) => withName.has(key));
	const giverOf = (ref: EntityRef): Target => {
		const quest = entityOf(ref);
		return quest?.type === 'quest' ? quest.giver : { state: 'not_given' };
	};
	const outlines = new Map<FilteredList, OutlineRow[]>();
	let openings: OpeningRecords | undefined;
	let songs: SongRecord[] | undefined;
	let tiles: TileRows | undefined;
	let search: NameSearch | undefined;
	return {
		release: projection.release,
		/** Made with the first search and kept. */
		get search() {
			return (search ??= createNameSearch({ ...projection, entities: published.entities }));
		},
		resultFacts: async (refs) =>
			refs.flatMap(({ type, id }) => {
				const e = entityOf({ type, id });
				return e ? { ref: { type, id }, ...resultFactsOf(e) } : [];
			}),
		detail: async (ref, window) => detailOf(ref, window),
		items: async (ids, window) => ids.flatMap((id) => (detailOf({ type: 'item', id }, window) as ItemDetail | undefined) ?? []),
		entities: async (refs) => refs.flatMap((ref) => entityOf(ref) ?? []),
		facts: async (refs) => facts(refs),
		words: async (wanted, locale) => words(wanted, locale),
		names: async ({ type, questKind, giver, ids }, locale, offset, limit) => {
			const all = published.entities.filter(
				(e) =>
					e.type === type &&
					(questKind === undefined || (e.type === 'quest' && e.questKind === questKind)) &&
					(giver === undefined || (e.type === 'quest' && e.giver.state === 'resolved' && e.giver.ref.id === giver)) &&
					(ids === undefined || ids.includes(e.id))
			);
			const { textsOf } = indexOf(locale);
			const { named = [], nameless = [], withheld = [] } = Object.groupBy(all, (e) =>
				e.nameWithheld ? 'withheld' : textsOf(entityKey(e))?.some(isName) ? 'named' : 'nameless'
			);
			const listed = [...named, ...nameless].map((e) => e.id);
			return { total: listed.length, named: named.length, withheld: withheld.length, ids: listed.slice(offset, offset + limit), notShown: [] };
		},
		// Only a store has operators.
		notShown: async () => false,
		things: async (type) =>
			published.entities.flatMap((e) => {
				if (e.type !== type) return [];
				const item = e.type === 'item' ? e : null;
				const classes = (item?.classification ?? []).flatMap(({ kind, label }) => ('label' in label ? [{ kind, label: label.label }] : []));
				return [{ id: e.id, classes, emote: item?.systems?.emote !== undefined }];
			}),
		itemMethods: async () => published.entities.flatMap((e) => (e.type === 'item' ? [{ id: e.id, methods: methodsOf(e) }] : [])),
		allNames: async (type, locale) =>
			[...textsBy.keys()].flatMap((key) => indexOf(locale).textsOf(key)!).flatMap(({ ref, text, fallback, ...t }) => (ref.type === type && t.field === 'name' && t.part === null ? [{ id: ref.id, text, fallback }] : [])),
		count: async (type) => published.entities.filter((e) => e.type === type).length,
		questOutline: async () => {
			const kinds: QuestOutline['kinds'] = {};
			const givers = new Map<string, number>();
			const goals: QuestOutline['goals'] = {};
			const giving: QuestOutline['giving'] = {};
			const characterOf = new Map(progressions.map((p) => [p.id, p.character]));
			for (const { id, questKind, giver, objectives, rewards } of quests) {
				const given = rewards.flat().flatMap((s) => (s.kind === 'target' && !s.conditional && s.target.state === 'resolved' ? [entityOf(s.target.ref)] : [])).flatMap((e) => (e?.type === 'item' && e.kind ? [e.kind] : []));
				for (const kind of new Set(given)) (giving[kind] ??= []).push(id);
				for (const kind of new Set(objectives.map((o) => o.kind))) (goals[kind] ??= []).push(id);
				kinds[questKind] = (kinds[questKind] ?? 0) + 1;
				if (giver.state === 'resolved' && giver.ref.type === 'character') givers.set(giver.ref.id, (givers.get(giver.ref.id) ?? 0) + 1);
			}
			return {
				kinds,
				givers: [...givers].map(([id, count]) => ({ id, quests: count })).sort((a, b) => inIdOrder(a.id, b.id)),
				links: referenceRows().flatMap(({ kind, from, to }) => (isQuestLink(kind) ? [{ kind, from: from.id, to: to.id }] : [])),
				levels: quests.filter((q) => q.progressions.length > 0).map((q) => q.id),
				days: quests.filter((q) => (q.calendarGuidance?.value ?? []).length > 0).map((q) => q.id),
				goals,
				recipes: quests.filter((q) => (q.recipeUnlocks?.value ?? []).length > 0).map((q) => q.id),
				giving,
				brings: allBrings(quests.map(({ id, giver, rewards, progressions: own }) => ({ id, giver, rewards: rewards.flat(), levels: own.flatMap(({ target, level }) => (target.state === 'resolved' ? [{ level, character: characterOf.get(target.ref.id) ?? { state: 'not_given' as const } }] : [])) })))
			};
		},
		records: async <T extends RecordType>(type: T, offset: number, limit: number) => {
			const all = published.entities.filter((e): e is Extract<WebEntity, { type: T }> => e.type === type);
			return { total: all.length, rows: all.slice(offset, offset + limit) };
		},
		progressions: async () => progressions,
		progressionRecords: async (ids) =>
			ids.flatMap((id) => {
				const record = entityOf({ type: 'progression', id });
				return record?.type === 'progression'
					? [
							{
								record,
								aims: referencesTo(record).flatMap((r) => (r.kind === 'quest' ? [r.from] : [])),
								festivalQuests: referencesTo(record).flatMap((r) => (r.kind === 'festival_quest' ? [{ ref: r.from, state: r.state, giver: giverOf(r.from) }] : []))
							}
						]
					: [];
			}),
		errandOutline: async () => quests.filter(isErrand).map(({ id, errandGroup }) => ({ id, list: errandGroup })),
		errands: async (ids) =>
			ids.flatMap((id): ErrandList['errands'] => {
				const quest = entityOf({ type: 'quest', id });
				if (quest?.type !== 'quest') return [];
				const { questKind, objectives, rewards } = quest;
				return [
					{
						ref: { type: 'quest', id },
						questKind,
						objectives: objectives.map(({ position, kind, target, targetTags, quantity, things, numbers, named }) => ({
							position,
							kind,
							target,
							targetTags,
							quantity,
							things,
							numbers,
							...(named && { named })
						})),
						rewards
					}
				];
			}),
		systemItems: async (system, offset, limit) => {
			const all = published.entities.flatMap((e) => {
				const own = e.type === 'item' ? e.systems?.[system] : undefined;
				return own === undefined ? [] : [{ id: e.id, systems: { [system]: own } as ItemSystems }];
			});
			return { total: all.length, rows: all.slice(offset, offset + limit) };
		},
		systemsOf: async (system, ids) =>
			ids.flatMap((id) => {
				const e = entityOf({ type: 'item', id });
				const own = e?.type === 'item' ? e.systems?.[system] : undefined;
				return own === undefined ? [] : [{ id, systems: { [system]: own } as ItemSystems }];
			}),
		goods: async (ids, rows) =>
			ids.flatMap((id) => {
				const e = entityOf({ type: 'item', id });
				if (e?.type !== 'item') return [];
				const first = <T>(all: T[]) => ({ total: all.length, rows: all.slice(0, rows) });
				const paid = (condition: boolean) =>
					first(
						e.uses
							.filter((u) => u.use === 'buy' && (u.match === 'tags') === condition)
							.map(({ target, merchant, quantity, purchaseQuantity }) => ({ target, merchant, quantity, purchaseQuantity }))
					);
				return {
					id,
					buy: first(e.acquisition.filter((a) => a.method === 'buy').map(({ via, quantity, costs, gives }) => ({ via, quantity, costs, ...(gives && { gives }) }))),
					sell: e.sell,
					exchange: paid(false),
					exchange_condition: paid(true)
				};
			}),
		sales: async (ids) =>
			ids.flatMap((id) => {
				const e = entityOf({ type: 'item', id });
				return e?.type === 'item' ? [{ id, sell: e.sell }] : [];
			}),
		outline: async (list) => {
			const known = outlines.get(list);
			if (known) return known;
			const rows = rawRows(list, published);
			const outline = outlineOf(rows, words({ own: [], named: [], labels: labelsIn(rows), kinds: [] }, 'en').labels);
			outlines.set(list, outline);
			return outline;
		},
		holders: async (relation, ids) => holdersIn(relation, ids, published),
		held: async (relation, ids) => heldIn(relation, ids, published),
		shopOutline: async () => published.shops.map((shop, position) => ({ position, named: isNamedShop(shop), currencies: shop.currencies, stock: shop.stock })),
		collectionOutline: async () => published.entities.flatMap((e) => (e.type === 'collection' ? { id: e.id, kind: e.kind, categories: e.categories, groups: e.groups } : [])),
		openings: async () => (openings ??= openingsIn(published.entities)),
		songs: async () => (songs ??= songsIn(published.entities, projection.texts)),
		tiles: async () => (tiles ??= tileRowsIn(published.entities, projection)),
		shops: async (positions) => positions.flatMap((position) => published.shops[position] ?? []),
		withDialogue: async (ids) => ids.filter((id) => published.dialogues.some((d) => d.quest === id)),
		dialogue: async (id, locale) => {
			const dialogue = published.dialogues.find((d) => d.quest === id);
			return dialogue ? { dialogue, texts: chooseTexts(projection.dialogueTexts.filter((t) => t.quest === id), dialogue.texts, locale) } : null;
		}
	};
}
