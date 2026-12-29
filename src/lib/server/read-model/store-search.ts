import { LOCALES } from '../../contracts/locales.ts';
import { isUnspaced, searchKey } from '../../contracts/search-key.ts';
import { SURFACES, type Surface } from '../../contracts/systems.ts';
import { ITEM_KINDS, type ItemKind, type LabelRow } from '../../contracts/web.ts';
import { notStatedKind } from '../../search-address.ts';
import { WAYS } from './store-ways.ts';
import type { FilteredList } from '../../filters.ts';
import { CANDIDATES, LARGE_KANA, nearest, nearRule, SMALL_KANA, type Candidate } from './near.ts';
import type { OpeningRecords } from './openings.ts';
import type { SongRecord } from './songs.ts';
import type { OutlineRow } from './outline.ts';
import type { TileRows } from './tiles.ts';
import type { CollectionOutline, QuestOutline } from './source.ts';
import { BETWEEN_WORDS, BY_NUMBER, categoriesOf, countKinds, PLACES, type NameHit, type NameSearch, type KindCount, type UsedCategory, type Category } from './search.ts';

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
	current?: { release: string; mark: string; categories: Category[]; kinds: KindCount[]; sides: Surface[]; dyes: boolean; options: Map<string, { kind: string; label: number }[]> };
	/** What the lists can be narrowed by. */
	outlines?: { mark: string; lists: Partial<Record<FilteredList, OutlineRow[]>>; quests?: QuestOutline; collections?: CollectionOutline[]; openings?: OpeningRecords; songs?: SongRecord[]; tiles?: TileRows };
};

/*
 * Each statement reads the published release and the rows from one consistent view, so one answer
 * is never from two releases. The release is named although row security has the same condition: a
 * connection with more rights must not find more.
 */
const PUBLISHED = 'published as materialized (select game.visible_release() as id)';
const OF_RELEASE = 'release_id = (select id from published)';

/** SQL: `takesDye` of search.ts. */
export const TAKES_DYE = `jsonb_path_exists(e.payload, '$.systems.dye[*].dyeing.value ? (exists(@.accepts[*]) || exists(@.accent[*]) || exists(@.parts[*].accepts[*]))')`;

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
	-- Items with the same categories are counted together.
	(
		select coalesce(jsonb_agg(jsonb_build_object('kind', k.kind, 'labels', k.labels, 'count', k.n)), '[]')
		from (
			select s.kind, s.labels, count(*) as n from (
				select e.payload ->> 'kind' as kind, (
					select coalesce(jsonb_agg(distinct (c.value ->> 'kind') || '|' || coalesce(c.value #>> '{label,label}', '')), '[]')
					from jsonb_array_elements(e.payload -> 'classification') c (value)
				) as labels
				from game.entity e
				where e.${OF_RELEASE} and e.entity_type = 'item' and e.payload ? 'kind' and not e.name_withheld and (select id::text from published) is distinct from $1::text
			) s group by 1, 2
		) k
	) as kinds,
	(select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'label', label, 'nameless', nameless, 'id', id) order by first), '[]') from used) as used,
	(
		select coalesce(jsonb_agg(jsonb_build_object('label', l.label, 'locale', l.locale, 'text', l.text)), '[]')
		from game.label l where l.${OF_RELEASE} and l.label in (select label from used)
	) as labels,
	(
		select coalesce(jsonb_agg(distinct p.value -> 'surface'), '[]')
		from game.entity e
		cross join lateral jsonb_path_query(e.payload, '$.systems.placement.value[*] ? (@.surfaceState == "read_in_client")') p (value)
		where e.${OF_RELEASE} and e.entity_type = 'item' and (select id::text from published) is distinct from $1::text
	) as sides,
	-- Not \`exists\`: hoping for an early hit, the planner would read the whole table.
	(
		select coalesce(bool_or(${TAKES_DYE}), false)
		from game.entity e
		where e.${OF_RELEASE} and e.entity_type = 'item' and (select id::text from published) is distinct from $1::text
	) as dyes`;

/** SQL for the key with a space in the place of what stands between words. */
const spaced = (key: string) => `translate(${key}, '${BETWEEN_WORDS.replaceAll("'", "''")}', '${' '.repeat(BETWEEN_WORDS.length)}')`;
/**
 * SQL: the text begins a word of a key. Replacing in every key is most of the work of a search for a single letter, and
 * changes only a key with one of these characters. In a key without them, only a space stands before a word.
 */
