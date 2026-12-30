import { ITEM_SYSTEMS, type ItemSystems } from '../contracts/systems.ts';
import type { EntityRef, WebEntity, WebProjection, WebShop } from '../contracts/web.ts';
import { WAYS, type FilteredList } from '../filters.ts';
import { cut, cutQuest, entityKey } from '../server/read-model/lists.ts';
import { createMemorySource } from '../server/read-model/memory.ts';
import type { OpeningRecords } from '../server/read-model/openings.ts';
import { heldIn, RELATIONS, type Held, type OutlineRow, type Relation } from '../server/read-model/outline.ts';
import type { SongRecord } from '../server/read-model/songs.ts';
import type { CharacterDetail, Cut, Goods, PageSource, QuestDetail, QuestOutline, ShopOutline, Window } from '../server/read-model/source.ts';

/**
 * The pages of the quests, the people and the guide without the records of all items, which are nine tenths of a
 * release. What the release itself answers is asked once, when the files are made, and cut by who needs it.
 */

type OtherType = Exclude<WebEntity['type'], 'item' | 'quest'>;
const OTHERS = Object.keys({
	guild_role: 0, landmark: 0, tournament: 0, tutorial: 0, announcement: 0, shared_goal: 0, bounty: 0, control: 0, setting: 0, sign: 0, chat_expression: 0, character: 0, recipe: 0, progression: 0, collection: 0
} satisfies Record<OtherType, 0>) as OtherType[];
/** So many that one is small. */
export const QUEST_GROUPS = 16;
export const questFile = (id: string) => `quests-${Number(id) % QUEST_GROUPS}` as const;
export type GuideFile = `kind-${OtherType}` | ReturnType<typeof questFile> | 'quests-friends' | `outline-${FilteredList}` | `system-${keyof ItemSystems}` | `held-${Relation}` | 'goods' | 'songs' | 'counts' | 'quest-outline' | 'errands' | 'openings' | 'shops' | 'levels';
/** These have the answer to a question in short. The file of all records has it too. */
export const hasOther = (name: string) => /^(items|kind|quests|outline|system|held|said|own)-|^(goods|songs|counts|quest-outline|errands|openings|shops|levels)$/.test(name);

/** `more`: what its page says beside the record itself, with its lists in full. */
type Kept<E extends WebEntity = WebEntity> = { entity: E; more?: Pick<QuestDetail, 'shops' | 'backlinks'> };
type Counts = { kinds: Record<string, number>; systems: Record<string, number>; /** The quests that have a dialogue. */ told: string[] };
type Levels = Awaited<ReturnType<PageSource['progressionRecords']>>;
type Errands = { outline: Awaited<ReturnType<PageSource['errandOutline']>>; rows: Awaited<ReturnType<PageSource['errands']>> };
/** In trade: as many rows of each kind as the list shows. */
const GOODS_ROWS = 3;
type Traded = { goods: Goods[]; sales: Awaited<ReturnType<PageSource['sales']>> };
type Shops = { outline: ShopOutline[]; shops: WebShop[] };

/** For each thing the records that name it, and those that it only meets a condition of. */
type Relations = [thing: string, named: string[], met: string[]][];
const relationOf = (rows: Held[]): Relations =>
	[...Map.groupBy(rows, (h) => h.thing)].map(([thing, all]) => [thing, all.flatMap((h) => (h.named ? h.id : [])), all.flatMap((h) => (h.named ? [] : h.id))]);

