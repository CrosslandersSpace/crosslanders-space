import { allBrings, type QuestRow } from './quest-brings.ts';
import { chooseTexts, type DialogueTextRow, type WebDialogue } from '../../contracts/dialogue.ts';
import { languagesFor, type Locale } from '../../contracts/locales.ts';
import { EDGE_REFERENCES } from '../../contracts/quest-relations.ts';
import type { ReferenceKind } from '../../contracts/references.ts';
import { GAME_VERSION, type EntityRef, type WebProgression, type WebRelease } from '../../contracts/web.ts';
import {
	SourceUnavailable,
	type Backlink,
	type CharacterDetail,
	type CollectionOutline,
	type Cut,
	type EntityFacts,
	type FestivalQuest,
	type ItemDetail,
	type PageSource,
	type QuestDetail,
	type QuestOutline,
	type Window
} from './source.ts';
import type { Category } from './search.ts';
import { withoutWithdrawn } from '../../contracts/conceal.ts';
import { entityKey, MATCHES_IN_LIST, MATCHES_OF_MANY } from './lists.ts';
import type { OpeningRecords } from './openings.ts';
import type { SongRecord } from './songs.ts';
import { TILE_CLASSES, type TileRows } from './tiles.ts';
import { labelsIn, outlineOf, type RawRow } from './outline.ts';
import { heldOf, holdersOf, OUTLINES } from './store-outline.ts';
import { STAND_IN, WAYS } from './store-ways.ts';
import { createStoreNameSearch, TAKES_DYE, type Ask, type CategoryCache } from './store-search.ts';

/** One connection for one request. `query` takes one statement. */
export type Connection = {
	query<Row>(sql: string, parameters?: unknown[]): Promise<{ rows: Row[] }>;
	close(): Promise<void>;
};
export type Connect = () => Promise<Connection>;

/** Another release was published, or this one or a record withdrawn or given back, since the request began. */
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

/** Of the entity: what `facts` tells. */
const factsOf = (table: string) => `'errand', ${table}.errand_group is not null, 'output', ${table}.output_ref`;
/** Of the quest or recipe that a row of game.reference is from, so that nothing has to ask for it. */
const FACTS = `(
	select jsonb_build_object(${factsOf('q')}) from game.entity q
	where q.release_id = $1 and r.from_type in ('quest', 'recipe') and q.entity_type = r.from_type and q.entity_id = r.from_id
)`;
const FROM = `jsonb_build_object('type', r.from_type, 'id', r.from_id)`;
/** The place in its list, for the page it is on. Without what is withdrawn before it, if anything is. */
const PLACE = `case when r.list_position is null or not $7::boolean then r.list_position else (
	select count(*) from game.entity b join game.entity s on s.release_id = $1 and s.entity_type = r.from_type and s.entity_id = r.from_id
	where b.release_id = $1 and b.entity_type = r.from_type and b.position < s.position
) end`;
/** One page of each kind of naming of the entity e. A release from before the table has none. */
const BACKLINKS = `(
	select coalesce(jsonb_object_agg(kind, jsonb_build_object('total', total, 'rows', rows)), '{}')
	from (
		select r.kind, count(*) as total,
			coalesce(jsonb_agg(
				jsonb_build_object('ref', ${FROM}, 'state', r.state, 'condition', r.condition, 'at', ${PLACE}, 'facts', ${FACTS})
				order by r.position
			) filter (where r.k > (r.page - 1) * $6 and r.k <= r.page * $6), '[]') as rows
		from (
			select n.*, row_number() over (partition by n.kind order by n.position) as k,
				case when 'in-' || n.kind = $4 then $5::bigint else 1 end as page
			from game.reference n
			-- Those two are told by MAKES.
			where n.release_id = $1 and n.to_type = e.entity_type and n.to_id = e.entity_id and n.kind not in ('recipe', 'building')
		) r
		group by r.kind
	) grouped
)`;
/** Whether the merchant of the shop s has a name in some language. */
const NAMED = `exists (
	select from game.localized_text t
	where t.release_id = $1 and t.entity_type = s.merchant_ref ->> 'type' and t.entity_id = s.merchant_ref ->> 'id'
		and t.part_kind is null and t.field = 'name'
)`;
/** What takes the item e as a material, and whether its uses have what that makes. */
const MAKES = `(
	select ${array(
		`jsonb_build_object('ref', ${FROM}, 'kind', r.kind, 'state', r.state, 'condition', r.condition,
			'output', o.output, 'listed', coalesce(o.output ->> 'type' = 'item' and o.output ->> 'id' = any (c.crafted), false))`,
		'r.position'
	)}
	from (
		select array(
			select u.value #>> '{target,ref,id}' from jsonb_array_elements(e.payload -> 'uses') u (value) where u.value ->> 'use' = 'craft'
		) as crafted
	) c
	join game.reference r on r.release_id = $1 and r.kind in ('recipe', 'building') and r.to_type = 'item' and r.to_id = e.entity_id
	cross join lateral (
		select case when r.kind = 'building' then ${FROM} else (
			select q.output_ref from game.entity q where q.release_id = $1 and q.entity_type = r.from_type and q.entity_id = r.from_id
		) end as output
	) o
)`;
/** All shops if e is the merchant of one. */
const SHOPS = `(
	select case when bool_or(o.own) then
		jsonb_agg(jsonb_build_object('position', o.position, 'offers', o.offers, 'own', o.own, 'named', o.named) order by o.position)
		else '[]' end
	from (
		select s.position, s.offers, coalesce(s.merchant_ref = ${refOf('e')}, false) as own, ${NAMED} as named from game.shop s where s.release_id = $1
	) o
)`;
const LINKS = `'shops', ${SHOPS}, 'backlinks', ${BACKLINKS}`;
const DETAIL = {
	character: `jsonb_build_object('type', 'character', 'rest', e.payload, ${LINKS})`,
	item: `jsonb_build_object('type', 'item', ${LINKS}, 'makes', ${MAKES},
		'rest', e.payload - 'acquisition' - 'uses',
		'acquisition', ${cuts('acquisition', 'method', 'get')}, 'uses', ${cuts('uses', 'use', 'use')})`,
	quest: `jsonb_build_object('type', 'quest', ${LINKS}, 'rest', e.payload - 'objectives', 'objectives', ${GOALS})`
};