const BEGINS_WORD = `(strpos(search_key, ' ' || ${spaced('$1::text')}) > 0
	or (search_key ~ '[${BETWEEN_WORDS.replaceAll("'", "''").replace(/[\]\\[^]/g, '\\$&')}]' and strpos(${spaced('search_key')}, ' ' || ${spaced('$1::text')}) > 0))`;
/** One number has the place and, below this, the language: the least one is the best name. */
const LANGUAGE = 100;
/** There is a condition that only an item can meet. */
const ITEMS_ONLY = '($8::jsonb is not null or $9::text is not null or $10::text is not null or $11::boolean or $12::text is not null or $13::text is not null or $14::text[] is not null)';

/*
 * $1: the key of the text. $2: it is in a script without spaces. $3: types. $4: the language of the reader.
 * $5: all languages in order. $6, $7: offset and limit. $8: conditions for the categories of an item,
 * each a list of which one must be there, or a kind of categories of which none may be there; null: none. $9: the way to get an item; null: any.
 * $10: the side on which the client places it; null: any. $11: only what takes a dye.
 * $12: a use of an item; null: any. $13: what kind of item it is; null: any.
 * $14: only these items; null: all.
 * The text is only ever compared with strpos and starts_with, in which no character is special.
 */
type Order = { page: string; hits: string };
/** The best match first. */
const BY_PLACE: Order = { page: `select * from hit order by place, id::numeric, type`, hits: 'p.place, p.id::numeric, p.type' };
/** By the key of the name that the reader sees, in the order of the code points: no collation of a server has a part in it. */
const BY_NAME: Order = {
	page: `select hit.*, s.search_key as name_key
	from hit
	left join game.search_entry s
		on s.${OF_RELEASE} and s.locale = $4::text and s.entity_type = hit.name_type and s.entity_id = hit.name_id
	order by s.search_key collate "C" nulls last, hit.id::numeric, hit.type`,
	hits: 'p.name_key collate "C" nulls last, p.id::numeric, p.type'
};
/** By what kind of item it is. What is none, or of no known kind, is last. */
const BY_KIND: Order = {
	page: `select hit.*, array_position(array[${ITEM_KINDS.map((k) => `'${k}'`).join()}], e.payload ->> 'kind') as kind_place
	from hit
	left join game.entity e on e.${OF_RELEASE} and e.entity_type = 'item' and hit.type = 'item' and e.entity_id::text = hit.id
	order by kind_place nulls last, hit.place, hit.id::numeric, hit.type`,
	hits: 'p.kind_place nulls last, p.place, p.id::numeric, p.type'
};
const find = (order: Order, hits: string) => `
with ${PUBLISHED},
candidate as (
	select n.entity_type, n.entity_id, n.locale, n.written_in, n.search_key, n.locale = $4::text as shown,
		-- A name stands once in its own language, and again for each language that borrows it.
		-- Without a text the names that the reader sees are enough.
		strpos(n.search_key, $1::text) > 0 and (n.locale = $4::text or ($1::text <> '' and n.locale = n.written_in)) as fits
	from game.search_entry n
	where n.${OF_RELEASE}
),
best as materialized (
	select * from (
		-- The best name, by the order in search.ts; of equally good ones the first in the order of the languages. Null: none fits.
		select entity_type::text as type, entity_id::text as id,
			min(case when fits then
				(array[${PLACES.join()}])[
					case when search_key = $1::text or $1::text = '' then 0 when starts_with(search_key, $1::text) then 3
						when $2::boolean or ${BEGINS_WORD} then 6 else 9 end
					+ case when shown then 1 when written_in = 'en' then 2 else 3 end
				] * ${LANGUAGE} + array_position($5::text[], locale::text)
			end) as place_and_language
		from candidate
		where shown or fits
		group by entity_type, entity_id
		having bool_or(shown)
	) named
	where place_and_language is not null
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
	select r.id, o.search_key, o.name
	from recipe r
	join game.search_entry o
		on o.${OF_RELEASE} and o.locale = $4::text and o.entity_type = r.name_type and o.entity_id = r.name_id
),
allowed as materialized (
	select e.entity_id::text as id
	from game.entity e
	where e.${OF_RELEASE} and e.entity_type = 'item' and ${ITEMS_ONLY}
		and ($9::text is null or (e.payload -> 'acquisition' @> jsonb_build_array(jsonb_build_object('method', $9::text))
			and exists (select 1 from ${WAYS} where a.value ->> 'method' = $9::text)))
		and ($10::text is null or e.payload #> '{systems,placement,value}' @> jsonb_build_array(jsonb_build_object('surface', $10::text, 'surfaceState', 'read_in_client')))
		and (not $11::boolean or ${TAKES_DYE})
		and ($12::text is null or e.payload -> 'uses' @> jsonb_build_array(jsonb_build_object('use', $12::text)))
		and ($13::text is null or e.payload ->> 'kind' = $13::text)
		and ($14::text[] is null or e.entity_id::text = any ($14::text[]))
		and ($8::jsonb is null or not exists (
			select from jsonb_array_elements($8::jsonb) c (options)
			where case jsonb_typeof(c.options)
				when 'string' then e.payload -> 'classification' @> jsonb_build_array(jsonb_build_object('kind', c.options))
				else not exists (
					-- The other branch would be an error for a word, and which one comes first is not promised.
					select from jsonb_array_elements(case jsonb_typeof(c.options) when 'array' then c.options else '[]' end) o (part) where e.payload -> 'classification' @> o.part
				)
			end
		))
),
target as (
	select type, id, type as name_type, id as name_id
	from best
	where type <> 'recipe' and type = any ($3::text[])
		and (not ${ITEMS_ONLY} or (type = 'item' and id in (select id from allowed)))
	union all
	select 'recipe', id, name_type, name_id from recipe where not ${ITEMS_ONLY}
),
-- What has no name in any language, if nothing is looked for or its number is. A withheld name is not a missing one.
nameless as (
	select e.entity_type::text as type, e.entity_id::text as id
	from game.entity e
	where e.${OF_RELEASE} and e.entity_type::text = any ($3::text[]) and ($1::text = '' or e.entity_id::text = $1::text)
		and (not ${ITEMS_ONLY} or (e.entity_type = 'item' and e.entity_id::text in (select id from allowed)))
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
	select type, id, null::text as name_type, null::text as name_id, ${BY_NUMBER} as place, null::text as locale
	from nameless
	union all
	select t.*, b.place_and_language / ${LANGUAGE}, ($5::text[])[b.place_and_language % ${LANGUAGE}]
	from target t
	join best b on b.type = t.name_type and b.id = t.name_id
),
page as (
	${order.page} offset $6::bigint limit $7::bigint
)
select (select id::text from published) as release,
	(select count(*)::integer from hit) as total,
	${hits} as hits`;