const ALL = Number.MAX_SAFE_INTEGER;
/** `projection`: without what no page may show. */
export async function guideFilesOf(projection: WebProjection): Promise<Map<GuideFile, unknown>> {
	const source = createMemorySource(projection, { concealed: true });
	const files = new Map<GuideFile, unknown>();
	const kept = async (e: WebEntity): Promise<Kept> => {
		if (e.type !== 'quest' && e.type !== 'character') return { entity: e };
		const { shops, backlinks } = (await source.detail({ type: e.type, id: e.id }, { list: null, page: 1, size: ALL })) as QuestDetail | CharacterDetail;
		return { entity: e, more: { shops, backlinks } };
	};
	const of = Map.groupBy(projection.entities, (e) => e.type);
	for (const type of OTHERS) files.set(`kind-${type}`, await Promise.all((of.get(type) ?? []).map(kept)));
	const quests = (of.get('quest') ?? []).filter((e) => e.type === 'quest');
	for (let n = 0; n < QUEST_GROUPS; n++) files.set(questFile(String(n)), await Promise.all(quests.filter((q) => questFile(q.id) === questFile(String(n))).map(kept)));
	// A person's page has all of theirs.
	files.set('quests-friends', quests.filter((q) => q.questKind === 'friendship_arc').map((entity): Kept => ({ entity })));
	for (const list of Object.keys(WAYS) as FilteredList[]) files.set(`outline-${list}`, await source.outline(list));
	const all = projection.entities.map((e) => e.id);
	for (const relation of RELATIONS) files.set(`held-${relation}`, relationOf(heldIn(relation, all, projection)));
	const systems: Counts['systems'] = {};
	for (const system of ITEM_SYSTEMS) {
		const { total, rows } = await source.systemItems(system, 0, ALL);
		systems[system] = total;
		files.set(`system-${system}`, rows);
	}
	const traded = async (list: 'goods' | 'sales') => (await source.outline(list)).map((r) => r.id);
	files.set('goods', { goods: await source.goods(await traded('goods'), GOODS_ROWS), sales: await source.sales(await traded('sales')) } satisfies Traded);
	files.set('counts', { kinds: Object.fromEntries([...of].map(([type, all]) => [type, all.length])), systems, told: projection.dialogues.map((d) => d.quest) } satisfies Counts);
	files.set('songs', await source.songs());
	files.set('quest-outline', await source.questOutline());
	const outline = await source.errandOutline();
	files.set('errands', { outline, rows: await source.errands(outline.map((e) => e.id)) } satisfies Errands);
	files.set('openings', await source.openings());
	files.set('shops', { outline: await source.shopOutline(), shops: projection.shops } satisfies Shops);
	files.set('levels', await source.progressionRecords((of.get('progression') ?? []).map((e) => e.id)));
	return files;
}

const ANSWERED = [
	'entities', 'records', 'count', 'questOutline', 'errandOutline', 'errands', 'outline', 'openings', 'shopOutline', 'shops', 'progressionRecords', 'systemItems', 'systemsOf', 'withDialogue', 'goods', 'sales', 'songs', 'held', 'holders'
] as const satisfies (keyof PageSource)[];
export type GuideSource = Pick<PageSource, (typeof ANSWERED)[number]> & { detail(ref: EntityRef, window: Window): Promise<QuestDetail | CharacterDetail | undefined> };
export const GUIDE_ANSWERS = ANSWERED;

