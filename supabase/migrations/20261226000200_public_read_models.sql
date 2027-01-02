-- What the website reads. Rows are written only by ops.promote_release and never changed.
-- The payloads are the records of src/lib/contracts/web.ts.

create domain game.entity_type as text
	check (value in ('item', 'character', 'quest', 'recipe', 'progression', 'collection'));
create domain game.entity_id as text check (value ~ '^[1-9][0-9]*$');
create domain game.locale as text check (
	value in ('ja', 'en', 'de', 'es', 'es-ES', 'fr', 'it', 'ko', 'pl', 'pt-BR', 'tr', 'zh-Hans', 'zh-Hant')
);
create domain game.text_field as text
	check (value in ('name', 'description', 'bio', 'gift_hint', 'hint', 'title'));
-- A text for readers: not blank, and without a named gap, whose name would be internal.
create domain game.words as text check (value ~ '\S' and value !~ '\{[^{}]*\}');

-- `unavailable` would tell visitors that something exists and is not published.
create function game.is_concealed(payload jsonb) returns boolean
	language sql immutable strict parallel safe set search_path = ''
	return not pg_catalog.jsonb_path_exists(payload, '$.** ? (@.state == "unavailable")');

create table game.release (
	release_id bigint primary key references ops.release,
	game_version text check (game_version ~ '^\d+(\.\d+){1,3}$'),
	projection_version integer not null
);

create table game.entity (
	release_id bigint not null references game.release,
	entity_type game.entity_type not null,
	entity_id game.entity_id not null,
	-- Order of the export: lists and their pages depend on it.
	position integer not null,
	payload jsonb not null check (game.is_concealed(payload)),
	primary key (release_id, entity_type, entity_id),
	unique (release_id, position),
	check (payload ->> 'type' = entity_type and payload ->> 'id' = entity_id)
);

-- Shops have no ID. The position is not one: it holds only within the release.
create table game.shop (
	release_id bigint not null references game.release,
	position integer not null,
	payload jsonb not null check (game.is_concealed(payload)),
	primary key (release_id, position),
	check (payload ->> 'type' = 'shop')
);

create table game.localized_text (
	release_id bigint not null,
	entity_type game.entity_type not null,
	entity_id game.entity_id not null,
	part_kind text check (part_kind in ('objective', 'level')),
	part_position integer,
	field game.text_field not null,
	locale game.locale not null,
	text game.words not null,
	unique nulls not distinct (release_id, entity_type, entity_id, part_kind, part_position, field, locale),
	foreign key (release_id, entity_type, entity_id) references game.entity,
	check ((part_kind is null) = (part_position is null))
);

-- Not finished texts: numbers and nulls in `segments` are gaps.
create table game.text_template (
	release_id bigint not null,
	entity_type game.entity_type not null,
	entity_id game.entity_id not null,
	part_kind text check (part_kind in ('objective', 'level')),
	part_position integer,
	field game.text_field not null,
	locale game.locale not null,
	segments jsonb not null check (
		jsonb_typeof(segments) = 'array'
		and not jsonb_path_exists(segments, '$[*] ? (@ like_regex "\\{[^{}]*\\}")')
	),
	unique nulls not distinct (release_id, entity_type, entity_id, part_kind, part_position, field, locale),
	foreign key (release_id, entity_type, entity_id) references game.entity,
	check ((part_kind is null) = (part_position is null))
);

-- `label` is a number within the release, not an ID.
create table game.label (
	release_id bigint not null references game.release,
	label integer not null check (label > 0),
	locale game.locale not null,
	text game.words not null,
	primary key (release_id, label, locale)
);

create table game.quest_kind (
	release_id bigint not null references game.release,
	quest_kind text not null check (
		quest_kind in ('campaign', 'friendship_arc', 'side_quest', 'errand', 'errand_teaching', 'errand_bounty')
	),
	locale game.locale not null,
	text game.words not null,
	primary key (release_id, quest_kind, locale)
);

-- One row for each language and each entity with a name that this language can show.
create table game.search_entry (
	release_id bigint not null,
	locale game.locale not null,
	entity_type game.entity_type not null,
	entity_id game.entity_id not null,
	-- As shown. `written_in` is another language if this one has no name of its own.
	name game.words not null,
	written_in game.locale not null,
	-- Only for comparing: see tools/importer/search-key.ts. Never shown.
	search_key text not null check (search_key <> ''),
	primary key (release_id, locale, entity_type, entity_id),
	foreign key (release_id, entity_type, entity_id) references game.entity
);
create index search_entry_key on game.search_entry
	(release_id, locale, entity_type, search_key text_pattern_ops);

-- The one release visitors may read, or null. Withdrawing a release takes effect here at once.
create function game.visible_release() returns bigint
	language sql stable security definer set search_path = ''
	return (
		select r.id
		from ops.active_release a
		join ops.release r on r.id = a.release_id
		where a.channel = 'public' and r.state = 'ready' and r.approved_at is not null
	);
revoke all on function game.is_concealed(jsonb), game.visible_release() from public;
grant execute on function game.visible_release() to anon;

grant usage on schema game to anon, space_importer, space_operator;
do $$
declare
	name text;
begin
	foreach name in array array[
		'release', 'entity', 'shop', 'localized_text', 'text_template', 'label', 'quest_kind', 'search_entry'
	] loop
		execute format('alter table game.%I enable row level security', name);
		execute format('grant select on game.%I to anon, space_importer, space_operator', name);
		-- The inner select is evaluated once per query, not once per row.
		execute format(
			'create policy visitors_read_the_published_release on game.%I for select to anon
				using (release_id = (select game.visible_release()))', name);
		execute format(
			'create policy staff_reads_ready_releases on game.%I for select to space_importer, space_operator
				using (release_id in (select id from ops.release where state = ''ready''))', name);
	end loop;
end
$$;
