import type { Locale } from '../../contracts/locales.ts';
import { linkedQuest } from '../../contracts/quest-relations.ts';
import { GAME_VERSION, type EntityRef, type WebRelease } from '../../contracts/web.ts';
import {
	SourceUnavailable,
	type Backlink,
	type BacklinkKind,
	type CharacterDetail,
	type Cut,
	type EntityFacts,
	type ItemDetail,
	type PageSource,
	type QuestDetail,
	type QuestOutline,
	type Window
} from './source.ts';
import { createStoreNameSearch, type Ask, type CategoryCache } from './store-search.ts';

/** One connection for one request. `query` takes one statement. */
export type Connection = {
	query<Row>(sql: string, parameters?: unknown[]): Promise<{ rows: Row[] }>;
	close(): Promise<void>;
};
export type Connect = () => Promise<Connection>;

/** Another release was published, or this one withdrawn, since the request began. */
export class ReleaseChanged extends Error {}

const MAX_MILLISECONDS = 10_000;

async function run<Row>(connection: Connection, sql: string, parameters: unknown[] = []): Promise<Row[]> {
	try {
		return (await connection.query<Row>(sql, parameters)).rows;
	} catch (error) {
		throw new SourceUnavailable('failed', error);
	}
}

const array = (of: string, order: string) => `coalesce(jsonb_agg(${of} order by ${order}), '[]')`;
/** One page of each kind of relation in a list of the record. */
const cuts = (field: string, kind: string, prefix: string) => `(
	select coalesce(jsonb_object_agg(kind, jsonb_build_object('total', total, 'rows', rows)), '{}')
	from (
		select kind, count(*) as total,
			coalesce(jsonb_agg(value order by n) filter (where k > (page - 1) * $6 and k <= page * $6), '[]') as rows
		from (
			select r.value, r.n, r.value ->> '${kind}' as kind,
				row_number() over (partition by r.value ->> '${kind}' order by r.n) as k,
				case when '${prefix}-' || (r.value ->> '${kind}') = $4 then $5::bigint else 1 end as page
			from jsonb_array_elements(e.payload -> '${field}') with ordinality r (value, n)
		) numbered
		group by kind
	) grouped
)`;
const GOALS = `(
	select ${array(
		`jsonb_build_object('goal', o.value - 'targetMatches', 'matches',
			case when jsonb_typeof(o.value -> 'targetMatches') = 'array' then jsonb_build_object(
				'total', jsonb_array_length(o.value -> 'targetMatches'),
				'rows', (
					select ${array('m.value', 'm.n')}
					from jsonb_array_elements(o.value -> 'targetMatches') with ordinality m (value, n)
					cross join lateral (
						select case when 'goal-' || (o.value ->> 'position') = $4 then $5::bigint else 1 end as page
					) p
					where m.n > (p.page - 1) * $6 and m.n <= p.page * $6
				)
			) end)`,
		'o.n'
	)}
	from jsonb_array_elements(e.payload -> 'objectives') with ordinality o (value, n)
)`;
const refOf = (table: string) => `jsonb_build_object('type', ${table}.entity_type, 'id', ${table}.entity_id)`;

/* What names the entity e: the same as in backlinks.ts. Each looks through all records of one kind that has few. */
/**
 * A pattern for @>, with the entity at the end of the path. A number stands for "any entry of a list".
 * As a query of its own it is made once, not for every record.
 */
const naming = (...path: (string | 0)[]) =>
	`(select ${path.reduceRight<string>(
		(inner, step) => (step === 0 ? `jsonb_build_array(${inner})` : `jsonb_build_object('${step}', ${inner})`),
		refOf('e')
	)})`;
/** `errand`: also the page of a quest depends on it, so that nothing has to ask for it. */
const found = (from: string, { state = 'null::text', at = 'null::bigint' } = {}) =>
	`select b.position, ${refOf('b')} as ref, ${state} as state, ${at} as at, b.errand_group is not null as errand from ${from}`;