/** `isFriends`: whether the quest is one of a friendship, as the file of the search says. `whole`: where a file is out of reach. */
export function guideSource(load: <T>(name: GuideFile) => Promise<T>, isFriends: (quest: string) => boolean, whole: () => Promise<PageSource>): GuideSource {
	/** Without the network a file can be out of reach, while the whole release is here already. */
	const either = async <T>(short: () => Promise<T>, long: (source: PageSource) => Promise<T>): Promise<T> => {
		const found = await short().then((value) => ({ value })).catch(() => null);
		return found ? found.value : long(await whole());
	};
	const byId = <T>(rows: T[], idOf: (row: T) => string, ids: string[]) => {
		const at = new Map(rows.map((row) => [idOf(row), row]));
		// A row can be a list itself.
		return ids.flatMap((id) => (at.has(id) ? [at.get(id)!] : []));
	};
	/** The records with these keys, from as few files as have them. */
	const find = async (refs: EntityRef[], fileOf: (ref: EntityRef) => GuideFile): Promise<Kept[]> => {
		const names = [...new Set(refs.map(fileOf))];
		return byId((await Promise.all(names.map((name) => load<Kept[]>(name)))).flat(), (k) => entityKey(k.entity), refs.map(entityKey));
	};
	const held = async (relation: Relation, ids: string[]): Promise<Held[]> =>
		byId(await load<Relations>(`held-${relation}`), ([thing]) => thing, [...new Set(ids)]).flatMap(([thing, named, met]) => [...named.map((id) => ({ thing, id, named: true })), ...met.map((id) => ({ thing, id, named: false }))]);
	const fileOf = (ref: EntityRef): GuideFile => (ref.type === 'quest' ? questFile(ref.id) : (`kind-${ref.type}` as GuideFile));
	return {
		detail: (ref, window) =>
			either(
				async () => {
					const [found] = await find([ref], fileOf);
					if (!found?.more) return undefined;
					const { entity, more } = found;
					const lists = { shops: more.shops, backlinks: Object.fromEntries((Object.entries(more.backlinks as Record<string, Cut<unknown>>)).map(([kind, { rows }]) => [kind, cut(rows, `in-${kind}`, window)])) as QuestDetail['backlinks'] };
					return entity.type === 'quest' ? { ...cutQuest(entity, window), ...lists } : entity.type === 'character' ? { type: 'character', rest: entity, ...lists } : undefined;
				},
				async (source) => (await source.detail(ref, window)) as QuestDetail | CharacterDetail | undefined
			),
		entities: async (refs) => {
			if (refs.some((ref) => ref.type === 'item')) return (await whole()).entities(refs);
			return either(async () => (await find(refs, (ref) => (ref.type === 'quest' && isFriends(ref.id) ? 'quests-friends' : fileOf(ref)))).map((k) => k.entity), (source) => source.entities(refs));
		},
		records: async (type, offset, limit) =>
			either(
				async () => {
					if (limit === 0) return { total: (await load<Counts>('counts')).kinds[type] ?? 0, rows: [] };
					const all = (await load<Kept[]>(`kind-${type}`)).map((k) => k.entity as never);
					return { total: all.length, rows: all.slice(offset, offset + limit) };
				},
				(source) => source.records(type, offset, limit)
			),
		count: (type) => either(async () => (await load<Counts>('counts')).kinds[type] ?? 0, (source) => source.count(type)),
		questOutline: () => either(() => load<QuestOutline>('quest-outline'), (source) => source.questOutline()),
		errandOutline: () => either(async () => (await load<Errands>('errands')).outline, (source) => source.errandOutline()),
		errands: (ids) =>
			either(
				async () => {
					const rows = byId((await load<Errands>('errands')).rows, (r) => r.ref.id, ids);
					// Only errands are in the file, and any quest can be asked for.
					return rows.length === ids.length ? rows : (await whole()).errands(ids);
				},
				(source) => source.errands(ids)
			),
		outline: (list) => either(() => load<OutlineRow[]>(`outline-${list}`), (source) => source.outline(list)),
		openings: () => either(() => load<OpeningRecords>('openings'), (source) => source.openings()),
		shopOutline: () => either(async () => (await load<Shops>('shops')).outline, (source) => source.shopOutline()),
		shops: (positions) => (positions.length === 0 ? Promise.resolve([]) : either(async () => { const { shops } = await load<Shops>('shops'); return positions.flatMap((p) => shops[p] ?? []); }, (source) => source.shops(positions))),
		progressionRecords: (ids) => either(async () => byId(await load<Levels>('levels'), (l) => l.record.id, ids), (source) => source.progressionRecords(ids)),
		systemItems: (system, offset, limit) =>
			either(
				async () => {
					if (limit === 0) return { total: (await load<Counts>('counts')).systems[system] ?? 0, rows: [] };
					const all = await load<{ id: string; systems: ItemSystems }[]>(`system-${system}`);
					return { total: all.length, rows: all.slice(offset, offset + limit) };
				},
				(source) => source.systemItems(system, offset, limit)
			),
		systemsOf: (system, ids) => either(async () => byId(await load<{ id: string; systems: ItemSystems }[]>(`system-${system}`), (r) => r.id, ids), (source) => source.systemsOf(system, ids)),
		goods: (ids, rows) =>
			either(
				async () => {
					const found = rows === GOODS_ROWS ? byId((await load<Traded>('goods')).goods, (g) => g.id, ids) : [];
					// The file has only what is in trade.
					return found.length === ids.length ? found : (await whole()).goods(ids, rows);
				},
				(source) => source.goods(ids, rows)
			),
		sales: (ids) =>
			either(
				async () => {
					const found = byId((await load<Traded>('goods')).sales, (s) => s.id, ids);
					return found.length === ids.length ? found : (await whole()).sales(ids);
				},
				(source) => source.sales(ids)
			),
		held: (relation, ids) => either(() => held(relation, ids), (source) => source.held(relation, ids)),
		holders: (relation, ids) =>
			either(
				async () => [...Map.groupBy(await held(relation, ids), (h) => h.id)].map(([id, all]) => ({ id, named: all.some((h) => h.named) })),
				(source) => source.holders(relation, ids)
			),
		songs: () => either(() => load<SongRecord[]>('songs'), (source) => source.songs()),
		withDialogue: (ids) =>
			either(
				async () => {
					const has = new Set((await load<Counts>('counts')).told);
					return ids.filter((id) => has.has(id));
				},
				(source) => source.withDialogue(ids)
			)
	};
}
