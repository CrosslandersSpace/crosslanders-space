import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import { isGuidance } from '../../src/lib/contracts/guidance.ts';
import { viewById, VIEWS, type ViewId } from '../../src/lib/contracts/views.ts';
import type {
	EntityRef,
	Target,
	TextRow,
	WebCharacter,
	WebItem,
	WebProgression,
	WebProjection,
	WebQuest
} from '../../src/lib/contracts/web.ts';
import { readFilter, WAYS, type FilteredList, type Way } from '../../src/lib/filters.ts';
import { ALL_QUESTS, LINK_CHOICES, QUEST_WAYS, UNLOCK_CHOICES } from '../../src/lib/quest-address.ts';
import { readConditions, SEARCH_TYPES } from '../../src/lib/search-address.ts';
import { connectTo } from '../../src/lib/server/connect.ts';
import { readRelease } from '../../src/lib/server/load.ts';
import type { SearchContent } from '../../src/lib/server/read-model/item-page.ts';
import { readComparedItems } from '../../src/lib/server/read-model/compared.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { BETWEEN_WORDS } from '../../src/lib/server/read-model/search.ts';
import { RELATIONS, type Held } from '../../src/lib/server/read-model/outline.ts';
import type { Connection } from '../../src/lib/server/read-model/postgres.ts';
import { ENTITY_TYPES, OBJECTIVE_KINDS } from '../../src/lib/contracts/web.ts';
import { GUIDE_SUBJECTS, SOURCE_FIELDS, type SourceField, type WorldArticle } from '../../src/lib/contracts/articles.ts';
import { seenIn } from '../../src/lib/server/editorial/show.ts';
import { readWorld } from '../../src/lib/server/editorial/world.ts';
import { readQuestions } from '../../src/lib/server/editorial/questions.ts';
import { readGuide } from '../../src/lib/server/editorial/guide.ts';
import { sampleArticles, sampleArticleSource } from '../../src/lib/server/editorial/sample.ts';
import { createArticleSource, noArticles } from '../../src/lib/server/editorial/source.ts';
import { readOpenings } from '../../src/lib/server/read-model/openings.ts';
import { readSongs } from '../../src/lib/server/read-model/songs.ts';
import { readQuests } from '../../src/lib/server/read-model/quest-list.ts';
import { readPage, viewOf } from '../../src/lib/server/read-model/read.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import { noAssets } from '../../src/lib/server/assets/source.ts';
import { readFound } from '../../src/lib/server/found.ts';
import { dialoguesFor, readDialogue } from '../../src/lib/server/read-model/dialogue.ts';
import { readNames } from '../../src/lib/server/names.ts';
import { readPieces } from '../../src/lib/server/pieces.ts';
import { readThemes } from '../../src/lib/server/read-model/themes.ts';
import { readWithSections, SECTIONS } from '../../src/lib/server/read-model/systems.ts';
import { REFERENCE_KINDS, referencesOf } from '../../src/lib/contracts/references.ts';
import { createStoreReader, sampleReader, type Reader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import type { SiteSearchContent } from '../../src/lib/server/read-model/site-search.ts';
import type { PageSource, SourceUnavailable } from '../../src/lib/server/read-model/source.ts';
import type { CategoryCache } from '../../src/lib/server/read-model/store-search.ts';
import { load as loadView } from '../../src/routes/[locale]/[...path]/+page.server.ts';
import { load as loadSearch } from '../../src/routes/[locale]/search/+page.server.ts';
import { importPackage, type ImportReport } from '../../tools/importer/import.ts';
import { approveRelease, loadRelease, publishRelease, readPointer, withdrawRelease } from '../../tools/importer/store.ts';
import { as, asOwner, emptyDatabase, listen, openDatabase, remembering, visitor, type TestDatabase } from '../fixtures/database.ts';
import { FACT_CHANGES, judge, seenOf, wantedOf } from '../fixtures/fact-changes.ts';
import { withDialogues } from '../fixtures/dialogues.ts';
import { fixture, withPackage, withStates, withValues, type Fixture } from '../fixtures/package.ts';
import { world as guide } from '../fixtures/guide.ts';
import { reading } from '../fixtures/reading.ts';
import { withListed } from '../fixtures/listed.ts';
import { patchy as withoutRelease } from '../fixtures/languages.ts';
import { withQuestGuidance } from '../fixtures/quests.ts';
import { sourceWithout, textOf, whole, withdrawAll } from '../fixtures/withdrawn.ts';
import type { Subject } from '../../tools/importer/withdrawals.ts';

let db: TestDatabase;
beforeAll(async () => {
	db = await openDatabase();
}, 60_000);
beforeEach(() => emptyDatabase(db));
afterAll(() => db.close());

let count = 0;
/** The report of an import that would have given this projection. */
function reportFor(projection: WebProjection): ImportReport {
	const projectedRecords: Record<string, number> = {};
	for (const { type } of [...projection.entities, ...projection.shops])
		projectedRecords[type] = (projectedRecords[type] ?? 0) + 1;
	const sha256 = String(++count).padStart(64, '0');
	return {
		status: 'accepted',
		fingerprint: sha256,
		manifest: { sha256, releaseKey: null, legacy: false, schemaVersion: 1, datasetRevision: 1, gameVersion: null },
		projectedRecords
	} as unknown as ImportReport;
}
async function publish(projection: WebProjection): Promise<string> {
	await as(db, 'space_importer');
	const { release } = await loadRelease(db, { report: reportFor(projection), projection });
	await as(db, 'space_operator');
	await approveRelease(db, release);
	await publishRelease(db, release, (await readPointer(db, 'public')).generation);
	await asOwner(db);
	return release;
}
const withdraw = async (release: string) => {
	await as(db, 'space_operator');
	await withdrawRelease(db, release, 'rights');
	await asOwner(db);
};

async function imported(change: (f: Fixture) => void = withStates): Promise<WebProjection> {
	const f = fixture();
	change(f);
	f.datasets['localization/en']![1]!.text = '[TEMP] int_lamp';
	return (await withPackage(f, (root) => importPackage(root))).projection!;
}
/** With the systems, the values of objectives, and an errand that has them too. */
const complete = (f: Fixture) => {
	withDialogues(f, withListed);
	withQuestGuidance(f);
	const { schema_version } = f.manifest;
	withValues(f);
	f.manifest.schema_version = schema_version;
	f.datasets.quests![1]!.errand_group_ref = { reference_state: 'resolved', tag: 'int_tag' };
	f.datasets.items![1]!.sell = [{ item: 'int_lamp', option: 0, costs: [structuredClone(f.datasets.shops![0]!.stock[0].costs[0])] }];
};
const patchy: WebProjection = { ...withoutRelease, release: { gameVersion: '1.0' } };
const smallSample = (version: string): WebProjection => ({ ...sample, release: { gameVersion: version } });

/** The sample, with lists that are longer than a page and with every kind of gap in them. */
function large(): WebProjection {
	const to = (type: EntityRef['type'], id: number): Target => ({ state: 'resolved', ref: { type, id: String(id) } });
	const gaps: Target[] = [{ state: 'unavailable' }, { state: 'unresolved' }, { state: 'not_given' }];
	const find = <T>(type: string, id: string) => sample.entities.find((e) => e.type === type && e.id === id) as T;
	const many = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
	const quest = find<WebQuest>('quest', '4');
	const item = sample.entities.find((e): e is WebItem => e.type === 'item' && e.uses.length > 0)!;
	const progression = find<WebProgression>('progression', '10');
	const recipe = sample.entities.find((e) => e.type === 'recipe')!;
	const collection = sample.entities.find((e) => e.type === 'collection')!;
	const kinds = ['campaign', 'errand', 'unknown', 'not_given'] as const;
	const groups = [quest.errandGroup, { state: 'no_text' }, null, { state: 'not_given' }, { state: 'unavailable' }] as const;
	const items = many(130, (i) => to('item', 2000 + i));
	const quests = many(170, (i): WebQuest => ({
		...quest,
		id: String(1000 + i),
		questKind: kinds[i % 4]!,
		errandGroup: groups[i % 5]!,
		giver: i % 9 === 0 ? gaps[i % 3]! : to('character', 3),
		objectives: quest.objectives.map((o) => ({
			...o,
			named: [
				{ as: 'counterpart', target: items[i % 2]! },
				{ as: 'handed_out', target: items[i % 3]!, ...(i % 4 === 0 && { listed: true as const }) },
				{ as: 'counterpart', target: gaps[i % 3]! }
			],
			targetMatches: i === 0 ? [...items, gaps[0]!] : o.targetMatches }))
	}));
	const things = many(130, (i): WebItem => ({
		...item,
		id: String(2000 + i),
		// More than a page of them unlock one thing.
		moreUses: i > 9 ? [{ state: 'confirmed_source', reasons: [], value: [{ kind: 'unlocks', target: i % 9 ? to('item', 2001) : gaps[i % 3]! }] }] : null,
		...(i < 8 && { systems: { ...item.systems, placement: { state: 'candidate', reasons: [], value: [{ tags: [], surface: i % 2 ? 'air' : 'ground', surfaceState: 'read_in_client', surfaceByTag: [], settings: 1 }] } } }),
		sell: i > 9 ? [[{ kind: 'target', target: to('item', 2000), conditional: false, tags: null, quantity: item.uses[0]!.quantity }]] : [],
		// More than a page of them take one material for a repair, and more than a page of them for something else.
		...(i > 9 && {
			needs: (['repair_storm_damage', 'tree_medicine'] as const).map((goal, n) => ({
				goal,
				slots: [{ kind: 'target' as const, target: i % 9 ? to('item', 2000 + n) : gaps[i % 3]!, conditional: false, tags: null, quantity: item.uses[0]!.quantity }]
			}))
		}),
		uses: i === 0 ? many(140, (n) => ({ ...item.uses[0]!, use: n % 3 ? 'gift' : 'craft', target: n % 3 ? to('character', 3) : to('item', 2000 + (n % 130)) })) : [],
		acquisition: i === 1 ? many(120, (n) => ({ ...item.acquisition[0]!, method: 'craft', via: n % 7 ? to('recipe', 4000 + (n % 25)) : gaps[n % 3]! })) : []
	}));
	const progressionKinds = ['house', 'guild', 'festival', 'unknown', 'character'] as const;
	const extra: WebProjection['entities'] = [
		...quests,
		...things,
		...many(60, (i): WebCharacter => ({ type: 'character', id: String(3000 + i), giftAccept: null, gifts: null, progressions: i ? [] : [to('progression', 5000)] })),
		...many(25, (i) => ({ ...recipe, id: String(4000 + i), output: i % 4 ? to('item', 2000 + i) : gaps[i % 3]! }) as typeof recipe),
		...many(60, (i): WebProgression => ({
			...progression,
			id: String(5000 + i),
			progressionKind: progressionKinds[i % 5]!,
			character: i === 0 ? to('character', 3000) : i % 11 === 0 ? { state: 'several' } : gaps[i % 3]!
		})),
		// Sets on three pages, each in a group and a category of another page.
		...many(23, (i) => ({ ...collection, id: String(6000 + i), groups: [to('collection', 6022 - i)], categories: i % 2 ? [to('collection', 6)] : [] }) as typeof collection)
	];
	// Some names are missing in one language, some in two, and some entities have none.
	const texts = extra.flatMap(({ type, id }, i): TextRow[] =>
		type === 'recipe'
			? []
			: (['en', 'ja', 'de'] as const)
					.filter((_, n) => i % 7 !== 0 && (i + n) % 3 !== 0)
					.map((locale) => ({ ref: { type, id }, part: null, field: 'name', locale, text: `${locale} ${id}` }))
	);
	const shop = sample.shops[0]!;
	const role = sample.entities.find((e) => e.type === 'guild_role')!;
	const { systems } = sample.entities.find((e): e is WebItem => e.type === 'item' && e.systems?.offering !== undefined)!;
	const roles = many(70, (i) => ({ ...role, id: String(7000 + i) }));
	const offered = many(120, (i): WebItem => ({ ...item, id: String(8000 + i), uses: [], acquisition: [], systems: i % 2 ? systems! : { offering: systems!.offering! } }));
	for (const { id } of roles)
		for (const t of sample.texts)
			if (t.ref.type === 'guild_role' && t.ref.id === role.id) texts.push({ ...t, ref: { type: 'guild_role', id } });
	for (const e of sample.entities) {
		if (!isGuidance(e)) continue;
		for (const n of many(60, (i) => i)) {
			const id = `9${e.id}${100 + n}`;
			extra.push({ ...e, id });
			texts.push(...sample.texts.filter((t) => t.ref.type === e.type && t.ref.id === e.id && n % 5).map((t) => ({ ...t, ref: { type: e.type, id } })));
		}
	}
	extra.push(...roles, ...offered);
	return {
		...sample,
		release: { gameVersion: '1.2' },
		entities: [...sample.entities, ...extra],
		texts: [...sample.texts, ...texts],
		shops: [
			...sample.shops,
			...many(35, (i) => ({
				...shop,
				merchant: i % 5 ? to('character', 3) : gaps[i % 3]!,
				currencies: i % 6 ? [to('item', 2000 + (i % 4)), ...(i % 5 ? [] : [gaps[0]!])] : [],
				stock: many((i * 13) % 60, () => shop.stock[0]!)
			}))
		]
	};
}

const sectionsSeen = new Set<string>();
const backlinksSeen = new Set<string>();
/** Compares every page there is, and one behind each end. Returns how many exist. */
async function compare(projection: WebProjection, locales: readonly Locale[], withdrawn: Subject[] = []): Promise<number> {
	const expected = withdrawn.length > 0 ? sourceWithout(projection, withdrawn) : createMemorySource(projection);
	const reader = createStoreReader(async () => remembering(visitor(db)));
	const ids = [...new Set([...projection.entities.map((e) => e.id), '999999'])];
	let pages = 0;
	sectionsSeen.clear();
	backlinksSeen.clear();
	await reader.read(async (stored) => {
		expect(stored.release).toEqual(projection.release);
		const both = async <T>(what: string, read: (source: PageSource) => Promise<T>): Promise<T> => {
			const wanted = await read(expected);
			expect(await read(stored), what).toEqual(wanted);
			return wanted;
		};
		for (const view of VIEWS)
			for (const id of view.entityId === 'none' ? [null] : [null, ...ids]) {
				if (id !== null) await both(`${view.id} ${id}`, (s) => viewOf(s, view.id, id));
				for (const locale of locales) {
					const all = async (list: string | null) => {
						for (let n = 1; ; n++) {
							const found = await both(`${view.id} ${id} ${locale} ${list} ${n}`, async (s) => {
								if (id !== null) return { content: await readPage(s, view, id, locale, n, list), sections: [] };
								return readWithSections(s, view, locale, n, list);
							}).then(({ content, sections }) => content && { ...content, sections });
							if (!found) return;
							pages++;
							expect(JSON.stringify(found)).not.toContain('unavailable');
							if (n > 1 || list !== null) continue;
							const { currencies = [], kinds = [], sections, entity } = found as unknown as {
								sections: { key: string | null }[];
								currencies?: { key: string }[];
								kinds?: { key: string }[];
								entity?: Record<string, unknown>;
							};
							const groups = [entity?.uses, entity?.acquisition, entity?.backlinks].flatMap((g) => (g ?? []) as { key: string }[]);
							const goals = ((entity?.objectives ?? []) as { position: number }[]).map((o) => `goal-${o.position}`);
							for (const { key } of groups) if (key.startsWith('in-')) backlinksSeen.add(key);
							const keys = [...currencies, ...kinds, ...groups].map((g) => g.key);
							const folded = view.id === 'I03V' ? projection.entities.flatMap((e) => (e.type === 'collection' ? [`collection-${e.id}`] : [])) : [];
							const beside = sections.flatMap((s) => s.key ?? []);
							for (const key of beside) sectionsSeen.add(key);
							for (const key of [...keys, ...beside, ...goals, ...folded, 'quests', 'nothing']) await all(key);
						}
					};
					await all(null);
				}
			}
		// What an article was written from is the same, and is gone with the record.
		const fields = Object.entries(SOURCE_FIELDS) as [SourceField, EntityRef['type']][];
		const rests = projection.entities.flatMap(({ type, id }) => fields.flatMap(([field, of]) => (of === type ? [{ fact: { about: { type, id }, field } }] : [])));
		const seen = await both('what articles rest on', (s) => seenIn(s, async () => null, rests));
		for (const [i, { fact }] of rests.entries())
			if (withdrawn.some((w) => w.field === null && w.ref.type === fact.about.type && w.ref.id === fact.about.id)) expect(seen[i], fact.about.id).toBeNull();
		for (const field of ['item.prices', 'item.acquisition', 'progression.rewards'])
			if (withdrawn.length === 0) expect(seen.some((s, i) => rests[i]!.fact.field === field && s?.includes('"given"')), field).toBe(true);
		const outline = await both('quests', (s) => s.questOutline());
		const quests = projection.entities.flatMap((e) => (e.type === 'quest' ? [e.id] : []));
		for (const locale of locales) {
			const conditions = [
				...[null, ...Object.keys(outline.kinds)].flatMap((kind) => [null, ...LINK_CHOICES].map((linked) => ({ kind, linked }))),
				...[...outline.givers.map((g) => g.id), '999999'].map((giver) => ({ giver })),
				// The language only changes which names there are, so two of them are enough here.
				...(locales.indexOf(locale) > 1
					? []
					: [
							...OBJECTIVE_KINDS.map((goal) => ({ goal })),
							...Object.keys(outline.giving).map((gives) => ({ gives })),
							...UNLOCK_CHOICES.flatMap((unlock) => [{ unlock }, { unlock, linked: 'quest' }]),
							...QUEST_WAYS.flatMap((way) => ['reed', 'e', 'zzz', 'raed', 'olad'].map((text) => ({ text, way }))),
							{ text: 'e', way: 'goal', goal: 'deliver', unlock: 'completion' }
						])
			];
			for (const c of conditions)
				for (let n = 1; ; n++) {
					const read = { ...ALL_QUESTS, ...c, ignored: false, tooLong: false } as Parameters<typeof readQuests>[1];
					if (!(await both(`${JSON.stringify(c)} ${locale} ${n}`, (s) => readQuests(s, read, locale, n)))) break;
					pages++;
				}
			const openings = await both(`openings ${locale}`, (s) => readOpenings(s, locale));
			if (withdrawn.length === 0 && projection.entities.some((e) => (e.type === 'item' || e.type === 'character') && e.openedBy?.length)) expect(openings.features.length).toBeGreaterThan(0);
			const songs = await both(`songs ${locale}`, (s) => readSongs(s, '', locale));
			for (const text of ['a', 'ラ', 'zzz']) await both(`songs ${text} ${locale}`, (s) => readSongs(s, text, locale));
			if (withdrawn.length === 0) expect(songs.songs.length).toBe(projection.entities.filter((e) => e.type === 'item' && e.song).length);
			// Things of every type can be named in an article.
			const named = [...ENTITY_TYPES.flatMap((type) => projection.entities.find((e) => e.type === type) ?? []).map(({ type, id }) => ({ type, id })), { type: 'item', id: '999999' } as const];
			const article = structuredClone(sampleArticles[0]!);
			article.words[0]!.texts['sample-garden-first'] = named.map((term) => ({ term }));
			article.words = article.words.slice(0, 1);
			const shown = await both(`terms ${locale}`, (s) => readGuide(createArticleSource([article]), s, locale, { ask: 'friendship', show: null }));
			expect(JSON.stringify(shown.articles[0]!.sections![0]!.blocks[0]).match(/"unresolved"/g)).toHaveLength(1);
			for (const step of [null, ...(sampleArticles[2] as WorldArticle).steps])
				await both(`world ${step} ${locale}`, (s) => readWorld(sampleArticleSource, s, sampleAssets, { article: 'sample-tale', step, story: null }, locale));
			for (const quest of [...projection.dialogues.map((d) => d.quest), '999999']) {
				const read = await both(`dialogue ${quest} ${locale}`, (s) => readDialogue(s, quest, locale));
				const of = (field: string | null) => withdrawn.some((w) => w.field === field && w.ref.type === 'quest' && w.ref.id === quest);
				if (quest === '999999') expect(read).toBeNull();
				else if (of(null) || of('dialogue')) expect(read).toBe('not_shown');
				else expect(read).toMatchObject({ quest: { type: 'quest', id: quest } });
				expect(JSON.stringify(read)).not.toContain('unavailable');
				pages++;
			}
			const people = projection.entities.flatMap((e) => (e.type === 'character' ? [e.id] : [])).slice(0, 5);
			for (const [view, all] of [['G03', quests.slice(0, 12)], ['G04', quests.slice(0, 12)], ['G05', people]] as const)
				for (const id of all) await both(`leads to a dialogue ${view} ${id} ${locale}`, async (s) => dialoguesFor(s, await readPage(s, viewById(view), id, locale, 1, null)));
			const { names, withheld } = await both(`names ${locale}`, (s) => readNames(s, locale));
			const some = projection.entities.flatMap((e) => (e.type === 'item' ? [e.id] : [])).slice(0, 3);
			for (const compared of [some, [...some].reverse(), [some[0]!, '999999', some[1] ?? '999998']]) await both(`beside each other ${compared} ${locale}`, (s) => readComparedItems(s, compared, locale));
			for (const type of ['item', 'recipe'] as const)
				expect([...names[type].map(([id]) => id), ...withheld[type]].sort()).toEqual(projection.entities.flatMap((e) => (e.type === type && !withdrawn.some((w) => w.field === null && w.ref.type === type && w.ref.id === e.id) ? e.id : [])).sort());
			const pieces = await both(`pieces ${locale}`, (s) => readPieces(s, locale));
			expect(Object.keys(pieces.items).every((id) => names.item.some(([known]) => known === id))).toBe(true);
			for (const view of ['G08', 'I04V'] as const) await both(`themes ${view} ${locale}`, (s) => readThemes(s, view, locale));
			for (const query of ['', 'q=a', 'q=11', 'method=craft', 'side=air', 'dye=stated', 'q=a&order=name']) {
				const { items } = await both(`found ${query} ${locale}`, (s) => readFound(s, readConditions(new URLSearchParams(query)), locale));
				expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
			}
			await both(`world ${locale}`, (s) => readWorld(sampleArticleSource, s, sampleAssets, { article: null, step: null, story: null }, locale));
			for (const story of ['main', ...people, '999999']) await both(`story ${story} ${locale}`, (s) => readWorld(sampleArticleSource, s, sampleAssets, { article: null, step: null, story }, locale));
			await both(`questions ${locale}`, (s) => readQuestions(sampleArticleSource, s, locale));
			for (const ask of [null, ...GUIDE_SUBJECTS]) await both(`guide ${ask} ${locale}`, (s) => readGuide(sampleArticleSource, s, locale, { ask, show: null }));
		}
	});
	await reader.close();
	return pages;
}

describe('the store and the memory give the same pages', () => {
	it('and judge alike what became of the facts in an article', async () => {
		// Each release once, whatever the number of cases with it.
		const seen = new Map<string, string>();
		for (const when of ['first', 'next'] as const) {
			for (const [projection, cases] of Map.groupBy(FACT_CHANGES, (c) => c[when])) {
				await publish(projection);
				const memory = createMemorySource(projection);
				const reader = createStoreReader(async () => visitor(db));
				await reader.read(async (source) => {
					for (const c of cases) {
						if (when === 'first') {
							seen.set(c.name, (await seenOf(source, c))!);
							expect(seen.get(c.name), c.name).toBe(await seenOf(memory, c));
						} else {
							const found = await judge(source, c, seen.get(c.name)!);
							expect(found, c.name).toMatchObject(wantedOf(c));
							expect(found, c.name).toEqual(await judge(memory, c, seen.get(c.name)!));
						}
					}
				});
				await reader.close();
			}
		}
		expect(seen.size).toBe(FACT_CHANGES.length);
	}, 120_000);

	it('of an imported package, in every language', async () => {
		const projection = await imported();
		await publish(projection);
		expect(await compare(projection, LOCALES)).toBeGreaterThan(300);
	}, 120_000);

	it('of a release in which much could be said twice', async () => {
		await publish(reading);
		expect(await compare(reading, ['en', 'ja'])).toBeGreaterThan(150);
	}, 120_000);

	it('of an imported package with game systems and values of objectives', async () => {
		const projection = await imported(complete);
		await publish(projection);
		expect(await compare(projection, LOCALES)).toBeGreaterThan(300);
		expect([...sectionsSeen].sort()).toEqual([...SECTIONS].sort());
		const quests = projection.entities.filter((e) => e.type === 'quest');
		expect(quests.some((q) => q.errandGroup && q.objectives.some((o) => o.things?.length && o.numbers?.length))).toBe(true);
	}, 120_000);

	it('of the sample, in every language', async () => {
		const projection = smallSample('1.0');
		await publish(projection);
		expect(await compare(projection, LOCALES)).toBeGreaterThan(300);
		// So both of them list the likely quests of a festival.
		expect(referencesOf(projection.entities).filter((r) => r.kind === 'festival_quest')).toHaveLength(1);
	}, 120_000);

	it('of texts that are there in some languages only, or in none', async () => {
		await publish(patchy);
		expect(await compare(patchy, LOCALES)).toBeGreaterThan(300);
	}, 120_000);

	it('of long lists, page by page', async () => {
		const projection = large();
		await publish(projection);
		expect(await compare(projection, ['ja', 'fr'])).toBeGreaterThan(1000);
		// A festival has no page of its own: its quests stand in the list of festivals.
		expect([...backlinksSeen].sort()).toEqual(REFERENCE_KINDS.filter((kind) => kind !== 'festival_quest').map((kind) => `in-${kind}`).sort());
		expect(backlinksSeen.has('in-festival_quest')).toBe(false);
	}, 300_000);
});

/** Things that others name in every way there is: a merchant and giver, a currency, a tool, a product, a quest, and one of each other kind. */
function namedOnes({ entities }: WebProjection): Subject[] {
	const named = new Map<string, number>();
	JSON.stringify(entities, (key, v: unknown) => {
		if (key === 'ref') named.set(`${(v as EntityRef).type}/${(v as EntityRef).id}`, (named.get(`${(v as EntityRef).type}/${(v as EntityRef).id}`) ?? 0) + 1);
		return v;
	});
	return ENTITY_TYPES.flatMap((type) => {
		const all = entities.filter((e) => e.type === type);
		const most = all.toSorted((a, b) => (named.get(`${type}/${b.id}`) ?? 0) - (named.get(`${type}/${a.id}`) ?? 0));
		return [...new Set([most[0], ...(type === 'item' ? most.slice(1, 3) : [])])].flatMap((e) => (e ? whole(type, e.id) : []));
	});
}
/** A name, or what stands for it, and another text of a record of each type that has such texts. */
function someTexts({ entities, texts, templates }: WebProjection, without: Subject[]): Subject[] {
	const left = (id: string) => !without.some((s) => s.ref.id === id);
	return entities
		.filter((e) => left(e.id))
		.filter((e, _, all) => all.filter((o) => o.type === e.type).indexOf(e) < 2)
		.flatMap((e, i) => {
			const own = [...texts, ...templates].filter((t) => t.ref.type === e.type && t.ref.id === e.id);
			const picked = i % 2 ? own.filter((t) => t.field === 'name' || t.field === 'title') : own.filter((t) => t.field !== 'name');
			return picked[0] ? [textOf(e.type, e.id, picked[0].field, picked[0].part)] : [];
		});
}

describe('what is withdrawn is in no page', () => {
	it.each([
		['the sample', () => smallSample('1.0'), LOCALES],
		['a small world', () => ({ ...guide, release: { gameVersion: '1.0' } }), ['en', 'ja', 'fr']],
		['long lists', large, ['fr']]
	] as [string, () => WebProjection, readonly Locale[]][])('of %s: whole records, single texts, and both', async (_name, make, locales) => {
		const projection = make();
		await publish(projection);
		const records = namedOnes(projection);
		const texts = someTexts(projection, records);
		const told = projection.dialogues.find((d) => !records.some((r) => r.ref.type === 'quest' && r.ref.id === d.quest));
		if (told) texts.push(textOf('quest', told.quest, 'dialogue', null));
		expect(records.length).toBeGreaterThan(5);
		expect(texts.length).toBeGreaterThan(3);
		await withdrawAll(db, texts);
		expect(await compare(projection, locales.slice(0, 3), texts)).toBeGreaterThan(100);
		await withdrawAll(db, records);
		expect(await compare(projection, locales, [...texts, ...records])).toBeGreaterThan(100);
	}, 600_000);
});

describe('the filters of the lists', () => {
	/** Every condition and every way of every list, to its last page. Returns what was found with each way. */
	async function compareFilters(projection: WebProjection, locales: readonly Locale[], withdrawn: Subject[] = []): Promise<Map<string, number>> {
		await publish(projection);
		await withdrawAll(db, withdrawn);
		const expected = withdrawn.length > 0 ? sourceWithout(projection, withdrawn) : createMemorySource(projection);
		const reader = createStoreReader(async () => remembering(visitor(db)));
		const seen = new Map<string, number>();
		await reader.read(async (stored) => {
			for (const [list, ways] of Object.entries(WAYS) as [FilteredList, readonly Way[]][]) {
				const outline = await expected.outline(list);
				expect(await stored.outline(list), list).toEqual(outline);
				const [viewId, key] = PLACES[list];
				const view = viewById(viewId);
				const marks = [...new Set(outline.flatMap((r) => r.marks.map((k) => k.key)))];
				for (const key of marks) seen.set(key.slice(0, key.indexOf(':')), 1);
				const filters = [
					...marks.slice(0, 40).map((k) => `kind=${encodeURIComponent(k)}`),
					...ways.flatMap((by) => ['sample', 'clay', 'reed', 'olda', 'slow', 'n', 'e', '2', 'zzz', 'smaple', 'caly', 'raed', 'hta'].map((q) => `by=${by}&q=${q}`)),
					...marks.slice(0, 3).map((k) => `kind=${encodeURIComponent(k)}&q=e`),
					'kind=role:nobody',
					`q=${'x'.repeat(101)}`
				];
				for (const locale of locales)
					for (const query of filters)
						for (let page = 1; ; page++) {
							const read = readFilter(new URLSearchParams(query));
							const get = (s: PageSource) => readWithSections(s, view, locale, page, key, undefined, read);
							const wanted = await get(expected);
							expect(await get(stored), `${list} ${locale} ${query} ${page}`).toEqual(wanted);
							const filter = wanted.content && 'filter' in wanted.content ? wanted.content.filter : null;
							if (!filter) break;
							if (filter.text) seen.set(`${list} ${filter.way}`, Math.max(seen.get(`${list} ${filter.way}`) ?? 0, filter.found));
						}
			}
			// They come from the search, which does not find what is withdrawn.
			const gone = withdrawn.flatMap((s) => (s.field ? [] : [s.ref.id]));
			const ids = projection.entities.filter((e) => (e.type === 'item' || e.type === 'character') && !gone.includes(e.id)).map((e) => e.id);
			const inOrder = (rows: { id: string }[]) => [...rows].sort((a, b) => Number(a.id) - Number(b.id));
			for (const relation of RELATIONS) {
				expect(inOrder(await stored.holders(relation, ids)), relation).toEqual(inOrder(await expected.holders(relation, ids)));
				const byBoth = (rows: Held[]) => rows.toSorted((a, b) => Number(a.id) - Number(b.id) || Number(a.thing) - Number(b.thing));
				expect(byBoth(await stored.held(relation, ids)), relation).toEqual(byBoth(await expected.held(relation, ids)));
			}
		});
		await reader.close();
		return seen;
	}
	const PLACES: Record<FilteredList, [ViewId, string | null]> = {
		recipes: ['G07', null],
		people: ['G05', null],
		errands: ['G04', null],
		shops: ['G06', null],
		resources: ['G07', 'resources'],
		harvest: ['G07', 'harvest'],
		goods: ['G06', 'goods'],
		sales: ['G06', 'sales'],
		buildings: ['G08', 'buildings'],
		offerings: ['G09', 'offerings'],
		events: ['G10', 'events'],
		tournaments: ['G10', 'tournaments'],
		landmarks: ['G11', 'landmarks'],
		emotes: ['G12', 'emotes'],
		tutorials: ['G13', 'tutorials']
	};

	it('find the same in the store and in the memory', async () => {
		const seen = await compareFilters(guide, ['en', 'ja', 'fr']);
		// Every way finds something in the invented world, so that nothing is equal only because it is empty.
		for (const [list, ways] of Object.entries(WAYS)) for (const way of ways) expect(seen.get(`${list} ${way}`), `${list} ${way}`).toBeGreaterThan(0);
	}, 120_000);
	it('find the same in long lists and in a package', async () => {
		await compareFilters(large(), ['ja']);
		await emptyDatabase(db);
		await compareFilters(await imported(complete), ['en', 'de']);
	}, 300_000);
	it('find nothing that is withdrawn, and by nothing that is', async () => {
		for (const projection of [guide, large()]) {
			await emptyDatabase(db);
			const records = namedOnes(projection);
			await compareFilters(projection, ['en'], [...records, ...someTexts(projection, records)]);
		}
	}, 300_000);
	it('are asked for once in a release, and anew in the next', async () => {
		await publish(guide);
		const asked: string[] = [];
		const cache: CategoryCache = {};
		const read = async () => {
			asked.length = 0;
			const reader = createStoreReader(async () => visitor(db, (sql) => void asked.push(sql)), cache);
			const rows = await reader.read((s) => s.outline('recipes'));
			await reader.close();
			return { rows, queries: asked.filter((sql) => sql.includes(`'marks'`)).length };
		};
		expect((await read()).queries).toBe(1);
		expect((await read()).queries).toBe(0);
		await publish({ ...guide, entities: guide.entities.filter((e) => e.id !== '203') });
		const next = await read();
		expect(next.queries).toBe(1);
		expect(next.rows.map((r) => r.id)).not.toContain('203');
	});
});

const G05 = VIEWS.find((v) => v.id === 'G05')!;
const read = (source: PageSource) => readPage(source, G05, '3', 'en');
const outage = async (connect: () => Promise<Connection>) => {
	const reader = createStoreReader(connect);
	try {
		await reader.read(read);
		return 'data';
	} catch (error) {
		return (error as SourceUnavailable).outage;
	} finally {
		await reader.close();
	}
};

describe('one page', () => {
	const other = (): WebProjection => ({
		...smallSample('2.0'),
		texts: sample.texts.map((t) => ({ ...t, text: `New ${t.text}` }))
	});

	it('comes from one release, wherever another one is published during the request', async () => {
		const [before, after] = await Promise.all(
			[smallSample('1.0'), other()].map((p) => read(createMemorySource(p)))
		);
		expect(before).not.toEqual(after);
		let steps = 1;
		const seen = new Set<string>();
		for (let step = 0; step <= steps; step++) {
			await emptyDatabase(db);
			await publish(smallSample('1.0'));
			let n = 0;
			const reader = createStoreReader(async () =>
				visitor(db, async () => {
					if (n++ === step) await publish(other());
				})
			);
			const { release, page } = await reader.read(async (source) => ({ release: source.release, page: await read(source) }));
			await reader.close();
			steps = Math.max(steps, n);
			expect(page).toEqual(release?.gameVersion === '1.0' ? before : after);
			seen.add(release!.gameVersion!);
		}
		expect(steps).toBeGreaterThan(5);
		expect([...seen].sort()).toEqual(['1.0', '2.0']);
	}, 60_000);

	it('is refused when the release is withdrawn during the request', async () => {
		const release = await publish(smallSample('1.0'));
		let n = 0;
		expect(
			await outage(async () =>
				visitor(db, async () => {
					if (n++ === 5) await withdraw(release);
				})
			)
		).toBe('withdrawn');
		expect(n).toBeGreaterThan(5);
	});

	it('is given up when the releases never stop changing', async () => {
		await publish(smallSample('1.0'));
		let n = 0;
		expect(
			await outage(async () =>
				visitor(db, async () => {
					if (++n % 4 === 0) await publish(smallSample('1.0'));
				})
			)
		).toBe('failed');
	});

	it('of a record that a release no longer has is not there, and is the same one when the record comes back', async () => {
		// As the import writes it: what named the record says that it is not available.
		const unnamed = (_: string, v: unknown) => {
			const { state, ref } = (v ?? {}) as { state?: string; ref?: EntityRef };
			return state === 'resolved' && ref?.type === 'quest' && ref.id === '82' ? { state: 'unavailable' } : v;
		};
		const without: WebProjection = {
			...smallSample('1.1'),
			entities: (JSON.parse(JSON.stringify(sample.entities), unnamed) as typeof sample.entities).filter((e) => !(e.type === 'quest' && e.id === '82')),
			texts: sample.texts.filter((t) => !(t.ref.type === 'quest' && t.ref.id === '82'))
		};
		const article = JSON.stringify(sampleArticles);
		const look = async () => {
			const reader = createStoreReader(async () => visitor(db));
			try {
				return await reader.read(async (source) => ({
					page: await readPage(source, viewById('G03'), '82', 'en'),
					other: await readPage(source, viewById('G03'), '86', 'en'),
					guide: JSON.stringify(await readGuide(sampleArticleSource, source, 'en', { ask: 'friendship', show: null }))
				}));
			} finally {
				await reader.close();
			}
		};
		await publish(smallSample('1.0'));
		const before = await look();
		expect(before.page).toMatchObject({ kind: 'entity', entity: { id: '82' } });
		await publish(without);
		const gone = await look();
		expect(gone.page).toBeNull();
		expect(gone.other).toMatchObject({ kind: 'entity', entity: { id: '86' } });
		// The article is still there. Only what it says of the quest is held back.
		expect(gone.guide).not.toBe(before.guide);
		expect(gone.guide).toContain('sample-garden');
		await publish(smallSample('1.2'));
		const back = await look();
		expect({ ...back.page, release: null }).toEqual({ ...before.page, release: null });
		expect(back.guide).toBe(before.guide);
		expect(JSON.stringify(sampleArticles)).toBe(article);
	});

	it('has the largest exact number as it is', async () => {
		const quantity = { state: 'given', value: Number.MAX_SAFE_INTEGER } as const;
		await publish({
			...smallSample('1.0'),
			entities: sample.entities.map((e) =>
				e.type === 'quest' && e.id === '86'
					? { ...e, completionRequires: [{ stage: 0, target: { state: 'resolved', ref: { type: 'quest', id: '82' } }, conditional: false, tags: null, quantity }] }
					: e
			)
		});
		const reader = createStoreReader(async () => visitor(db));
		const page = await reader.read((source) => readPage(source, viewById('G03'), '86', 'en'));
		await reader.close();
		expect(JSON.stringify(page)).toContain('9007199254740991');
	});

	it('has no links back to a release from before they were stored, and everything else', async () => {
		await publish(smallSample('1.0'));
		await db.exec('reset role; delete from game.reference');
		const memory = createMemorySource(smallSample('1.0'));
		const reader = createStoreReader(async () => visitor(db));
		await reader.read(async (stored) => {
			for (const [view, id] of [['I02V', '1'], ['G05', '3'], ['G03', '5'], ['G08', null], ['G10', null]] as const) {
				const read = (source: PageSource) => readPage(source, VIEWS.find((v) => v.id === view)!, id, 'en');
				const [wanted, found] = [await read(memory), await read(stored)];
				expect(found, view).toMatchObject({ kind: wanted!.kind });
				if (found!.kind === 'entity') expect(found!.entity, view).toMatchObject({ id, backlinks: [] });
				else expect(JSON.stringify(found), view).not.toMatch(/"aims":\[\{/);
			}
		});
		await reader.close();
	});

	it('takes few queries, and opens and closes one connection', async () => {
		await publish(large());
		const statements: string[] = [];
		let opened = 0;
		let closed = 0;
		const reader = createStoreReader(async () => {
			opened++;
			const connection = visitor(db, (sql) => void statements.push(sql));
			return { ...connection, close: async () => (closed++, connection.close()) };
		});
		await readRelease(reader);
		await reader.read((source) => readQuests(source, { ...ALL_QUESTS, ignored: false, tooLong: false }, 'en', 1));
		await reader.close();
		await reader.close();
		expect([opened, closed]).toEqual([1, 1]);
		expect(statements.length).toBeLessThanOrEqual(8);

		// The longest way: what the name finds, the levels of the people among it, who asks for it, and the other half.
		statements.length = 0;
		await readRelease(reader);
		await reader.read((source) => readQuests(source, { ...ALL_QUESTS, text: 'e', way: 'goal', ignored: false, tooLong: false }, 'en', 1));
		await reader.close();
		expect(statements.length).toBeLessThanOrEqual(12);
	});
});

type SearchPage = {
	release: unknown;
	content: SiteSearchContent | SearchContent;
};
type Refusal = { status: number; body: { outage?: string } };
/** An address of a search, answered by its route. */
async function open(data: Reader, address: string): Promise<SearchPage> {
	const url = new URL(address, 'http://localhost');
	const [locale, ...path] = url.pathname.slice(1).split('/');
	const event = { params: { locale, path: path.join('/') }, url, route: { id: path[0] === 'search' ? '/[locale]/search' : '/[locale]/[...path]' }, parent: async () => ({}), locals: { data, articles: noArticles, assets: noAssets } } as never;
	try {
		return (await (path[0] === 'search' ? loadSearch(event) : loadView(event))) as unknown as SearchPage;
	} finally {
		await data.close();
	}
}
const store = (between?: (sql: string) => void | Promise<void>, cache?: CategoryCache) =>
	createStoreReader(async () => visitor(db, between), cache);
const memory = (projection: WebProjection): Reader => {
	const source = createMemorySource(projection);
	return { read: (use) => use(source), close: async () => {} };
};
const pageOf = (address: string, page: number, release: string) =>
	`${address}${address.includes('?') ? '&' : '?'}page=${page}&release=${release}`;

describe('the searches', () => {
	/** Follows every search to its end and one page further. Returns how many pages exist. */
	async function compareSearches(projection: WebProjection, locales: readonly Locale[], withdrawn: Subject[] = []): Promise<number> {
		const id = await publish(projection);
		const cache: CategoryCache = {};
		// What was known before must not come back.
		await open(store(undefined, cache), '/en/items');
		await withdrawAll(db, withdrawn);
		const without = withdrawn.length > 0 ? sourceWithout(projection, withdrawn) : null;
		const expected: Reader = without ? { read: (use) => use(without), close: async () => {} } : memory(projection);
		const { categories } = (await open(expected, '/en/items')).content as SearchContent;
		expect(categories.length).toBeGreaterThan(0);
		const texts = ['', '1', '3', '40', '41', '42', '43', 'laterne', 'nachbar', '虚构', 'sample', 'SAMPLE', 'ja', '2', 'en 20', 'e', 'サンプル', '灯り', 'zzz', '%', 'x'.repeat(101)];
		const q = texts.map((text) => `q=${encodeURIComponent(text)}`);
		const conditions = [
			...categories.map((c) => `category=${encodeURIComponent(c.key)}`),
			...['craft', 'buy', 'nonsense'].map((method) => `method=${method}`),
			...['air', 'ground', 'wall', 'nonsense'].map((side) => `side=${side}`),
			...['dye=stated', 'order=name', 'dye=stated&order=name', 'order=nonsense'],
			`category=${encodeURIComponent(categories[0]!.key)}&method=craft`,
			'category=rarity:nothing'
		];
		const addresses = [
			...['', ...q, ...conditions, ...conditions.map((c) => `q=2&${c}`)].map((query) => `items?${query}`),
			...['', ...q, 'q=e&type=nonsense'].map((query) => `search?${query}`),
			...SEARCH_TYPES.flatMap((type) => ['', 'q=e', 'q=2'].map((t) => `search?${t}&type=${type}`))
		];
		let pages = 0;
		for (const locale of locales)
			for (const address of addresses.map((a) => `/${locale}/${a}`))
				for (let page = 1; ; page++) {
					const wanted = await open(expected, pageOf(address, page, 'sample')).catch((e: Refusal) => e.status);
					const found = await open(store(undefined, cache), pageOf(address, page, id)).catch((e: Refusal) => e.status);
					if (typeof wanted === 'number' || typeof found === 'number') {
						expect([address, page, found]).toEqual([address, page, wanted]);
						expect(found).toBe(404);
						break;
					}
					expect(found.content.release).toBe(id);
					expect(JSON.stringify(found)).not.toContain('unavailable');
					expect({ ...found, content: { ...found.content, release: '' } }, `${address} ${page}`).toEqual({
						...wanted,
						content: { ...wanted.content, release: '' }
					});
					pages++;
				}
		return pages;
	}
	it('give the same pages of the sample in every language', async () => {
		expect(await compareSearches(smallSample('1.0'), LOCALES)).toBeGreaterThan(500);
	}, 180_000);
	it('know the beginning of a word after each sign that stands between words, and after no other', async () => {
		const signs = [...BETWEEN_WORDS, ' ', '#', '_', '%', '\\', '^', '|', '*', '$', '{', '='];
		const names = [...signs.map((sign, i) => [`Night${sign}Mill ${i}`, `ab ${sign}mill`][i % 2]!), 'Mill', 'Windmill', 'Mill-Night', 'Old-Night Mill', 'Mill(Night)-Mill'];
		const item = sample.entities.find((e): e is WebItem => e.type === 'item' && e.id === '2')!;
		const projection: WebProjection = {
			...smallSample('1.0'),
			entities: [...sample.entities, ...names.map((_, i): WebItem => ({ ...item, id: String(5000 + i), systems: undefined, seenInGame: undefined }))],
			texts: [...sample.texts, ...names.map((text, i) => ({ ref: { type: 'item' as const, id: String(5000 + i) }, part: null, field: 'name' as const, locale: 'en' as const, text }))]
		};
		const id = await publish(projection);
		for (const q of ['mill', 'm', 'night', 'night mill', 'night-mill', 'night (mill', '-mill', '(', ' mill', 'i'])
			for (let page = 1; page < 9; page++) {
				const address = `/en/items?q=${encodeURIComponent(q)}`;
				const wanted = await open(memory(projection), pageOf(address, page, 'sample')).catch((e: Refusal) => e.status);
				const found = await open(store(), pageOf(address, page, id)).catch((e: Refusal) => e.status);
				if (typeof wanted === 'number' || typeof found === 'number') {
					expect([q, page, found]).toEqual([q, page, wanted]);
					break;
				}
				expect({ ...found.content, release: '' }, `${q} ${page}`).toEqual({ ...wanted.content, release: '' });
			}
	});
	it('give the same pages of names that are there in some languages only, or in none', async () => {
		expect(await compareSearches(patchy, ['en', 'ja', 'de', 'ko', 'tr'])).toBeGreaterThan(100);
	}, 120_000);
	it('give the same pages of an imported package', async () => {
		expect(await compareSearches(await imported(), ['en', 'ja', 'tr'])).toBeGreaterThan(100);
	}, 120_000);
	it('give the same pages of long lists', async () => {
		expect(await compareSearches(large(), ['ja', 'fr'])).toBeGreaterThan(100);
	}, 180_000);

	it('find nothing that is withdrawn, in no language', async () => {
		for (const [projection, locales] of [[smallSample('1.0'), LOCALES], [large(), ['ja']]] as const) {
			await emptyDatabase(db);
			// The sample has few items: one with a category has to be left.
			const records = namedOnes(projection).filter((s, i, all) => s.ref.type !== 'item' || all.length > 20 || all.findIndex((o) => o.ref.type === 'item') === i);
			expect(await compareSearches(projection, locales, [...records, ...someTexts(projection, records)])).toBeGreaterThan(50);
		}
	}, 300_000);

	const category = encodeURIComponent('rarity:sample-grade');
	const ADDRESSES = [`/en/items?category=${category}`, '/en/items', '/en/search?q=sample'];
	/** The same categories and entities under other numbers and names. */
	const next = (): WebProjection => {
		const projection = smallSample('2.0');
		const moved = <T>(value: T): T =>
			JSON.parse(JSON.stringify(value), (key, v: unknown) => (key === 'label' && typeof v === 'number' ? v + 100 : v)) as T;
		return {
			...projection,
			entities: moved(projection.entities),
			shops: moved(projection.shops),
			labels: moved(projection.labels),
			texts: projection.texts.map((t) => ({ ...t, text: `New ${t.text}` }))
		};
	};

	it('never mix two releases, wherever another one is published during the request', async () => {
		for (const address of ADDRESSES) {
			const versions = [smallSample('1.0'), next()];
			const wanted = await Promise.all(versions.map((p) => open(memory(p), address)));
			let steps = 1;
			const seen = new Set<string>();
			for (let step = 0; step <= steps; step++) {
				await emptyDatabase(db);
				const ids = [await publish(versions[0]!)];
				let n = 0;
				const cache: CategoryCache = {};
				await open(store(undefined, cache), address);
				const found = await open(
					store(async () => {
						if (n++ === step) ids.push(await publish(versions[1]!));
					}, cache),
					address
				);
				steps = Math.max(steps, n);
				const which = ids.indexOf(found.content.release);
				expect({ ...found, content: { ...found.content, release: 'sample' } }, `${address} ${step}`).toEqual(wanted[which]);
				expect(found.content.restarted).toBe(false);
				seen.add(String(which));
			}
			expect(steps).toBeGreaterThan(5);
			expect([...seen].sort()).toEqual(['0', '1']);
		}
	}, 120_000);

	it('start again with a notice when the release changed between two pages, also during the second request', async () => {
		const before = large();
		const after = { ...before, release: { gameVersion: '1.3' } };
		for (const address of ['/ja/items', '/ja/search?q=2']) {
			for (const during of [false, true]) {
				await emptyDatabase(db);
				await publish(before);
				const first = await open(store(), address);
				expect(first.content.paging.pages).toBeGreaterThan(1);
				const second = pageOf(address, 2, first.content.release);
				expect((await open(store(), second)).content).toMatchObject({ restarted: false, paging: { page: 2 } });
				let id = during ? '' : await publish(after);
				const found = await open(
					store(async (sql) => {
						if (!id && sql.includes('visible_release') && !sql.includes('release_state')) id = await publish(after);
					}),
					second
				);
				expect(found.content).toMatchObject({ release: id, restarted: true, paging: { page: 1 } });
				expect(found.release).toEqual({ gameVersion: '1.3' });
			}
		}
	}, 120_000);

	it('show the three outages, and nothing of a withdrawn release', async () => {
		const outageOf = async (address: string, data: Reader) => {
			const { status, body } = await open(data, address).then(
				() => ({ status: 200, body: {} }) as Refusal,
				(e: Refusal) => e
			);
			return [status, body.outage];
		};
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		for (const address of ADDRESSES) {
			await emptyDatabase(db);
			const cache: CategoryCache = {};
			expect(await outageOf(address, store(undefined, cache))).toEqual([503, 'none']);
			let release = await publish(smallSample('1.0'));
			expect(await outageOf(address, store(undefined, cache))).toEqual([200, undefined]);
			await withdraw(release);
			expect(await outageOf(address, store(undefined, cache))).toEqual([503, 'withdrawn']);
			expect(cache.current).toBeUndefined();
			// With the categories already known, and withdrawn after each of the statements.
			for (let step = 3; ; step++) {
				release = await publish(smallSample('1.0'));
				await open(store(undefined, cache), address);
				let n = 0;
				let gone = false;
				const found = await outageOf(
					address,
					store(async () => {
						if (n++ !== step) return;
						gone = true;
						await withdraw(release);
					}, cache)
				);
				if (!gone) {
					expect(step).toBeGreaterThan(5);
					break;
				}
				expect(found, `${address} ${step}`).toEqual([503, 'withdrawn']);
			}
			expect(await outageOf(address, createStoreReader(() => Promise.reject(new Error('sample'))))).toEqual([503, 'failed']);
		}
		// What was searched for is not in the log.
		expect(JSON.stringify(log.mock.calls)).not.toContain('sample');
		log.mockRestore();
	}, 120_000);
});

describe('the lists of game systems', () => {
	const addresses = [
		...VIEWS.filter((v) => v.entityId !== 'required').map((v) => `/en/${v.path}`),
		...VIEWS.filter((v) => ['G07', 'G08', 'G09', 'G10', 'G11', 'G12', 'G13', 'G15'].includes(v.id)).flatMap((v) => SECTIONS.map((s) => `/en/${v.path}?list=${s}`))
	];
	type Shown = { sections: { key: string | null }[]; content: unknown };
	const shown = async (address: string) =>
		(await open(store(), address).catch((e: Refusal) => e)) as unknown as Shown | Refusal;

	it('of a release without systems are absent, and nothing of the sample takes their place', async () => {
		const projection = await imported();
		await publish(projection);
		const own = new Set(projection.texts.map((t) => t.text));
		const invented = sample.texts.map((t) => t.text).filter((text) => !own.has(text));
		const ids = new Set(projection.entities.map((e) => `${e.type}|${e.id}`));
		// What is bought and sold are uses and ways of its own items.
		const dealt = projection.entities.filter(
			(e) => e.type === 'item' && (e.sell.length > 0 || e.uses.some((u) => u.use === 'buy') || e.acquisition.some((a) => a.method === 'buy'))
		).length;
		expect(dealt).toBeGreaterThan(0);
		// The currencies are those of its own merchants, and no system of a thing.
		const currencies = new Set(projection.shops.flatMap((s) => s.currencies.flatMap((c) => (c.state === 'resolved' ? [c.ref.id] : [])))).size;
		expect(currencies).toBeGreaterThan(0);
		const ofMerchants = [{ key: null, count: null }, { key: 'goods', count: dealt }, { key: 'currencies', count: currencies }];
		let opened = 0;
		for (const address of [...addresses, '/en/guide/economy?list=goods', '/en/guide/economy?list=currencies']) {
			const found = await shown(address);
			if ('status' in found) {
				expect([address, found.status]).toEqual([expect.stringContaining('list='), 404]);
				expect(address).not.toContain('economy');
				continue;
			}
			opened++;
			expect(found.sections, address).toEqual(address.startsWith('/en/guide/economy') ? ofMerchants : []);
			const json = JSON.stringify(found.content);
			for (const text of invented) expect(json, address).not.toContain(JSON.stringify(text));
			JSON.parse(json, (_, v: unknown) => {
				const { ref } = (v ?? {}) as { ref?: EntityRef };
				if (ref) expect(ids, address).toContain(`${ref.type}|${ref.id}`);
				return v;
			});
		}
		expect(opened).toBeGreaterThan(10);
	}, 60_000);

	it('are a failure like every other page when there is no release', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		for (const address of addresses) expect(await shown(address), address).toMatchObject({ status: 503, body: { outage: 'none' } });
		const release = await publish(smallSample('1.0'));
		await withdraw(release);
		for (const address of addresses) expect(await shown(address), address).toMatchObject({ status: 503, body: { outage: 'withdrawn' } });
		vi.restoreAllMocks();
	}, 60_000);

	it('come from one release with the page around them, wherever another one is published', async () => {
		const G09 = VIEWS.find((v) => v.id === 'G09')!;
		const [one, two] = [smallSample('1.0'), large()];
		const get = (source: PageSource) => readWithSections(source, G09, 'en', 1, 'offerings');
		const wanted = new Map(
			await Promise.all([one, two].map(async (p) => [p.release!.gameVersion, await get(createMemorySource(p))] as const))
		);
		let steps = 1;
		const seen = new Set<string | null>();
		for (let step = 0; step <= steps; step++) {
			await emptyDatabase(db);
			await publish(one);
			let n = 0;
			const reader = createStoreReader(async () =>
				visitor(db, async () => {
					if (n++ === step) await publish(two);
				})
			);
			const { version, page } = await reader.read(async (s) => ({ version: s.release!.gameVersion, page: await get(s) }));
			await reader.close();
			steps = Math.max(steps, n);
			expect(page).toEqual(wanted.get(version));
			seen.add(version);
		}
		expect([...seen].sort()).toEqual(['1.0', '1.2']);
	}, 120_000);
});

describe('without data', () => {
	it('three states are told apart, and none is an empty page or the sample', async () => {
		const connect = async () => visitor(db);
		expect(await outage(connect)).toBe('none');
		// In the preview only: for visitors nothing is published.
		await as(db, 'space_importer');
		await loadRelease(db, { report: reportFor(smallSample('1.0')), projection: smallSample('1.0') });
		await asOwner(db);
		expect(await outage(connect)).toBe('none');
		const release = await publish(smallSample('1.1'));
		expect(await outage(connect)).toBe('data');
		await withdraw(release);
		expect(await outage(connect)).toBe('withdrawn');
		expect(await outage(async () => Promise.reject(new Error('refused')))).toBe('failed');
	});

	it('a connection that is lost at any moment is a failure', async () => {
		await publish(smallSample('1.0'));
		for (let step = 0; step < 7; step++) {
			let n = 0;
			const lost = visitor(db, () => {
				if (n++ >= step) throw new Error('connection lost');
			});
			expect(await outage(async () => lost), String(step)).toBe('failed');
		}
	});

	it('the frame of the page says so too, and writes nothing itself', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const reader = createStoreReader(() => Promise.reject(Object.assign(new Error('secret'), { code: 'ECONNREFUSED' })));
		expect(await readRelease(reader)).toEqual({ release: null, outage: 'failed' });
		expect(log.mock.calls).toEqual([]);
		log.mockRestore();
		expect(await readRelease(sampleReader)).toEqual({ release: null, outage: null });
	});
});

describe('the reader', () => {
	it('has only the rights of a visitor and cannot write', async () => {
		await publish(smallSample('1.0'));
		const inside: unknown[] = [];
		const reader = createStoreReader(async () => {
			const connection = visitor(db);
			return {
				close: connection.close,
				query: async <Row>(sql: string, parameters?: unknown[]) => {
					if (sql.includes('visible_release'))
						inside.push(...(await connection.query(`select current_user, current_setting('transaction_read_only')`)).rows);
					return connection.query<Row>(sql, parameters);
				}
			};
		});
		await reader.read(read);
		await reader.close();
		expect(inside.length).toBeGreaterThan(3);
		for (const row of inside) expect(row).toEqual({ current_user: 'anon', current_setting: 'on' });
	});

	it('works over the driver, and a server that is gone is a failure', async () => {
		await publish(smallSample('1.0'));
		const { url, stop } = await listen(db);
		const reader = createStoreReader(connectTo(url));
		expect(await reader.read(read)).toEqual(await read(createMemorySource(smallSample('1.0'))));
		await reader.close();
		await stop();
		expect(await outage(connectTo(url))).toBe('failed');
	}, 30_000);
});
