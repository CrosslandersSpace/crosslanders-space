-- What the pages ask for without reading whole records: a record can be larger than a megabyte.
-- All columns repeat a part of the payload, so they show nothing new.

alter table game.entity
	add column quest_kind text generated always as (payload ->> 'questKind') stored,
	add column giver_id text generated always as (
		case when payload #>> '{giver,state}' = 'resolved' then payload #>> '{giver,ref,id}' end
	) stored,
	-- Null: in no errand list, or the export does not say.
	add column errand_group jsonb generated always as (
		case when payload #>> '{errandGroup,state}' <> 'not_given' then payload -> 'errandGroup' end
	) stored,
	add column output_ref jsonb generated always as (
		case when payload #>> '{output,state}' = 'resolved' then payload #> '{output,ref}' end
	) stored,
	add column progression_kind text generated always as (payload ->> 'progressionKind') stored,
	add column progression_character jsonb generated always as (
		case when payload ->> 'type' = 'progression' then payload -> 'character' end
	) stored;

alter table game.shop
	add column currencies jsonb generated always as (payload -> 'currencies') stored,
	add column offers integer generated always as (jsonb_array_length(payload -> 'stock')) stored;

create index entity_order on game.entity (release_id, entity_type, position);
create index entity_giver on game.entity (release_id, giver_id, position) where giver_id is not null;
create index entity_errand on game.entity (release_id, position) where errand_group is not null;
-- Which entities have a name that a reader of a language can be shown.
create index localized_text_name on game.localized_text (release_id, entity_type, entity_id, locale)
	where field = 'name' and part_kind is null;

-- Why visitors see nothing. The public pointer is empty after its first switch only when the
-- release it showed was withdrawn.
create function game.release_state() returns text
	language sql stable security definer set search_path = ''
	return (
		select case
			when game.visible_release() is not null then 'published'
			when a.generation > 0 then 'withdrawn'
			else 'none'
		end
		from ops.active_release a
		where a.channel = 'public'
	);
revoke all on function game.release_state() from public;
grant execute on function game.release_state() to anon;