const WANTED_TEXTS = 'unnest($2::text[], $3::text[], $4::boolean[]) w (type, id, own)';
/** All texts of the entities that a page is about, each in the first language of $5 that it has. */
const textsIn = (table: string, column: string) => `
	select x.entity_type, x.entity_id, x.field, x.part_kind, x.part_position, x.locale, x.${column}
	from ${WANTED_TEXTS}
	-- Entity by entity: as a plain join the planner reads the texts of the whole release.
	cross join lateral (
		select distinct on (t.part_kind, t.part_position, t.field) t.*
		from game.${table} t
		where t.release_id = $1 and t.entity_type = w.type and t.entity_id = w.id
			and t.locale = any ($5::text[])
		order by t.part_kind, t.part_position, t.field, array_position($5::text[], t.locale::text)
	) x
	where w.own`;
const textRows = (column: string, from: string) => `(
	select ${array(
		`jsonb_build_object('ref', ${refOf('x')}, 'field', x.field, '${column}', x.${column},
			'part', case when x.part_kind is not null
				then jsonb_build_object('kind', x.part_kind, 'position', x.part_position) end,
			'fallback', nullif(x.locale::text, ($5::text[])[1]))`,
		'x.entity_id'
	)}
	from (${from}) x
)`;
/*
 * Of what is only mentioned the name is enough. The search has every name ready in the language of the reader: one
 * row instead of one for each language.
 */
const OWN_TEXTS = textRows('text', `
	select n.entity_type, n.entity_id, 'name' as field, null as part_kind, null::integer as part_position, n.written_in as locale, n.name as text
	from ${WANTED_TEXTS}
	-- Entity by entity here too, whatever the planner takes the number of them to be.
	cross join lateral (
		select s.* from game.search_entry s
		where s.release_id = $1 and s.locale = ($5::text[])[1] and s.entity_type = w.type and s.entity_id = w.id offset 0
	) n
	where not w.own
	union all
	${textsIn('localized_text', 'text')}`);