const withNames = (order: Order) => find(order, `(
		select coalesce(jsonb_agg(jsonb_build_object(
			'ref', jsonb_build_object('type', p.type, 'id', p.id),
			-- In the language of the reader stands the name that is shown.
			'match', case when p.locale <> $4::text then (
				select jsonb_build_object('locale', n.locale, 'text', n.name)
				from game.search_entry n
				where n.${OF_RELEASE} and n.locale = p.locale and n.entity_type = p.name_type and n.entity_id = p.name_id
			) end,
			'twin', case when p.type = 'recipe' then exists (
				select from recipe_shown o where o.search_key = s.search_key and o.name = s.name and o.id <> p.id
			) else exists (
				select from game.search_entry o
				where o.${OF_RELEASE} and o.locale = $4::text and o.entity_type = p.type
					and o.search_key = s.search_key and o.name = s.name and o.entity_id <> p.id
			) end
		) order by ${order.hits}), '[]')
		from page p
		left join lateral (
			select n.search_key, n.name from game.search_entry n
			where n.${OF_RELEASE} and n.locale = $4::text and n.entity_type = p.name_type and n.entity_id = p.name_id
		) s on true
	)`);
/** Without a look at the names of each of them. */
const bare = (order: Order) => find(order, `(
		select coalesce(jsonb_agg(jsonb_build_object('ref', jsonb_build_object('type', p.type, 'id', p.id), 'match', null, 'twin', false)
			order by ${order.hits}), '[]')
		from page p
	)`);
const FIND = { place: withNames(BY_PLACE), name: withNames(BY_NAME), kind: withNames(BY_KIND) };
const FIND_BARE = { place: bare(BY_PLACE), name: bare(BY_NAME), kind: bare(BY_KIND) };

/*
 * candidatesIn of near.ts. $1: how much a name must share with the text. $2: types. $3: how many letters the text has.
 * $4: all languages in order. From $5 on: the parts looked for. Only their number and weights change the statement, never what is in them:
 * a list of them would be opened again for every name, which takes much longer.
 */