const ofType = (type: string) => `game.entity b where b.release_id = $1 and b.entity_type = '${type}'`;
const collections = `(
	select c.*, row_number() over (order by c.position) - 1 as at
	from game.entity c where c.release_id = $1 and c.entity_type = 'collection'
) b`;
const IN_THINGS = `b.payload @> ${naming('objectives', 0, 'things', 0, 'target', 'ref')}`;
/** The first setting of an item that names it says how sure that is. */
const system = (name: string, claim: string, ...path: (string | 0)[]) =>
	found(`game.entity b where b.release_id = $1 and b.systems ? '${name}' and b.payload @> ${naming('systems', name, 0, claim, ...path)}`, {
		state: `(
			select s.value #>> '{${claim},state}'
			from jsonb_array_elements(b.payload #> '{systems,${name}}') with ordinality s (value, n)
			where s.value @> ${naming(claim, ...path)} order by s.n limit 1
		)`
	});
const BACKLINK_ROWS = {
	song: found(`${ofType('quest')} and ${IN_THINGS}`),
	quest: found(`${ofType('quest')} and b.giver_id is distinct from e.entity_id
		and (b.payload @> ${naming('objectives', 0, 'target', 'ref')} or ${IN_THINGS})`),
	completion: found(`${ofType('quest')} and b.payload @> ${naming('completionRequires', 0, 'target', 'ref')}`),
	offering: system('offering', 'recipients', 'value', 'recipients', 0, 'ref'),
	harvest: system('harvestSource', 'tool', 'value', 'ref'),
	tournament: found(`${ofType('tournament')} and b.payload @> ${naming('rewards', 'value', 0, 'rewards', 0, 'target', 'ref')}`, {
		state: `b.payload #>> '{rewards,state}'`
	}),
	collection: found(`${collections} where b.payload @> ${naming('items', 0, 'ref')}`, { at: 'b.at' }),
	collection_reward: found(`${collections} where b.payload @> ${naming('rewards', 0, 'target', 'ref')}`, { at: 'b.at' })
};
/** One page of each. */
const links = (kinds: Partial<Record<BacklinkKind, string>>) => `'backlinks', jsonb_build_object(${Object.entries(kinds)
	.map(
		([kind, rows]) => `'${kind}', (
			select jsonb_build_object('total', count(*), 'rows', coalesce(
				jsonb_agg(jsonb_build_object('ref', ref, 'state', state, 'at', at, 'errand', errand) order by k)
					filter (where k > (page - 1) * $6 and k <= page * $6), '[]'))
			from (
				select f.*, row_number() over (order by f.position) as k,
					case when 'in-${kind}' = $4 then $5::bigint else 1 end as page
				from (${rows}) f
			) numbered
		)`
	)
	.join()})`;
/** All of them if e is a merchant. */
const SHOPS = `'shops', (
		select case when bool_or(o.own) then
			jsonb_agg(jsonb_build_object('position', o.position, 'offers', o.offers, 'own', o.own) order by o.position)
			else '[]' end
		from (
			select s.position, s.offers, s.payload @> ${naming('merchant', 'ref')} as own from game.shop s where s.release_id = $1
		) o
	)`;
const { song, quest, completion, offering, harvest, tournament, collection, collection_reward } = BACKLINK_ROWS;
const DETAIL = {
	character: `jsonb_build_object('type', 'character', 'rest', e.payload, ${links({ quest, offering })}, ${SHOPS})`,
	item: `jsonb_build_object('type', 'item', ${links({ quest: song, harvest, tournament, collection, collection_reward })}, ${SHOPS},
		'rest', e.payload - 'acquisition' - 'uses',
		'acquisition', ${cuts('acquisition', 'method', 'get')}, 'uses', ${cuts('uses', 'use', 'use')})`,
	quest: `jsonb_build_object('type', 'quest', ${links({ completion })}, 'rest', e.payload - 'objectives', 'objectives', ${GOALS})`
};