/** A name has no gaps, so that of something mentioned is never among them. */
const OWN_TEMPLATES = textRows('segments', textsIn('text_template', 'segments'));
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
	'texts', ${OWN_TEXTS},
	'templates', ${OWN_TEMPLATES},
	'labels', ${listTexts('label', 'label', 'label', '$6::integer[]')},
	'kinds', ${listTexts('quest_kind', 'quest_kind', 'questKind', '$7::text[]')},
	'withheld', (
		select coalesce(jsonb_agg(e.entity_id), '[]')
		from unnest($2::text[], $3::text[]) w (type, id)
		join game.entity e on e.release_id = $1 and e.entity_type = w.type and e.entity_id = w.id
		where e.name_withheld
	),
	'notShown', case when $8::boolean then (
		select coalesce(jsonb_agg(jsonb_build_object('id', w.id,
			'name', 'name' = any (n.fields) or (w.type = 'announcement' and 'title' = any (n.fields)))), '[]')
		from unnest($2::text[], $3::text[]) w (type, id)
		cross join lateral (select game.texts_not_shown(w.type, w.id) as fields) n
		where cardinality(n.fields) > 0
	) else '[]' end
)`;
/** The entities of the lists $2 and $3, in that order. */
const WANTED = `from unnest($2::text[], $3::text[]) with ordinality w (type, id, n)
	join game.entity e on e.release_id = $1 and e.entity_type = w.type and e.entity_id = w.id`;

const RESULT_FACTS = `jsonb_build_object('ref', ${refOf('e')}, 'kind', e.payload -> 'kind',
	'categories', (
		select ${array(`c.value -> 'label'`, 'c.n')}
		from jsonb_array_elements(e.payload -> 'classification') with ordinality c (value, n)
		where c.value #>> '{label,state}' = 'resolved'
	),
	'methods', (
		select coalesce(jsonb_agg(distinct a.value -> 'method'), '[]')
		from ${WAYS}
	),
	'quest', case when e.entity_type = 'quest'
		then jsonb_build_object('questKind', e.quest_kind, 'giver', e.payload -> 'giver') end)`;
/*
 * Item by item, and only the facts are sorted. As a join the planner reads the whole table for thousands of results,
 * and sorts the records themselves.
 */
const RESULT_FACTS_OF = `from (
	select w.n, ${RESULT_FACTS} as fact
	from unnest($2::text[], $3::text[]) with ordinality w (type, id, n)
	cross join lateral (
		select x.* from game.entity x where x.release_id = $1 and x.entity_type = w.type and x.entity_id = w.id offset 0
	) e
	offset 0
) f`;

const questsWith = (condition: string) => `(
	select ${array('e.entity_id', 'e.position')} from game.entity e
	where e.release_id = $1 and e.entity_type = 'quest' and ${condition}
)`;
const QUEST_OUTLINE = `jsonb_build_object(
	'kinds', (
		select coalesce(jsonb_object_agg(k.quest_kind, k.n), '{}') from (
			select quest_kind, count(*) as n from game.entity
			where release_id = $1 and entity_type = 'quest' group by quest_kind
		) k
	),
	'byKind', (
		select coalesce(jsonb_object_agg(k.quest_kind, k.ids), '{}') from (
			select e.quest_kind, ${array('e.entity_id', 'e.position')} as ids from game.entity e
			where e.release_id = $1 and e.entity_type = 'quest' group by e.quest_kind
		) k
	),
	'givers', (
		select ${array(`jsonb_build_object('id', g.giver_id, 'quests', g.n)`, 'length(g.giver_id), g.giver_id')} from (
			select giver_id, count(*) as n from game.entity
			where release_id = $1 and entity_type = 'quest' and giver_id is not null group by giver_id
		) g
		-- A thing can give a quest too, and the list is of people. Nor is somebody who is withdrawn.
		where exists (select from game.entity c where c.release_id = $1 and c.entity_type = 'character' and c.entity_id = g.giver_id)
	),
	'links', (
		select ${array(`jsonb_build_object('kind', r.kind, 'from', r.from_id, 'to', r.to_id)`, 'r.position')}
		from game.reference r
		where r.release_id = $1 and r.from_type = 'quest'
			and r.kind in (${Object.keys(EDGE_REFERENCES).map((kind) => `'${kind}'`).join(', ')})
	),
	'levels', ${questsWith(`jsonb_array_length(e.payload -> 'progressions') > 0`)},
	'days', ${questsWith(`jsonb_path_exists(e.payload, '$.calendarGuidance.value[0]')`)},
	'recipes', ${questsWith(`jsonb_path_exists(e.payload, '$.recipeUnlocks.value[0]')`)},
	'goals', (
		select coalesce(jsonb_object_agg(g.kind, g.ids), '{}') from (
			select k.kind, ${array('e.entity_id', 'e.position')} as ids
			from game.entity e cross join lateral (
				select distinct o.value ->> 'kind' as kind from jsonb_array_elements(e.payload -> 'objectives') o (value)
			) k
			where e.release_id = $1 and e.entity_type = 'quest' group by k.kind
		) g
	),
	'rows', (
		select ${array(
			`jsonb_build_object('id', e.entity_id, 'giver', e.payload -> 'giver', 'rewards', jsonb_path_query_array(e.payload, '$.rewards[*][*]'),
				'levels', (
					select ${array(`jsonb_build_object('target', l.value -> 'target', 'level', l.value -> 'level', 'character', coalesce(p.progression_character, '{"state": "not_given"}'))`, 'l.n')}
					from jsonb_array_elements(e.payload -> 'progressions') with ordinality l (value, n)
					left join game.entity p on p.release_id = $1 and p.entity_type = 'progression' and p.entity_id = l.value #>> '{target,ref,id}'
				))`,
			'e.position'
		)}
		from game.entity e where e.release_id = $1 and e.entity_type = 'quest'
	)
)`;

const TILES = `jsonb_build_object(
	'items', (
		select ${array(
			`jsonb_build_object('id', e.entity_id, 'kind', e.payload -> 'kind', 'dyed', ${TAKES_DYE},
				'dyeing', jsonb_path_query_array(e.payload, '$.systems.dye[*].dyeing.value ? (exists(@.accepts))'),
				'classes', (
					select ${array(`jsonb_build_object('kind', c.value -> 'kind', 'label', c.value -> 'label')`, 'c.n')}
					from jsonb_array_elements(e.payload -> 'classification') with ordinality c (value, n) where c.value ->> 'kind' in (${TILE_CLASSES.map((kind) => `'${kind}'`).join(', ')})
				),
				'buy', (
					select ${array(
						`jsonb_build_object('via', a.value -> 'via', 'quantity', a.value -> 'quantity', 'costs', a.value -> 'costs')
							|| case when a.value ? 'gives' then jsonb_build_object('gives', a.value -> 'gives') else '{}' end`,
						'a.n'
					)}
					from jsonb_array_elements(e.payload -> 'acquisition') with ordinality a (value, n)
					where a.value ->> 'method' = 'buy' and not ${STAND_IN}
				))`,
			'e.position'
		)}
		from game.entity e where e.release_id = $1 and e.entity_type = 'item'
	),
	'grades', (
		select ${array(`jsonb_build_object('label', l.label, 'text', l.text)`, 'l.label')}
		from game.label l
		where l.release_id = $1 and l.locale = 'en' and l.label in (
			select (c.value #>> '{label,label}')::integer
			from game.entity e cross join lateral jsonb_array_elements(e.payload -> 'classification') c (value)
			where e.release_id = $1 and e.entity_type = 'item' and c.value ->> 'kind' = 'rarity'
		)
	),
	'merchants', (
		select ${array(
			`jsonb_build_object('ref', s.ref, 'name', (
				select n.name from game.search_entry n
				where n.release_id = $1 and n.locale = 'en' and n.entity_type = s.ref ->> 'type' and n.entity_id = s.ref ->> 'id'
			))`,
			's.ref'
		)}
		from (
			select distinct a.value #> '{via,ref}' as ref
			from game.entity e cross join lateral jsonb_array_elements(e.payload -> 'acquisition') a (value)
			where e.release_id = $1 and e.entity_type = 'item' and a.value ->> 'method' = 'buy' and a.value #>> '{via,state}' = 'resolved'
		) s
	)
)`;
const OPENINGS = `jsonb_build_object(
	'levels', (
		select ${array(`jsonb_build_object('id', e.entity_id, 'level', l.value -> 'level', 'unlocks', l.value -> 'unlocks')`, 'e.position, l.n')}
		from game.entity e cross join lateral jsonb_array_elements(e.payload -> 'levels') with ordinality l (value, n)
		where e.release_id = $1 and e.entity_type = 'progression' and jsonb_array_length(l.value -> 'unlocks') > 0
	),
	'quests', (
		select ${array(`jsonb_build_object('id', e.entity_id, 'state', e.payload #> '{opens,state}', 'opens', e.payload #> '{opens,value}')`, 'e.position')}
		from game.entity e
		where e.release_id = $1 and e.entity_type = 'quest' and jsonb_typeof(e.payload #> '{opens,value}') = 'array'
	),
	'things', (
		select ${array(
			`jsonb_build_object('ref', ${refOf('e')}, 'gates', (
				select ${array(`jsonb_build_object('state', g.value -> 'state', 'gate', g.value -> 'value')`, 'g.n')}
				from jsonb_array_elements(e.payload -> 'openedBy') with ordinality g (value, n) where jsonb_typeof(g.value -> 'value') = 'object'
			))`,
			'e.position'
		)}
		from game.entity e
		where e.release_id = $1 and e.entity_type in ('item', 'character') and jsonb_typeof(e.payload -> 'openedBy') = 'array' and e.payload -> 'openedBy' <> '[]'
	)
)`;

/** The language asked for, then English, then Japanese, as on every page. */
const typesAndIds = (refs: EntityRef[]) => [refs.map((r) => r.type), refs.map((r) => r.id)];

/** `id`: its number in the store. `mark`: the same only for the same rows in the same store, with the same withdrawn. */
export type Published = { id: string; mark: string };
export type OpenSource = PageSource & {
	readonly published: Published;
	/** Throws ReleaseChanged if another release is published by now, or none. */
	confirm(): Promise<void>;
	close(): Promise<void>;
};

/**
 * Reads the published release over one connection, with the rights of a visitor.
 *
 * The release is fixed when the source is opened. Every later query returns its answer together with
 * the release that is published at that very moment, which is one consistent view within a statement.
 * If it is not the fixed one any more, the answer is thrown away: so a page never mixes releases, and
 * a withdrawn release is gone at once, even for requests that began before. The same holds for a withdrawn record.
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
	let mark: string;
	let rights: string;
	/** Something is withdrawn. */
	let hides: boolean;
	let release: WebRelease;
	try {
		await run(connection, 'begin transaction isolation level read committed read only');
		await run(connection, `select set_config('role', 'anon', true), set_config('statement_timeout', $1, true)`, [
			String(MAX_MILLISECONDS)
		]);
		const [found] = await run<{ state: string; id: string | null; mark: string | null; rights: string; hides: boolean; game_version: string | null }>(
			connection,
			`select game.release_state() as state, game.visible_release()::text as id, game.release_mark() as mark,
				game.rights_generation()::text as rights, game.has_withdrawals() as hides,
				(select game_version from game.release) as game_version`
		);
		if (found?.state === 'none' || found?.state === 'withdrawn') {
			// Nothing of a withdrawn release is kept.
			delete categories.current;
			delete categories.outlines;
			throw new SourceUnavailable(found.state);
		}
		if (!found?.id || !found.mark) throw new SourceUnavailable('failed');
		({ id, mark } = found as Published);
		({ rights, hides } = found);
		const version = found.game_version;
		release = { gameVersion: version !== null && GAME_VERSION.test(version) ? version : null };
	} catch (error) {
		await close();
		throw error;
	}

	const askRow: Ask = async <Row extends { release: string | null }>(sql: string, parameters: unknown[]) => {
		const [row] = await run<Row & { rights: string }>(
			connection,
			`select answer.*, game.rights_generation()::text as rights from (${sql}) answer`,
			parameters
		);
		if (row?.release !== id || row.rights !== rights) throw new ReleaseChanged();
		return row;
	};
	/** `result` is one JSON value. $1 is always the release. */
	const ask = async <T>(result: string, from = '', parameters: unknown[] = []): Promise<T | undefined> => {
		const sql = `select game.visible_release()::text as release, (select ${result} ${from}) as result where $1::bigint is not null`;
		const row = await askRow<{ release: string | null; result: T | null; gone?: EntityRef[] }>(
			// `offset 0`: the answer is made once and then looked through.
			hides ? `select answer.*, game.not_shown_in(to_jsonb(answer.result)) as gone from (${sql} offset 0) answer` : sql,
			[id, ...parameters]
		);
		return withoutWithdrawn(row.result, row.gone ?? []) ?? undefined;
	};
	/** What is kept of this release: anew as soon as the mark is another one. */
	const outlines = () => (categories.outlines?.mark === mark ? categories.outlines : (categories.outlines = { mark, lists: {} }));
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

	/** What an answer has said about quests and recipes already. */
	const known = new Map<string, EntityFacts>();
	type WithFacts = { ref: EntityRef; facts?: Omit<EntityFacts, 'ref'> | null };
	type Found = { backlinks: Record<string, Cut<Backlink & WithFacts>> };
	const remember = (row: WithFacts) => {
		if (row.facts) known.set(entityKey(row.ref), { ref: row.ref, ...row.facts });
		delete row.facts;
	};
	const remembered = <T extends ItemDetail | QuestDetail | CharacterDetail>(detail: T): T => {
		for (const { rows } of Object.values((detail as Found).backlinks))
			for (const row of rows) remember(row);
		if (detail.type === 'item')
			for (const { ref, kind, output } of detail.makes ?? []) if (kind === 'recipe') known.set(entityKey(ref), { ref, errand: false, output });
		return detail;
	};

	const words: PageSource['words'] = async ({ own, named, labels, kinds }, locale) => {
		const refs = [...own, ...named];
		if (refs.length + labels.length + kinds.length === 0) return { texts: [], templates: [], labels: [], kinds: [], withheld: [], notShown: [] };
		const parameters = [...typesAndIds(refs), refs.map((_, i) => i < own.length), languagesFor(locale), labels, kinds, hides];
		return (await ask(WORDS, '', parameters))!;
	};

	return {
		release,
		published: { id, mark },
		confirm: async () => void (await askRow('select game.visible_release()::text as release', [])),
		close,
		search: createStoreNameSearch(askRow, id, categories, mark),
		detail: async (ref, { list: named, page, size }: Window) => {
			if (ref.type !== 'item' && ref.type !== 'quest' && ref.type !== 'character') return undefined;
			const found = await ask<ItemDetail | QuestDetail | CharacterDetail>(
				DETAIL[ref.type],
				'from game.entity e where e.release_id = $1 and e.entity_type = $2 and e.entity_id = $3',
				// The name of the list is compared with those there are, so an unknown one simply finds nothing.
				[ref.type, ref.id, named ?? '', page, size, hides]
			);
			return found && remembered(found);
		},
		items: async (ids, { list: named, page, size }) =>
			ids.length > 0 ? (await list<ItemDetail>(DETAIL.item, 'w.n', WANTED, [ids.map(() => 'item'), ids, named ?? '', page, size, hides])).map(remembered) : [],
		entities: async (refs) => (refs.length > 0 ? list('e.payload', 'w.n', WANTED, typesAndIds(refs)) : []),
		facts: async (refs) => {
			// Of the other types there is nothing to know.
			const told = refs.flatMap((ref) => known.get(entityKey(ref)) ?? []);
			const wanted = refs.filter((r) => (r.type === 'recipe' || r.type === 'quest') && !known.has(entityKey(r)));
			if (wanted.length === 0) return told;
			const facts = `jsonb_build_object('ref', ${refOf('e')}, ${factsOf('e')})`;
			return [...told, ...(await list<EntityFacts>(facts, 'w.n', WANTED, typesAndIds(wanted)))];
		},
		resultFacts: async (refs) =>
			refs.length > 0 ? list('f.fact', 'f.n', RESULT_FACTS_OF, typesAndIds(refs)) : [],
		words,
		names: async ({ type, questKind, giver, ids }, locale, offset, limit) => {
			// Only the conditions that apply, so that each form of the query can use its index.
			const parameters: unknown[] = [type, languagesFor(locale), offset, limit, hides];
			const also = (column: string, value: string | string[] | undefined) => {
				if (value === undefined) return '';
				const n = parameters.push(value) + 1;
				return `and e.${column} = ${Array.isArray(value) ? `any ($${n}::text[])` : `$${n}`}`;
			};
			const where = `${also('quest_kind', questKind)} ${also('giver_id', giver)} ${also('entity_id', ids)}`;
			return (await ask(
				`jsonb_build_object('total', count(*) filter (where not f.name_withheld),
					'named', count(*) filter (where f.named and not f.name_withheld),
					'withheld', count(*) filter (where f.name_withheld),
					'notShown', coalesce(jsonb_agg(f.entity_id order by f.k) filter (where f.not_shown), '[]'),
					'ids', coalesce(jsonb_agg(f.entity_id order by f.k)
						filter (where not f.name_withheld and f.k > $4::bigint and f.k <= $4::bigint + $5::bigint), '[]'))`,
				`from (
					select n.*, row_number() over (order by n.name_withheld, n.named desc, n.position) as k,
						case when $6::boolean and not n.named and not n.name_withheld
							then 'name' = any (game.texts_not_shown($2, n.entity_id)) else false end as not_shown
					from (
						select e.entity_id, e.position, e.name_withheld, exists (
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
		notShown: async ({ type, id: number }) => hides && ((await ask<boolean>('game.is_not_shown($2, $3)', '', [type, number])) ?? false),
		allNames: (type, locale) =>
			list(
				`jsonb_build_object('id', n.entity_id, 'text', n.name, 'fallback', nullif(n.written_in::text, $3::text))`,
				'n.entity_id',
				'from game.search_entry n where n.release_id = $1 and n.entity_type = $2 and n.locale = $3',
				[type, locale]
			),
		count: async (type) =>
			(await ask<number>('count(*)', 'from game.entity where release_id = $1 and entity_type = $2', [type]))!,
		things: async (type) =>
			(
				await list<{ id: string; emote: boolean; kinds: Category['kind'][]; labels: number[] }>(
					`jsonb_build_object('id', e.entity_id, 'emote', coalesce(e.systems ? 'emote', false),
						'kinds', ${type === 'item' ? `jsonb_path_query_array(c.own, '$[*] ? (exists (@.label.label)).kind')` : `'[]'::jsonb`},
						'labels', ${type === 'item' ? `jsonb_path_query_array(c.own, '$[*].label.label')` : `'[]'::jsonb`})`,
					'e.position',
					// `offset 0`: the list is taken out of the record once and not for each use.
					`from game.entity e cross join lateral (select e.payload -> 'classification' as own offset 0) c
					where e.release_id = $1 and e.entity_type = $2`,
					[type]
				)
			).map(({ id: thing, emote, kinds, labels }) => ({ id: thing, emote, classes: kinds.map((kind, i) => ({ kind, label: labels[i]! })) })),
		itemMethods: () =>
			list(
				`jsonb_build_object('id', e.entity_id, 'methods', (select coalesce(jsonb_agg(distinct a.value -> 'method'), '[]') from ${WAYS}))`,
				'e.position',
				`from game.entity e where e.release_id = $1 and e.entity_type = 'item'`
			),
		questOutline: async () => {
			const kept = outlines();
			if (kept.quests) return kept.quests;
			// The rows are long and only the short entries made from them are kept.
			const { rows, ...outline } = (await ask<Omit<QuestOutline, 'brings'> & { rows: QuestRow[] }>(QUEST_OUTLINE))!;
			return (kept.quests = { ...outline, brings: allBrings(rows) });
		},
		records: (type, offset, limit) => recordsOf(type, offset, limit),
		progressions: () =>
			list(
				`jsonb_build_object('id', entity_id, 'progressionKind', progression_kind, 'character', progression_character)`,
				'position',
				`from game.entity where release_id = $1 and entity_type = 'progression'`
			),
		progressionRecords: async (ids) => {
			type Row = { record: WebProgression; aims: WithFacts[]; festivalQuests: (WithFacts & FestivalQuest)[] };
			const naming = (kind: ReferenceKind, more: string) => `(
					select ${array(`jsonb_build_object('ref', ${FROM}, 'facts', ${FACTS}${more})`, 'r.position')}
					from game.reference r
					where r.release_id = $1 and r.to_type = 'progression' and r.to_id = e.entity_id and r.kind = '${kind}'
				)`;
			const found = await list<Row>(
				`jsonb_build_object('record', e.payload, 'aims', ${naming('quest', '')}, 'festivalQuests', ${naming('festival_quest', `, 'state', r.state, 'giver', (
					select q.payload -> 'giver' from game.entity q where q.release_id = $1 and q.entity_type = r.from_type and q.entity_id = r.from_id
				)`)})`,
				'w.n',
				WANTED,
				[ids.map(() => 'progression'), ids]
			);
			return found.map(({ record, aims, festivalQuests }) => {
				for (const quest of [...aims, ...festivalQuests]) remember(quest);
				return { record, aims: aims.map((a) => a.ref), festivalQuests: festivalQuests.map(({ ref, state, giver }) => ({ ref, state, giver })) };
			});
		},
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
								'matches', case when jsonb_typeof(o.value -> 'targetMatches') = 'array' then jsonb_build_object(
									'total', jsonb_array_length(o.value -> 'targetMatches'),
									'rows', case when jsonb_array_length(o.value -> 'targetMatches') <= ${MATCHES_IN_LIST} then o.value -> 'targetMatches'
										else jsonb_path_query_array(o.value -> 'targetMatches', '$[0 to ${MATCHES_OF_MANY - 1}]') end) end,
								'things', o.value -> 'things', 'numbers', o.value -> 'numbers')
								|| case when o.value ? 'named' then jsonb_build_object('named', o.value -> 'named') else '{}' end`,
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
		systemsOf: (system, ids) =>
			list(
				`jsonb_build_object('id', e.entity_id, 'systems', jsonb_build_object($4::text, e.payload #> array['systems', $4]))`,
				'w.n',
				`${WANTED} and e.systems ? $4`,
				[ids.map(() => 'item'), ids, system]
			),
		goods: (ids, rows) => {
			/** The first entries at this place, and how many there are. */
			const first = (field: string, where: string, names: string[]) => `(
				select jsonb_build_object('total', count(*), 'rows', coalesce(jsonb_agg(
					jsonb_build_object(${names.map((n) => `'${n}', f.value -> '${n}'`).join(', ')})
						|| case when f.value ? 'gives' then jsonb_build_object('gives', f.value -> 'gives') else '{}' end order by f.k
				) filter (where f.k <= $4), '[]'))
				from (
					select r.value, row_number() over (order by r.n) as k
					from jsonb_array_elements(e.payload -> '${field}') with ordinality r (value, n) where ${where}
				) f
			)`;
			const paid = (condition: string) => first('uses', `r.value ->> 'use' = 'buy' and r.value ->> 'match' ${condition} 'tags'`, ['target', 'merchant', 'quantity', 'purchaseQuantity']);
			return list(
				`jsonb_build_object('id', e.entity_id, 'buy', ${first('acquisition', `r.value ->> 'method' = 'buy'`, ['via', 'quantity', 'costs'])},
					'sell', e.payload -> 'sell', 'exchange', ${paid('<>')}, 'exchange_condition', ${paid('=')})`,
				'w.n',
				WANTED,
				[ids.map(() => 'item'), ids, rows]
			);
		},
		sales: (ids) =>
			list(`jsonb_build_object('id', e.entity_id, 'sell', e.payload -> 'sell')`, 'w.n', WANTED, [ids.map(() => 'item'), ids]),
		outline: async (name) => {
			const { lists } = outlines();
			const { row, order, from } = OUTLINES[name];
			const known = lists[name];
			if (known) return known;
			const rows = await list<RawRow>(row, order, from);
			return (lists[name] = outlineOf(rows, (await words({ own: [], named: [], labels: labelsIn(rows), kinds: [] }, 'en')).labels));
		},
		holders: (relation, ids) =>
			list(`jsonb_build_object('id', h.id, 'named', h.named)`, 'h.position', `from (${holdersOf(relation)}) h`, [ids]),
		held: (relation, ids) =>
			list(`jsonb_build_object('thing', h.thing, 'id', h.id, 'named', h.named)`, 'h.position, h.thing', `from (${heldOf(relation)}) h`, [ids]),
		shopOutline: () =>
			list(
				`jsonb_build_object('position', s.position, 'named', ${NAMED}, 'currencies', s.currencies, 'stock', jsonb_build_object('length', s.offers))`,
				's.position',
				'from game.shop s where s.release_id = $1'
			),
		collectionOutline: async () =>
			(outlines().collections ??= await list<CollectionOutline>(
				`jsonb_build_object('id', e.entity_id, 'kind', e.payload -> 'kind', 'categories', e.payload -> 'categories', 'groups', e.payload -> 'groups')`,
				'e.position',
				`from game.entity e where e.release_id = $1 and e.entity_type = 'collection'`
			)),
		songs: async () =>
			(outlines().songs ??= await list<SongRecord>(
				`jsonb_build_object('ref', ${refOf('e')}, 'song', e.payload -> 'song', 'acquisition', e.payload -> 'acquisition', 'names', coalesce((
					select jsonb_agg(distinct n.name) from game.search_entry n
					where n.release_id = e.release_id and n.entity_type = e.entity_type and n.entity_id = e.entity_id
				), '[]'))`,
				'e.position',
				`from game.entity e where e.release_id = $1 and e.entity_type = 'item' and jsonb_typeof(e.payload -> 'song') = 'object'`
			)),
		tiles: async () => (outlines().tiles ??= (await ask<TileRows>(TILES))!),
		openings: async () => (outlines().openings ??= (await ask<OpeningRecords>(OPENINGS))!),
		shops: (positions) =>
			list(
				's.payload',
				'w.n',
				`from unnest($2::integer[]) with ordinality w (position, n)
				join game.shop s on s.release_id = $1 and s.position = w.position`,
				[positions]
			),
		withDialogue: async (ids) =>
			ids.length === 0
				? []
				: list('w.id', 'w.n', 'from unnest($2::text[]) with ordinality w (id, n) join game.dialogue d on d.release_id = $1 and d.quest_id = w.id', [ids]),
		dialogue: async (quest, locale) => {
			const textsIn = (languages: Locale[]) =>
				list<DialogueTextRow>(
					`jsonb_build_object('quest', t.quest_id, 'locale', t.locale, 'texts', t.texts)`,
					't.locale',
					'from game.dialogue_text t where t.release_id = $1 and t.quest_id = $2 and t.locale = any ($3::text[])',
					[quest, languages]
				);
			const dialogue = await ask<WebDialogue>('d.payload', 'from game.dialogue d where d.release_id = $1 and d.quest_id = $2', [quest]);
			if (!dialogue) return hides && (await ask<boolean>('game.is_dialogue_not_shown($2)', '', [quest])) ? 'not_shown' : null;
			// Nearly always the first two languages have everything. The others are ten times as much.
			const [first, second, ...others] = languagesFor(locale) as [Locale, Locale, ...Locale[]];
			const near = await textsIn([first, second]);
			const texts = chooseTexts(near, dialogue.texts, locale);
			return { dialogue, texts: texts.includes(null) ? chooseTexts([...near, ...(await textsIn(others))], dialogue.texts, locale) : texts };
		}
	};
}
