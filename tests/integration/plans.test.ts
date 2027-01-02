/** How the store reads a release of the size of a whole game. PGlite plans as a server does, so this also runs without one. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import { ALL_QUESTS } from '../../src/lib/quest-address.ts';
import { SEARCH_TYPES } from '../../src/lib/search-address.ts';
import { connectTo } from '../../src/lib/server/connect.ts';
import type { Connection } from '../../src/lib/server/read-model/postgres.ts';
import { readQuests } from '../../src/lib/server/read-model/quest-list.ts';
import { readFound } from '../../src/lib/server/found.ts';
import { readDialogue } from '../../src/lib/server/read-model/dialogue.ts';
import { readPage } from '../../src/lib/server/read-model/read.ts';
import { createStoreReader } from '../../src/lib/server/read-model/reader.ts';
import type { PageSource } from '../../src/lib/server/read-model/source.ts';
import { approveRelease, loadRelease, publishRelease, readPointer } from '../../tools/importer/store.ts';
import { liftWithdrawal, withdrawRecord } from '../../tools/importer/withdrawals.ts';
import { as, asOwner, connectAs, loginFor, NATIVE, openDatabase, visitor, type Role, type TestDatabase } from '../fixtures/database.ts';
import { AIMED, input, LEVELS, SPEAKER, whole } from '../fixtures/large.ts';
import { textOf, whole as record } from '../fixtures/withdrawn.ts';

const view = (id: string) => VIEWS.find((v) => v.id === id)!;

const EVERY_QUEST = { ...ALL_QUESTS, ignored: false, tooLong: false };

type Plan = { 'Node Type': string; 'Relation Name'?: string; 'Index Name'?: string; Plans?: Plan[] };
const nodes = (plan: Plan): Plan[] => [plan, ...(plan.Plans ?? []).flatMap(nodes)];

describe('a large release', () => {
	let db: TestDatabase;
	/** With the rights of a role: over a connection of its own, or over the only one there is. */
	const acting = async <T>(role: Role, act: (connection: TestDatabase) => Promise<T>): Promise<T> => {
		if (!NATIVE) return as(db, role).then(() => act(db)).finally(() => asOwner(db));
		const own = await connectAs(db, role);
		return act(own).finally(() => own.close());
	};
	beforeAll(async () => {
		db = await openDatabase('plain_owner');
		// Kept releases lie beside the one that is read.
		for (const v of ['1.0', '1.1', '1.2']) {
			const { release } = await acting('space_importer', (importer) => loadRelease(importer, input(whole(v))));
			await acting('space_operator', async (operator) => {
				await approveRelease(operator, release);
				await publishRelease(operator, release, (await readPointer(operator, 'public')).generation);
			});
		}
	}, 300_000);
	afterAll(() => db?.close());

	it('has statistics from its load, made by an owner that is no superuser for a login that is not the owner', async () => {
		const { rows: owners } = await db.query(
			`select distinct r.rolname, r.rolsuper from pg_class c join pg_roles r on r.oid = c.relowner
			where c.relnamespace = 'game'::regnamespace and c.relkind = 'r'`
		);
		expect(owners).toEqual([{ rolname: 'plain_owner', rolsuper: false }]);
		for (const table of ['entity', 'localized_text', 'search_entry', 'label', 'reference']) {
			const { rows } = await db.query<{ known: number; there: number; columns: number }>(
				`select (select reltuples::integer from pg_class where oid = 'game.${table}'::regclass) as known,
					(select count(*)::integer from game.${table}) as there,
					(select count(*)::integer from pg_stats where schemaname = 'game' and tablename = '${table}') as columns`
			);
			const [{ known, there, columns }] = rows as [{ known: number; there: number; columns: number }];
			expect(there, table).toBeGreaterThan(0);
			expect(Math.abs(known - there) / there, table).toBeLessThan(0.05);
			expect(columns, table).toBeGreaterThan(3);
		}
	});

	/** The plans of all statements of a request, as the login of the website gets them. */
	async function plans(use: (source: PageSource) => Promise<unknown>): Promise<Plan[]> {
		const connect: () => Promise<Connection> = NATIVE ? connectTo(await loginFor(db, 'anon')) : async () => visitor(db);
		const found: Plan[] = [];
		const reader = createStoreReader(async () => {
			const connection = await connect();
			return {
				close: connection.close,
				query: async <Row>(sql: string, parameters?: unknown[]) => {
					if (/\bgame\.(entity|search_entry|localized_text|reference|dialogue|dialogue_text)\b/.test(sql)) {
						const { rows } = await connection.query<{ 'QUERY PLAN': [{ Plan: Plan }] }>(`explain (format json) ${sql}`, parameters);
						found.push(...nodes(rows[0]!['QUERY PLAN'][0].Plan));
					}
					return connection.query<Row>(sql, parameters);
				}
			};
		});
		try {
			await reader.read(use);
		} finally {
			await reader.close();
		}
		return found;
	}
	const LARGE = ['entity', 'search_entry', 'localized_text', 'reference', 'dialogue', 'dialogue_text'];
	const wholeTables = (found: Plan[]) =>
		found.filter((n) => n['Node Type'].includes('Seq Scan') && LARGE.includes(n['Relation Name']!)).map((n) => n['Relation Name']);
	/** For the log of a failure: nobody can ask the server afterwards. */
	const outline = (found: Plan[]) =>
		found.flatMap((n) => (n['Relation Name'] || n['Index Name'] ? [`${n['Node Type']} ${n['Relation Name'] ?? ''} ${n['Index Name'] ?? ''}`] : [])).join('; ');
	const indexes = (found: Plan[]) => new Set(found.flatMap((n) => n['Index Name'] ?? []));

	it('is searched through indexes', async () => {
		for (const locale of ['de', 'ko'] as const) {
			const found = await plans(async ({ search }) => {
				const query = { types: SEARCH_TYPES, text: 'lamp', categories: [], method: null, locale, offset: 0, limit: 50 };
				expect((await search.find(query)).total).toBeGreaterThan(1000);
				expect((await search.find({ ...query, order: 'name' })).total).toBeGreaterThan(1000);
				expect((await search.find({ ...query, order: 'kind' })).total).toBeGreaterThan(1000);
			});
			expect(wholeTables(found), outline(found)).toEqual([]);
			// In the order of the entities, with all that is compared.
			expect(indexes(found)).toContain('search_entry_by_entity');
		}
		// What nothing is found for, compared with every name.
		for (const types of [SEARCH_TYPES, ['recipe']] as const) {
			const near = await plans(async ({ search }) => expect(await search.near({ types, text: 'lmap', locale: 'de' })).not.toEqual([]));
			expect(wholeTables(near), outline(near)).toEqual([]);
		}
	}, 60_000);

	it('finds what names a thing through an index, for the most named one too', async () => {
		const found = await plans(async (source) => {
			const page = await readPage(source, view('G05'), '20000', 'de');
			expect(page).toMatchObject({ entity: { backlinks: [{ kind: 'quest', total: AIMED }] } });
			await readPage(source, view('I02V'), '1', 'de');
			await readPage(source, view('G03'), '10001', 'de');
			expect(await readPage(source, view('I03V'), null, 'de')).toMatchObject({ kind: 'records' });
		});
		expect(wholeTables(found), outline(found)).toEqual([]);
		expect(indexes(found)).toContain('reference_target');
	}, 60_000);

	it('reads the dialogue of one quest through an index, also where no language has a line', async () => {
		const found = await plans(async (source) => {
			expect(await readDialogue(source, '10700', 'de')).toMatchObject({ quest: { id: '10700' }, said: { length: 14, 0: { text: 'Invented line 0 de', fallback: null }, 13: null } });
			expect(await source.withDialogue(['10700', '11499'])).toEqual(['10700']);
		});
		expect(wholeTables(found), outline(found)).toEqual([]);
		expect(indexes(found)).toContain('dialogue_text_pkey');
	}, 60_000);

	it('finds the quests in which a person speaks through an index, on every page of the list', async () => {
		const found = await plans(async (source) => {
			const page = await readPage(source, view('G05'), String(SPEAKER), 'de');
			const speaks = (page as { entity: { backlinks: { kind: string; total: number; paging: { pages: number } }[] } }).entity.backlinks.find((b) => b.kind === 'speaker')!;
			expect(speaks.total).toBe(1500);
			expect(await readPage(source, view('G05'), String(SPEAKER), 'de', speaks.paging.pages, 'in-speaker')).toBeTruthy();
		});
		expect(wholeTables(found), outline(found)).toEqual([]);
		expect(indexes(found)).toContain('reference_target');
	}, 60_000);

	it('looks up the names of a page through indexes, however many it mentions', async () => {
		for (const mentioned of [5, 50, 500, 1500, 3900]) {
			const named = Array.from({ length: mentioned }, (_, i) => ({ type: 'item' as const, id: String(1 + i) }));
			const found = await plans(async (source) => {
				const { texts, withheld } = await source.words({ own: [], named, labels: [], kinds: [] }, 'de');
				expect(withheld).toHaveLength(Math.ceil((mentioned - 7) / 200) || 0);
				expect(texts).toHaveLength(mentioned - withheld.length);
			});
			expect(wholeTables(found), `${mentioned}: ${outline(found)}`).toEqual([]);
			// One row for each name, not one for each language of it.
			expect([...indexes(found)].some((name) => name.startsWith('search_entry_')), outline(found)).toBe(true);
		}
	}, 60_000);

	it('lists the names of a type and what has none through indexes', async () => {
		for (const wanted of [{ type: 'item' }, { type: 'quest', questKind: 'errand' }, { type: 'quest', giver: '20001' }, { type: 'character' }] as const) {
			const found = await plans(async (source) => expect((await source.names(wanted, 'de', 0, 100)).ids).not.toEqual([]));
			expect(wholeTables(found), `${JSON.stringify(wanted)}: ${outline(found)}`).toEqual([]);
		}
		// No text, and the number of a person who has a name, which finds nobody.
		for (const [text, hits] of [['', 50], ['20001', 0]] as const) {
			const query = { types: SEARCH_TYPES, text, categories: [], method: null, locale: 'de' as const, offset: 0, limit: 50 };
			const found = await plans(async ({ search }) => expect((await search.find(query)).hits).toHaveLength(hits));
			expect(wholeTables(found), `${text}: ${outline(found)}`).toEqual([]);
		}
	}, 60_000);

	it('gives all results of a search at once through indexes', async () => {
		for (const [text, categories, least] of [['', [], 3900], ['lamp', [], 900], ['a', [], 3000], ['4', ['rarity:rarity-1'], 100]] as const) {
			const found = await plans(async (source) => {
				const { items } = await readFound(source, { text, categories: [...categories], method: null, tooLong: false, ignored: false }, 'de');
				expect(items.length, text).toBeGreaterThan(least);
			});
			expect(wholeTables(found), `${text}: ${outline(found)}`).toEqual([]);
		}
	}, 60_000);

	it('reads the texts of all levels through indexes', async () => {
		const described = (texts: { field: string; text: string }[]) => texts.filter((t) => t.field === 'description' && t.text.endsWith(' de'));
		for (const [id, person] of [['G05', '20000'], ['G08', null]] as const) {
			const found = await plans(async (source) => {
				const page = await readPage(source, view(id), person, 'de');
				expect(described((page as { texts: { texts: { field: string; text: string }[] } }).texts.texts), id).toHaveLength(LEVELS);
			});
			expect(wholeTables(found), `${id}: ${outline(found)}`).toEqual([]);
		}
	}, 60_000);

	it('gives its largest pages through indexes', async () => {
		const pages = [
			['I02V', (source: PageSource) => readPage(source, view('I02V'), '1', 'de')],
			['G02', (source: PageSource) => readQuests(source, EVERY_QUEST, 'de', 1)]
		] as const;
		for (const [id, read] of pages) {
			const found = await plans(async (source) => expect(await read(source)).toBeTruthy());
			expect(found.length, id).toBeGreaterThan(0);
			expect(wholeTables(found), outline(found)).toEqual([]);
			expect([...indexes(found)].filter((name) => /^(entity|localized_text)_/.test(name)), id).not.toEqual([]);
		}
	}, 60_000);

	it('narrows the quests by objectives and by recipes through indexes', async () => {
		for (const [over, least] of [
			[{ goal: 'harvest' }, 1000],
			[{ unlock: 'recipe' }, 10],
			[{ text: 'lamp', way: 'goal_condition' }, 0],
			[{ text: '20001', way: 'goal' }, 0],
			[{ text: 'e', way: 'goal' }, 0],
			[{ text: 'lamp', way: 'unlock' }, 1],
			[{ goal: 'harvest', unlock: 'recipe', text: 'e', way: 'goal', giver: '20001' }, 0]
		] as const) {
			const found = await plans(async (source) => {
				const list = await readQuests(source, { ...EVERY_QUEST, ...over }, 'de', 1);
				expect(list!.total, JSON.stringify(over)).toBeGreaterThanOrEqual(least);
			});
			expect(wholeTables(found), `${JSON.stringify(over)}: ${outline(found)}`).toEqual([]);
			if ('way' in over && over.way === 'unlock') expect(indexes(found)).toContain('reference_target');
		}
	}, 60_000);

	it('is read through indexes too while something is withdrawn', async () => {
		const numbers = await acting('space_operator', async (operator) => [
			await withdrawRecord(operator, record('item', '2'), 'a test'),
			await withdrawRecord(operator, record('character', '20001'), 'a test'),
			await withdrawRecord(operator, textOf('quest', '10003', 'name'), 'a test')
		]);
		try {
			const reads: [string, (source: PageSource) => Promise<unknown>][] = [
				['item', (source) => readPage(source, view('I02V'), '1', 'de')],
				['person', (source) => readPage(source, view('G05'), '20000', 'de')],
				['quests', (source) => readQuests(source, EVERY_QUEST, 'de', 1)],
				['search', ({ search }) => search.find({ types: SEARCH_TYPES, text: 'lamp', categories: [], method: null, locale: 'de', offset: 0, limit: 50 })],
				['results', (source) => readFound(source, { text: 'lamp', categories: [], method: null, tooLong: false, ignored: false }, 'de')],
				['withdrawn', (source) => source.notShown({ type: 'item', id: '2' })]
			];
			for (const [id, read] of reads) {
				const found = await plans(async (source) => expect(await read(source)).toBeTruthy());
				expect(wholeTables(found), `${id}: ${outline(found)}`).toEqual([]);
			}
		} finally {
			await acting('space_operator', async (operator) => {
				for (const number of numbers) await liftWithdrawal(operator, number, 'a test');
			});
		}
	}, 60_000);
});
