import { LOCALES } from '../../contracts/locales.ts';
import { searchKey } from '../../contracts/search-key.ts';
import type { LabelRow } from '../../contracts/web.ts';
import { categoriesOf, type Category, type NameHit, type NameSearch } from './search.ts';

/** Takes one statement and its parameters. The connection has the rights of a visitor: the role anon. */
export type Queryable = {
	query<Row>(sql: string, parameters?: unknown[]): Promise<{ rows: Row[] }>;
};

/** Not the same as finding nothing: there is no release to search in. */
export class NothingPublished extends Error {}

/** Categories by the release they are of. It can be kept for as long as the server runs. */
export type CategoryCache = {
	current?: { release: string; categories: Category[]; options: Map<string, { kind: string; label: number }[]> };
};

/*
 * Each statement reads the published release and the rows from one consistent view, so one answer
 * is never from two releases. The release is named although row security has the same condition: a
 * connection with more rights must not find more.
 */
const PUBLISHED = 'published as materialized (select game.visible_release() as id)';
const OF_RELEASE = 'release_id = (select id from published)';

/** $1: the release whose categories are known. For it the lists are empty. */
const CATEGORIES = `
with ${PUBLISHED},
used as materialized (
	select c.value ->> 'kind' as kind, (c.value #>> '{label,label}')::integer as label,
		min(array[e.position, c.n]) as first
	from game.entity e
	cross join lateral jsonb_array_elements(e.payload -> 'classification') with ordinality c (value, n)
	where e.${OF_RELEASE} and e.entity_type = 'item' and c.value #>> '{label,state}' = 'resolved'
		and (select id::text from published) is distinct from $1::text
	group by 1, 2
)
select (select id::text from published) as release,
	(select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'label', label) order by first), '[]') from used) as used,
	(
		select coalesce(jsonb_agg(jsonb_build_object('label', l.label, 'locale', l.locale, 'text', l.text)), '[]')
		from game.label l where l.${OF_RELEASE} and l.label in (select label from used)
	) as labels`;

/*
 * $1 and $2: the general and the Turkish key of the text. $3: types. $4: the language of the reader.
 * $5: all languages in order. $6, $7: offset and limit. $8: conditions for the categories of an item,
 * each a list of which one must be there; null: none. $9: the way to get an item; null: any.
 * The text is only ever compared with strpos and starts_with, in which no character is special.
 */