const near = (weights: number[]) => `
with ${PUBLISHED},
product as materialized (
	select e.payload #>> '{output,ref,type}' as type, e.payload #>> '{output,ref,id}' as id
	from game.entity e
	where e.${OF_RELEASE} and e.entity_type = 'recipe' and 'recipe' = any ($2::text[]) and e.payload #>> '{output,state}' = 'resolved'
),
compared as (
	select n.entity_type, n.entity_id, n.locale, n.written_in,
		case when n.written_in = 'ja' then translate(n.search_key, '${SMALL_KANA}', '${LARGE_KANA}') else n.search_key end as key
	from game.search_entry n
	where n.${OF_RELEASE} and n.locale = n.written_in and ((n.entity_type::text = any ($2::text[]) and n.entity_type <> 'recipe')
		or ('recipe' = any ($2::text[]) and (n.entity_type::text, n.entity_id::text) in (select type, id from product)))
),
counted as (
	select c.*, ${weights.map((weight, i) => `(strpos(c.key, $${i + 5}::text) > 0)::integer * ${weight}`).join(' + ')} as shared
	from compared c
),
candidate as (
	select c.*, abs(length(c.key) - $3::integer) as longer
	from counted c
	where c.shared >= $1::integer
	order by c.shared desc, longer, c.entity_id::text::numeric, array_position($4::text[], c.locale::text)
	limit ${CANDIDATES}
)
select (select id::text from published) as release,
	(
		select coalesce(jsonb_agg(jsonb_build_object('id', c.entity_id::text, 'locale', n.locale, 'text', n.name, 'key', n.search_key)
			order by c.shared desc, c.longer, c.entity_id::text::numeric, array_position($4::text[], c.locale::text)), '[]')
		from candidate c
		join game.search_entry n on n.${OF_RELEASE} and n.locale = c.locale and n.entity_type = c.entity_type and n.entity_id = c.entity_id
	) as names`;

/** The search of the in-memory index, answered by the store. */
export function createStoreNameSearch(ask: Ask, release: string, cache: CategoryCache = {}, mark = release): NameSearch {
	const read = async () => {
		const known = cache.current?.mark === mark ? cache.current : null;
		const { used, labels, kinds, sides, dyes } = await ask<{
			release: string | null;
			used: UsedCategory[];
			labels: LabelRow[];
			kinds: { kind: ItemKind; labels: string[]; count: number }[];
			sides: Surface[];
			dyes: boolean;
		}>(CATEGORIES, [known && release]);
		if (known) return known;
		const { categories, keys } = categoriesOf(used, labels);
		const options = Map.groupBy(
			used.filter(({ kind, label }) => keys.has(`${kind}|${label}`)),
			({ kind, label }) => keys.get(`${kind}|${label}`)!
		);
		return (cache.current = { release, mark, categories, kinds: countKinds(kinds, keys), sides: SURFACES.filter((s) => sides.includes(s)), dyes, options });
	};
	/** Asked once by one search: all its answers are from one release. */
	let loaded: ReturnType<typeof read> | undefined;
	const load = () => (loaded ??= read());
	return {
		release,
		categories: async () => (await load()).categories,
		kinds: async () => (await load()).kinds,
		sides: async () => (await load()).sides,
		dyes: async () => (await load()).dyes,
		async find({ text, types, categories, method, kind, use, side, dyed, only, order, locale, offset, limit, bare }) {
			const known = categories.length > 0 ? await load() : null;
			const wanted =
				known &&
				categories.map((key) =>
					notStatedKind(key) ?? (known.options.get(key) ?? []).map(({ kind, label }) => [{ kind, label: { label } }])
				);
			const key = searchKey(text);
			const { total, hits } = await ask<{ release: string | null; total: number; hits: NameHit[] }>((bare ? FIND_BARE : FIND)[order ?? 'place'], [
				key,
				isUnspaced(key),
				[...types],
				locale,
				[...LOCALES],
				offset,
				limit,
				wanted && JSON.stringify(wanted),
				method,
				side ?? null,
				dyed ?? false,
				use ?? null,
				kind ?? null,
				only ? [...only] : null
			]);
			return { total, hits };
		},
		async near({ text, types, ...where }) {
			const rule = nearRule(searchKey(text));
			if (!rule) return [];
			const { names } = await ask<{ release: string | null; names: Candidate[] }>(near(rule.parts.map((p) => p.weight)), [
				rule.least,
				[...types],
				rule.letters.length,
				[...LOCALES],
				...rule.parts.map((p) => p.text)
			]);
			return nearest(names, rule, where);
		}
	};
}