/** Rows of a table with the texts of entities: each in the first language of $5 that it has. */
const ownTexts = (table: string, column: string) => `(
	select ${array(
		`jsonb_build_object('ref', ${refOf('x')}, 'field', x.field, '${column}', x.${column},
			'part', case when x.part_kind is not null
				then jsonb_build_object('kind', x.part_kind, 'position', x.part_position) end,
			'fallback', nullif(x.locale::text, ($5::text[])[1]))`,
		'x.entity_id'
	)}
	from unnest($2::text[], $3::text[], $4::boolean[]) w (type, id, own)
	-- Entity by entity: as a plain join the planner reads the texts of the whole release.
	cross join lateral (
		select distinct on (t.part_kind, t.part_position, t.field) t.*
		from game.${table} t
		where t.release_id = $1 and t.entity_type = w.type and t.entity_id = w.id
			and t.locale = any ($5::text[]) and (w.own or (t.field = 'name' and t.part_kind is null))
		order by t.part_kind, t.part_position, t.field, array_position($5::text[], t.locale::text)
	) x
)`;
const listTexts = (table: string, column: string, name: string, wanted: string) => `(
	select ${array(
		`jsonb_build_object('${name}', x.${column}, 'text', x.text, 'fallback', nullif(x.locale::text, ($5::text[])[1]))`,
		`x.${column}`
	)}
	from (
		select distinct on (t.${column}) t.*
		from game.${table} t
		where t.release_id = $1 and t.${column} = any (${wanted}) and t.locale = any ($5::text[])
		order by t.${column}, array_position($5::text[], t.locale::text)
	) x
)`;
const WORDS = `jsonb_build_object(
	'texts', ${ownTexts('localized_text', 'text')},
	'templates', ${ownTexts('text_template', 'segments')},
	'labels', ${listTexts('label', 'label', 'label', '$6::integer[]')},
	'kinds', ${listTexts('quest_kind', 'quest_kind', 'questKind', '$7::text[]')}
)`;
/** The entities of the lists $2 and $3, in that order. */
const WANTED = `from unnest($2::text[], $3::text[]) with ordinality w (type, id, n)
	join game.entity e on e.release_id = $1 and e.entity_type = w.type and e.entity_id = w.id`;

const RESULT_FACTS = `jsonb_build_object('ref', ${refOf('e')},
	'categories', (
		select ${array(`c.value -> 'label'`, 'c.n')}
		from jsonb_array_elements(e.payload -> 'classification') with ordinality c (value, n)
		where c.value #>> '{label,state}' = 'resolved'
	),
	'methods', (
		select coalesce(jsonb_agg(distinct a.value -> 'method'), '[]')
		from jsonb_array_elements(e.payload -> 'acquisition') a (value)
	),
	'quest', case when e.entity_type = 'quest'
		then jsonb_build_object('questKind', e.quest_kind, 'giver', e.payload -> 'giver') end)`;

const QUEST_OUTLINE = `jsonb_build_object(
	'kinds', (
		select coalesce(jsonb_object_agg(k.quest_kind, k.n), '{}') from (
			select quest_kind, count(*) as n from game.entity
			where release_id = $1 and entity_type = 'quest' group by quest_kind
		) k
	),
	'givers', (
		select ${array(`jsonb_build_object('id', g.giver_id, 'quests', g.n)`, 'length(g.giver_id), g.giver_id')} from (
			select giver_id, count(*) as n from game.entity
			where release_id = $1 and entity_type = 'quest' and giver_id is not null group by giver_id
		) g
	),
	'linked', (
		select ${array(`q.stated || jsonb_build_object('id', q.entity_id)`, 'q.position')} from (
			select e.entity_id, e.position, f.stated
			from game.entity e
			-- Without what is absent, null or empty.
			cross join lateral (
				select jsonb_object_agg(l.key, l.value) as stated from jsonb_each(e.payload) l
				where l.key in ('completionRequires', 'progressions', 'guideSteps', 'calendarGuidance', 'relations') and l.value not in ('null', '[]')
			) f
			where e.release_id = $1 and e.entity_type = 'quest' and f.stated is not null
		) q
	)
)`;

/** The language asked for, then English, then Japanese, as on every page. */
const languages = (locale: Locale) => [...new Set([locale, 'en', 'ja'])];
const typesAndIds = (refs: EntityRef[]) => [refs.map((r) => r.type), refs.map((r) => r.id)];

export type OpenSource = PageSource & { close(): Promise<void> };

/**
 * Reads the published release over one connection, with the rights of a visitor.
 *
 * The release is fixed when the source is opened. Every later query returns its answer together with
 * the release that is published at that very moment, which is one consistent view within a statement.
 * If it is not the fixed one any more, the answer is thrown away: so a page never mixes releases, and
 * a withdrawn release is gone at once, even for requests that began before.
 */
