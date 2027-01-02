-- Private side of the store: roles, releases, the active-release pointers, the log and staging.
-- Nothing here is readable for visitors of the website.

do $$
begin
	-- Supabase already has this role; a plain PostgreSQL does not.
	if not exists (select from pg_catalog.pg_roles where rolname = 'anon') then
		create role anon nologin noinherit;
	end if;
	-- Loads releases and switches the preview. Cannot publish.
	if not exists (select from pg_catalog.pg_roles where rolname = 'space_importer') then
		create role space_importer nologin noinherit;
	end if;
	-- Acts for the owner: approves, publishes, goes back to a kept release, withdraws.
	if not exists (select from pg_catalog.pg_roles where rolname = 'space_operator') then
		create role space_operator nologin noinherit;
	end if;
end
$$;

create schema ops;
create schema staging;
create schema game;
revoke all on schema ops, staging, game from public;

create table ops.release (
	id bigint generated always as identity primary key,
	-- Same package and same projection rules: same fingerprint.
	fingerprint text not null unique check (fingerprint ~ '^[0-9a-f]{64}$'),
	-- Of the projected rows. One fingerprint with two contents is an error of the importer.
	content_digest text not null check (content_digest ~ '^[0-9a-f]{64}$'),
	release_key text,
	manifest_sha256 text not null,
	projection_version integer not null,
	game_version text,
	-- staging: being written. ready: checked, never changed again. withdrawn: final.
	state text not null default 'staging' check (state in ('staging', 'failed', 'ready', 'withdrawn')),
	-- A newer attempt shuts out an older one that is still writing.
	attempt integer not null default 1,
	-- Rows per kind that the importer means to write.
	counts jsonb not null,
	failure text,
	approved_at timestamptz,
	-- First time in each channel. Later returns are rollbacks.
	previewed_at timestamptz,
	published_at timestamptz,
	created_at timestamptz not null default now(),
	check (approved_at is null or state in ('ready', 'withdrawn')),
	check (published_at is null or approved_at is not null)
);

-- One pointer per channel. Visitors only ever get the public one.
create table ops.active_release (
	channel text primary key check (channel in ('preview', 'public')),
	release_id bigint references ops.release,
	-- Goes up with every switch. A switch must name the generation it replaces.
	generation bigint not null default 0,
	switched_at timestamptz not null default now()
);
insert into ops.active_release (channel) values ('preview'), ('public');

create table ops.import_event (
	id bigint generated always as identity primary key,
	at timestamptz not null default now(),
	actor text not null default session_user,
	release_id bigint not null references ops.release,
	event text not null,
	-- A code or a stated reason, never a value from the package.
	detail text
);

-- Texts that exist and are not shown, without the text. For checks by staff.
create table ops.text_state (
	release_id bigint not null references ops.release,
	entity_type text not null,
	entity_id text not null,
	part_kind text,
	part_position integer,
	field text not null,
	locale text not null,
	text_state text check (text_state in ('unfinished', 'internal_text', 'internal_name')),
	display_state text check (display_state in ('unfinished', 'internal_text')),
	unique nulls not distinct (release_id, entity_type, entity_id, part_kind, part_position, field, locale),
	check (text_state is not null or display_state is not null)
);

create table staging.row (
	release_id bigint not null references ops.release,
	kind text not null check (
		kind in ('entity', 'shop', 'text', 'template', 'label', 'kind', 'text_state', 'search')
	),
	position integer not null,
	payload jsonb not null,
	primary key (release_id, kind, position)
);

alter table ops.release enable row level security;
alter table ops.active_release enable row level security;
alter table ops.import_event enable row level security;
alter table ops.text_state enable row level security;
alter table staging.row enable row level security;

grant usage on schema ops to space_importer, space_operator;
grant select on ops.release, ops.active_release, ops.import_event, ops.text_state
	to space_importer, space_operator;
create policy staff_reads on ops.release for select to space_importer, space_operator using (true);
create policy staff_reads on ops.active_release for select to space_importer, space_operator using (true);
create policy staff_reads on ops.import_event for select to space_importer, space_operator using (true);
create policy staff_reads on ops.text_state for select to space_importer, space_operator
	using (release_id in (select id from ops.release where state = 'ready'));
