import { LOCALES } from '../../contracts/locales.ts';
import { searchKey } from '../../contracts/search-key.ts';
import type { LabelRow } from '../../contracts/web.ts';
import type { FilteredList } from '../../filters.ts';
import type { OutlineRow } from './outline.ts';
import type { CollectionOutline, QuestOutline } from './source.ts';
import { categoriesOf, type NameHit, type NameSearch, type UsedCategory, type Category } from './search.ts';

/**
 * Asks one statement that returns one row, with the rights of a visitor. The row names its release;
 * the asker refuses one that is not of the release of this search.
 */
export type Ask = <Row extends { release: string | null }>(sql: string, parameters: unknown[]) => Promise<Row>;

/**
 * The categories of one release. It can be kept for as long as the server runs: it is used only
 * after the store has said that this release is still the published one. `mark`: of the release with what
 * is withdrawn of it, because a record that was given back or taken away changes them.
 */
export type CategoryCache = {
	current?: { release: string; mark: string; categories: Category[]; options: Map<string, { kind: string; label: number }[]> };
	/** What the lists can be narrowed by. */
	outlines?: { mark: string; lists: Partial<Record<FilteredList, OutlineRow[]>>; quests?: QuestOutline; collections?: CollectionOutline[] };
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
		c.value #>> '{label,state}' = 'no_text' as nameless, min(e.entity_id::bigint)::text as id,
		min(array[e.position, c.n]) as first
	from game.entity e
	cross join lateral jsonb_array_elements(e.payload -> 'classification') with ordinality c (value, n)
	where e.${OF_RELEASE} and e.entity_type = 'item' and c.value #> '{label,label}' is not null
		and (select id::text from published) is distinct from $1::text
	group by 1, 2, 3
)
select (select id::text from published) as release,
	(select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'label', label, 'nameless', nameless, 'id', id) order by first), '[]') from used) as used,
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
candidate as (
	select n.entity_type, n.entity_id, n.locale, n.written_in, n.search_key, w.key, n.locale = $4::text as shown,
		-- A name stands once in its own language, and again for each language that borrows it.
		-- Without a text the names that the reader sees are enough.
		strpos(n.search_key, w.key) > 0
			and case when $1::text = '' then n.locale = $4::text else n.locale = n.written_in end as fits
	from game.search_entry n
	cross join lateral (select case when n.written_in = 'tr' then $2::text else $1::text end as key) w
	where n.${OF_RELEASE}
),
best as materialized (
	-- The best name; of equally good ones the first in the order of the languages. The name that the
	-- reader sees comes from the same pass: a common letter would look up thousands of them one by one.
	select entity_type::text as type, entity_id::text as id,
		min(
			case when search_key = key then 0 when starts_with(search_key, key) then 1 else 2 end * 100
				+ array_position($5::text[], locale::text)
		) filter (where fits) as rank_and_language,
		min(search_key) filter (where shown) as shown,
		min(written_in) filter (where shown) as written_in
	from candidate
	where fits or shown
	group by entity_type, entity_id
	having bool_or(fits) and bool_or(shown)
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
-- What has no name in any language, if nothing is looked for or its number is. A withheld name is not a missing one.
nameless as (
	select e.entity_type::text as type, e.entity_id::text as id
	from game.entity e
	where e.${OF_RELEASE} and e.entity_type::text = any ($3::text[]) and ($1::text = '' or e.entity_id::text = $1::text)
		and (($8::jsonb is null and $9::text is null) or (e.entity_type = 'item' and e.entity_id::text in (select id from allowed)))
		and not e.name_withheld
		and case when e.entity_type = 'recipe' then e.entity_id::text not in (select id::text from recipe_shown)
			and e.entity_id::text not in (
				select r.id::text from recipe r
				join game.entity p on p.${OF_RELEASE} and p.entity_type = r.name_type and p.entity_id = r.name_id and p.name_withheld
			)
			else not exists (
				select from game.search_entry n
				where n.${OF_RELEASE} and n.locale = $4::text and n.entity_type = e.entity_type and n.entity_id = e.entity_id
			) end
),
hit as materialized (
	select type, id, null::text as name_type, null::text as name_id, 3 as rank, null::text as locale, null::text as shown, 3 as shown_rank
	from nameless
	union all
	select t.*, b.rank_and_language / 100 as rank, ($5::text[])[b.rank_and_language % 100] as locale,
		b.shown,
		case when b.shown = w.key then 0 when starts_with(b.shown, w.key) then 1
			when strpos(b.shown, w.key) > 0 then 2 else 3 end as shown_rank
	from target t
	join best b on b.type = t.name_type and b.id = t.name_id
	cross join lateral (select case when b.written_in = 'tr' then $2::text else $1::text end as key) w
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
export function createStoreNameSearch(ask: Ask, release: string, cache: CategoryCache = {}, mark = release): NameSearch {
	const load = async () => {
		const known = cache.current?.mark === mark ? cache.current : null;
		const { used, labels } = await ask<{
			release: string | null;
			used: UsedCategory[];
			labels: LabelRow[];
		}>(CATEGORIES, [known && release]);
		if (known) return known;
		const { categories, keys } = categoriesOf(used, labels);
		const options = Map.groupBy(
			used.filter(({ kind, label }) => keys.has(`${kind}|${label}`)),
			({ kind, label }) => keys.get(`${kind}|${label}`)!
		);
		return (cache.current = { release, mark, categories, options });
	};
	return {
		release,
		categories: async () => (await load()).categories,
		async find({ text, types, categories, method, locale, offset, limit }) {
			const known = categories.length > 0 ? await load() : null;
			const wanted =
				known &&
				categories.map((key) =>
					(known.options.get(key) ?? []).map(({ kind, label }) => [{ kind, label: { label } }])
				);
			const { total, hits } = await ask<{ release: string | null; total: number; hits: NameHit[] }>(FIND, [
				searchKey(text),
				searchKey(text, 'tr'),
				[...types],
				locale,
				[...LOCALES],
				offset,
				limit,
				wanted && JSON.stringify(wanted),
				method
			]);
			return { total, hits };
		}
	};
}