export async function openPostgresSource(connect: Connect, categories: CategoryCache = {}): Promise<OpenSource> {
	let connection: Connection;
	try {
		connection = await connect();
	} catch (error) {
		throw new SourceUnavailable('failed', error);
	}
	const close = () => connection.close().catch(() => {});
	let id: string;
	let release: WebRelease;
	try {
		await run(connection, 'begin transaction isolation level read committed read only');
		await run(connection, `select set_config('role', 'anon', true), set_config('statement_timeout', $1, true)`, [
			String(MAX_MILLISECONDS)
		]);
		const [found] = await run<{ state: string; id: string | null; game_version: string | null }>(
			connection,
			`select game.release_state() as state, game.visible_release()::text as id,
				(select game_version from game.release) as game_version`
		);
		if (found?.state === 'none' || found?.state === 'withdrawn') {
			// Nothing of a withdrawn release is kept.
			delete categories.current;
			throw new SourceUnavailable(found.state);
		}
		if (!found?.id) throw new SourceUnavailable('failed');
		id = found.id;
		const version = found.game_version;
		release = { gameVersion: version !== null && GAME_VERSION.test(version) ? version : null };
	} catch (error) {
		await close();
		throw error;
	}

	const askRow: Ask = async <Row extends { release: string | null }>(sql: string, parameters: unknown[]) => {
		const [row] = await run<Row>(connection, sql, parameters);
		if (row?.release !== id) throw new ReleaseChanged();
		return row;
	};
	/** `result` is one JSON value. $1 is always the release. */
	const ask = async <T>(result: string, from = '', parameters: unknown[] = []): Promise<T | undefined> => {
		const row = await askRow<{ release: string | null; result: T | null }>(
			`select game.visible_release()::text as release, (select ${result} ${from}) as result where $1::bigint is not null`,
			[id, ...parameters]
		);
		return row.result ?? undefined;
	};
	const list = async <T>(of: string, order: string, from: string, parameters: unknown[] = []) =>
		(await ask<T[]>(array(of, order), from, parameters)) ?? [];

	/** One page of the records of a type. */
	const recordsOf = async <T>(type: EntityRef['type'], offset: number, limit: number): Promise<Cut<T>> =>
		(await ask(
			`jsonb_build_object(
				'total', (select count(*) from game.entity where release_id = $1 and entity_type = $2),
				'rows', (select ${array('p.payload', 'p.position')} from (
					select payload, position from game.entity where release_id = $1 and entity_type = $2
					order by position limit $4 offset $3
				) p))`,
			'',
			[type, offset, limit]
		))!;

	/** What an answer has said about quests already. */
	const errands = new Map<string, boolean>();
	type Found = { backlinks: Record<string, Cut<Backlink & { errand?: boolean }>> };
	const withoutErrands = <T extends ItemDetail | QuestDetail | CharacterDetail>(detail: T): T => {
		for (const { rows } of Object.values((detail as Found).backlinks))
			for (const row of rows) {
				if (row.ref.type === 'quest') errands.set(row.ref.id, row.errand!);
				delete row.errand;
			}
		return detail;
	};

	return {
		release,
		close,
		search: createStoreNameSearch(askRow, id, categories),
		detail: async (ref, { list: named, page, size }: Window) => {
			if (ref.type !== 'item' && ref.type !== 'quest' && ref.type !== 'character') return undefined;
			const found = await ask<ItemDetail | QuestDetail | CharacterDetail>(
				DETAIL[ref.type],
				'from game.entity e where e.release_id = $1 and e.entity_type = $2 and e.entity_id = $3',
				// The name of the list is compared with those there are, so an unknown one simply finds nothing.
				[ref.type, ref.id, named ?? '', page, size]
			);
			return found && withoutErrands(found);
		},
		entities: async (refs) => (refs.length > 0 ? list('e.payload', 'w.n', WANTED, typesAndIds(refs)) : []),
		facts: async (refs) => {
			// Of the other types there is nothing to know.
			const known = refs.flatMap((ref) => {
				const errand = ref.type === 'quest' ? errands.get(ref.id) : undefined;
				return errand === undefined ? [] : [{ ref, errand, output: null }];
			});
			const wanted = refs.filter((r) => r.type === 'recipe' || (r.type === 'quest' && !errands.has(r.id)));
			if (wanted.length === 0) return known;
			const facts = `jsonb_build_object('ref', ${refOf('e')}, 'errand', e.errand_group is not null, 'output', e.output_ref)`;
			return [...known, ...(await list<EntityFacts>(facts, 'w.n', WANTED, typesAndIds(wanted)))];
		},
		resultFacts: async (refs) =>
			refs.length > 0 ? list(RESULT_FACTS, 'w.n', WANTED, typesAndIds(refs)) : [],
		words: async ({ own, named, labels, kinds }, locale) => {
			const refs = [...own, ...named];
			if (refs.length + labels.length + kinds.length === 0) return { texts: [], templates: [], labels: [], kinds: [] };
			const parameters = [...typesAndIds(refs), refs.map((_, i) => i < own.length), languages(locale), labels, kinds];
			return (await ask(WORDS, '', parameters))!;
		},
		names: async ({ type, questKind, giver, ids }, locale, offset, limit) => {
			// Only the conditions that apply, so that each form of the query can use its index.
			const parameters: unknown[] = [type, languages(locale), offset, limit];
			const also = (column: string, value: string | string[] | undefined) => {
				if (value === undefined) return '';
				const n = parameters.push(value) + 1;
				return `and e.${column} = ${Array.isArray(value) ? `any ($${n}::text[])` : `$${n}`}`;
			};
			const where = `${also('quest_kind', questKind)} ${also('giver_id', giver)} ${also('entity_id', ids)}`;
			return (await ask(
				`jsonb_build_object('total', count(*), 'named', count(*) filter (where f.named),
					'ids', coalesce(jsonb_agg(f.entity_id order by f.position)
						filter (where f.named and f.k > $4::bigint and f.k <= $4::bigint + $5::bigint), '[]'))`,
				`from (
					select n.*, count(*) filter (where n.named) over (order by n.position) as k
					from (
						select e.entity_id, e.position, exists (
							select from game.localized_text t
							where t.release_id = $1 and t.entity_type = $2 and t.entity_id = e.entity_id
								and t.part_kind is null and t.field = 'name'
								and t.locale = any ($3::text[])
						) as named
						from game.entity e where e.release_id = $1 and e.entity_type = $2 ${where}
					) n
				) f`,
				parameters
			))!;
		},
		count: async (type) =>
			(await ask<number>('count(*)', 'from game.entity where release_id = $1 and entity_type = $2', [type]))!,
		questOutline: async () => {
			type Stored = Parameters<typeof linkedQuest>[0];
			const found = (await ask<Omit<QuestOutline, 'linked'> & { linked: Stored[] }>(QUEST_OUTLINE))!;
			return { ...found, linked: found.linked.flatMap((q) => linkedQuest(q) ?? []) };
		},
		records: (type, offset, limit) => recordsOf(type, offset, limit),
		progressions: () =>
			list(
				`jsonb_build_object('id', entity_id, 'progressionKind', progression_kind, 'character', progression_character)`,
				'position',
				`from game.entity where release_id = $1 and entity_type = 'progression'`
			),
		errandOutline: () =>
			list(
				`jsonb_build_object('id', entity_id, 'list', errand_group)`,
				'position',
				'from game.entity where release_id = $1 and errand_group is not null'
			),
		errands: (ids) =>
			list(
				`jsonb_build_object('ref', ${refOf('e')}, 'questKind', e.quest_kind, 'rewards', e.payload -> 'rewards',
					'objectives', (
						select ${array(
							`jsonb_build_object('position', o.value -> 'position', 'kind', o.value -> 'kind',
								'target', o.value -> 'target', 'targetTags', o.value -> 'targetTags', 'quantity', o.value -> 'quantity',
								'things', o.value -> 'things', 'numbers', o.value -> 'numbers')`,
							'o.n'
						)}
						from jsonb_array_elements(e.payload -> 'objectives') with ordinality o (value, n)
					))`,
				'w.n',
				WANTED,
				[ids.map(() => 'quest'), ids]
			),
		systemItems: async (system, offset, limit) =>
			(await ask(
				`jsonb_build_object(
					'total', (select count(*) from game.entity where release_id = $1 and systems ? $2),
					'rows', (select ${array(`jsonb_build_object('id', p.id, 'systems', jsonb_build_object($2::text, p.own))`, 'p.position')} from (
						select entity_id as id, payload #> array['systems', $2] as own, position
						from game.entity where release_id = $1 and systems ? $2
						order by position limit $4 offset $3
					) p))`,
				'',
				[system, offset, limit]
			))!,
		shopOutline: () =>
			list(
				`jsonb_build_object('position', position, 'currencies', currencies, 'stock', jsonb_build_object('length', offers))`,
				'position',
				'from game.shop where release_id = $1'
			),
		shops: (positions) =>
			list(
				's.payload',
				'w.n',
				`from unnest($2::integer[]) with ordinality w (position, n)
				join game.shop s on s.release_id = $1 and s.position = w.position`,
				[positions]
			)
	};
}