const FIND = `
with ${PUBLISHED},
fitting as (
	select n.entity_type, n.entity_id, n.locale,
		case when n.search_key = w.key then 0 when starts_with(n.search_key, w.key) then 1 else 2 end as rank
	from game.search_entry n
	cross join lateral (select case when n.written_in = 'tr' then $2::text else $1::text end as key) w
	-- A name stands once in its own language, and again for each language that borrows it.
	-- Without a text the names that the reader sees are enough.
	where n.${OF_RELEASE} and strpos(n.search_key, w.key) > 0
		and case when $1::text = '' then n.locale = $4::text else n.locale = n.written_in end
),
best as materialized (
	-- The best name; of equally good ones the first in the order of the languages.
	select entity_type::text as type, entity_id::text as id,
		min(rank * 100 + array_position($5::text[], locale::text)) as rank_and_language
	from fitting
	group by entity_type, entity_id
),
recipe as materialized (
	select e.entity_id as id, e.payload #>> '{output,ref,type}' as name_type, e.payload #>> '{output,ref,id}' as name_id
	from game.entity e
	where e.${OF_RELEASE} and e.entity_type = 'recipe' and 'recipe' = any ($3::text[])
		and e.payload #>> '{output,state}' = 'resolved'
),
-- Names of recipes as this reader sees them. Looked up once: as a part of the last select the
-- planner may read it again for every result.
recipe_shown as materialized (
	select r.id, o.search_key
	from recipe r
	join game.search_entry o
		on o.${OF_RELEASE} and o.locale = $4::text and o.entity_type = r.name_type and o.entity_id = r.name_id
),
allowed as materialized (
	select e.entity_id::text as id
	from game.entity e
	where e.${OF_RELEASE} and e.entity_type = 'item' and ($8::jsonb is not null or $9::text is not null)
		and ($9::text is null or e.payload -> 'acquisition' @> jsonb_build_array(jsonb_build_object('method', $9::text)))
		and ($8::jsonb is null or not exists (
			select from jsonb_array_elements($8::jsonb) c (options)
			where not exists (
				select from jsonb_array_elements(c.options) o (part) where e.payload -> 'classification' @> o.part
			)
		))
),
target as (
	select type, id, type as name_type, id as name_id
	from best
	where type <> 'recipe' and type = any ($3::text[])
		and (($8::jsonb is null and $9::text is null) or (type = 'item' and id in (select id from allowed)))
	union all
	select 'recipe', id, name_type, name_id from recipe where $8::jsonb is null and $9::text is null
),
hit as materialized (
	select t.*, b.rank_and_language / 100 as rank, ($5::text[])[b.rank_and_language % 100] as locale,
		s.search_key as shown,
		case when s.search_key = w.key then 0 when starts_with(s.search_key, w.key) then 1
			when strpos(s.search_key, w.key) > 0 then 2 else 3 end as shown_rank
	from target t
	join best b on b.type = t.name_type and b.id = t.name_id
	join game.search_entry s
		on s.${OF_RELEASE} and s.locale = $4::text and s.entity_type = t.name_type and s.entity_id = t.name_id
	cross join lateral (select case when s.written_in = 'tr' then $2::text else $1::text end as key) w
),
page as (
	select * from hit order by rank, id::numeric, type offset $6::bigint limit $7::bigint
)
select (select id::text from published) as release,
	(select count(*)::integer from hit) as total,
	(
		select coalesce(jsonb_agg(jsonb_build_object(
			'ref', jsonb_build_object('type', p.type, 'id', p.id),
			'match', case when p.rank < p.shown_rank then (
				select jsonb_build_object('locale', n.locale, 'text', n.name)
				from game.search_entry n
				where n.${OF_RELEASE} and n.locale = p.locale and n.entity_type = p.name_type and n.entity_id = p.name_id
			) end,
			'twin', case when p.type = 'recipe' then exists (
				select from recipe_shown o where o.search_key = p.shown and o.id <> p.id
			) else exists (
				select from game.search_entry o
				where o.${OF_RELEASE} and o.locale = $4::text and o.entity_type = p.type
					and o.search_key = p.shown and o.entity_id <> p.id
			) end
		) order by p.rank, p.id::numeric, p.type), '[]')
		from page p
	) as hits`;

/** The search of the in-memory index, answered by the store. */
export function createStoreNameSearch(db: Queryable, cache: CategoryCache = {}): NameSearch {
	const ask = async <Row extends { release: string | null }>(sql: string, parameters: unknown[]) => {
		const row = (await db.query<Row>(sql, parameters)).rows[0];
		if (!row?.release) throw new NothingPublished('no release is published');
		return row as Row & { release: string };
	};
	const load = async () => {
		const known = cache.current;
		const { release, used, labels } = await ask<{
			release: string | null;
			used: Omit<Category, 'key'>[];
			labels: LabelRow[];
		}>(CATEGORIES, [known?.release ?? null]);
		if (release === known?.release) return known;
		const { categories, keys } = categoriesOf(used, labels);
		const options = Map.groupBy(
			used.filter(({ kind, label }) => keys.has(`${kind}|${label}`)),
			({ kind, label }) => keys.get(`${kind}|${label}`)!
		);
		return (cache.current = { release, categories, options });
	};
	return {
		async categories() {
			const { release, categories } = await load();
			return { release, categories };
		},
		async find({ text, types, categories, method, locale, offset, limit }) {
			const parameters = [searchKey(text), searchKey(text, 'tr'), [...types], locale, [...LOCALES], offset, limit];
			// Another release can come between the two questions, and its label numbers are others.
			for (let attempt = 0; attempt < 3; attempt++) {
				const known = categories.length > 0 ? await load() : null;
				const wanted = known && categories.map((key) =>
					(known.options.get(key) ?? []).map(({ kind, label }) => [{ kind, label: { state: 'resolved', label } }])
				);
				const found = await ask<{ release: string | null; total: number; hits: NameHit[] }>(FIND, [
					...parameters,
					wanted && JSON.stringify(wanted),
					method
				]);
				if (!known || known.release === found.release) return found;
			}
			throw new Error('the release changes with every question');
		}
	};
}
