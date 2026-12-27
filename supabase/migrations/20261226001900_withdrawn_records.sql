-- Taking one record, or one text of it, from every reader at once, and giving it back. A release stays as it was
-- loaded: no payload, text or ID is changed, only `withdrawn` beside them. The list in ops.withdrawal holds by type
-- and ID, so it also covers every release that is loaded later, until it is lifted.

create table ops.withdrawal (
	id bigint generated always as identity primary key,
	entity_type game.entity_type not null,
	entity_id game.entity_id not null,
	-- Null: the whole record. Otherwise this text in every language, or a reader would get it in the next one.
	field game.text_field,
	-- Null: the text of every part that has this field.
	part_kind text,
	part_position integer,
	-- Why, for staff only: no private words.
	reason text not null check (reason ~ '^\S.{0,198}\S$'),
	withdrawn_at timestamptz not null default now(),
	withdrawn_by text not null default session_user,
	-- Null: it holds. A line is never deleted.
	lifted_at timestamptz,
	lifted_by text,
	lifted_reason text check (lifted_reason ~ '^\S.{0,198}\S$'),
	check ((part_kind is null) = (part_position is null) and (field is not null or part_kind is null)),
	check (num_nulls(lifted_at, lifted_by, lifted_reason) in (0, 3))
);
create unique index withdrawal_in_force on ops.withdrawal
	(entity_type, entity_id, field, part_kind, part_position) nulls not distinct where lifted_at is null;
alter table ops.withdrawal enable row level security;
grant select on ops.withdrawal to space_operator;
create policy operator_reads on ops.withdrawal for select to space_operator using (true);

-- Beside each row and not looked up for it: a search passes more than a hundred thousand rows, and a function
-- that visitors may ask for the list would tell them the list.
do $$
declare
	name text;
begin
	foreach name in array array['entity', 'localized_text', 'text_template', 'search_entry', 'reference'] loop
		execute format('alter table game.%I add column withdrawn boolean not null default false', name);
		execute format(
			'alter policy visitors_read_the_published_release on game.%I
				using (release_id = (select game.visible_release()) and not withdrawn)', name);
	end loop;
end
$$;
-- With the new condition these two would no longer answer alone.
drop index game.localized_text_name;
create index localized_text_name on game.localized_text (release_id, entity_type, entity_id, locale)
	include (withdrawn) where field = 'name' and part_kind is null;
drop index game.search_entry_by_entity;
create index search_entry_by_entity on game.search_entry (release_id, entity_type, entity_id, locale)
	include (written_in, search_key, withdrawn);

-- Replaces ops.promote_release(bigint, integer) of 20261226000700. The only difference: the check of the parts names
-- its columns, because `select *` has one more now. What is withdrawn is marked by a trigger further down, so that it
-- cannot be forgotten when this function is replaced again. Owner and rights of the function stay as they are.
create or replace function ops.promote_release(p_release bigint, p_attempt integer) returns void
	language plpgsql security definer set search_path = '' as $$
declare
	wanted jsonb;
	staged jsonb;
begin
	perform ops.lock_attempt(p_release, p_attempt);
	analyze staging.row;

	select r.counts into wanted from ops.release r where r.id = p_release;
	select coalesce(jsonb_object_agg(c.kind, c.n), '{}') into staged
	from (select s.kind, count(*) n from staging.row s where s.release_id = p_release group by s.kind) c;
	if exists (
		select from jsonb_each(wanted) w full join jsonb_each(staged) s using (key)
		where coalesce(w.value, '0') <> coalesce(s.value, '0')
	) then
		perform ops.refuse('count_mismatch');
	end if;
	if coalesce((wanted ->> 'entity')::integer, 0) = 0 or coalesce((wanted ->> 'text')::integer, 0) = 0 then
		perform ops.refuse('empty_release');
	end if;

	insert into game.release (release_id, game_version, projection_version)
	select r.id, r.game_version, r.projection_version from ops.release r where r.id = p_release;

	insert into game.entity (release_id, entity_type, entity_id, position, payload)
	select p_release, s.payload ->> 'type', s.payload ->> 'id', s.position, s.payload
	from staging.row s where s.release_id = p_release and s.kind = 'entity';

	insert into game.shop (release_id, position, payload)
	select p_release, s.position, s.payload
	from staging.row s where s.release_id = p_release and s.kind = 'shop';

	insert into game.localized_text
		(release_id, entity_type, entity_id, part_kind, part_position, field, locale, text)
	select p_release, s.payload #>> '{ref,type}', s.payload #>> '{ref,id}',
		s.payload #>> '{part,kind}', (s.payload #>> '{part,position}')::integer,
		s.payload ->> 'field', s.payload ->> 'locale', s.payload ->> 'text'
	from staging.row s where s.release_id = p_release and s.kind = 'text';

	insert into game.text_template
		(release_id, entity_type, entity_id, part_kind, part_position, field, locale, segments)
	select p_release, s.payload #>> '{ref,type}', s.payload #>> '{ref,id}',
		s.payload #>> '{part,kind}', (s.payload #>> '{part,position}')::integer,
		s.payload ->> 'field', s.payload ->> 'locale', s.payload -> 'segments'
	from staging.row s where s.release_id = p_release and s.kind = 'template';

	insert into game.label (release_id, label, locale, text)
	select p_release, (s.payload ->> 'label')::integer, s.payload ->> 'locale', s.payload ->> 'text'
	from staging.row s where s.release_id = p_release and s.kind = 'label';

	insert into game.quest_kind (release_id, quest_kind, locale, text)
	select p_release, s.payload ->> 'questKind', s.payload ->> 'locale', s.payload ->> 'text'
	from staging.row s where s.release_id = p_release and s.kind = 'kind';

	insert into game.search_entry
		(release_id, locale, entity_type, entity_id, name, written_in, search_key)
	select p_release, s.payload ->> 'locale', s.payload #>> '{ref,type}', s.payload #>> '{ref,id}',
		s.payload ->> 'name', s.payload ->> 'writtenIn', s.payload ->> 'key'
	from staging.row s where s.release_id = p_release and s.kind = 'search';

	insert into ops.text_state
		(release_id, entity_type, entity_id, part_kind, part_position, field, locale, text_state, display_state)
	select p_release, s.payload #>> '{ref,type}', s.payload #>> '{ref,id}',
		s.payload #>> '{part,kind}', (s.payload #>> '{part,position}')::integer,
		s.payload ->> 'field', s.payload ->> 'locale', s.payload ->> 'textState', s.payload ->> 'displayState'
	from staging.row s where s.release_id = p_release and s.kind = 'text_state';

	-- From an importer that does not know the table there are none: the pages then have no links back.
	insert into game.reference
		(release_id, kind, from_type, from_id, to_type, to_id, position, state, condition, list_position)
	select p_release, s.payload ->> 'kind', s.payload #>> '{from,type}', s.payload #>> '{from,id}',
		s.payload #>> '{to,type}', s.payload #>> '{to,id}', s.position, s.payload ->> 'state',
		nullif(s.payload -> 'condition', 'null'), (s.payload ->> 'listPosition')::integer
	from staging.row s where s.release_id = p_release and s.kind = 'reference';

	-- A release can be published right away. Without statistics the plan of a search takes minutes.
	-- Only for tables that the owner of this function owns or may maintain: PostgreSQL skips others
	-- with a warning, and the load goes on.
	analyze game.entity, game.shop, game.localized_text, game.text_template, game.label, game.quest_kind,
		game.search_entry, game.reference;

	-- Every link leads to a record of this release.
	if exists (
		select from (
			select distinct r.ref ->> 'type' as type, r.ref ->> 'id' as id
			from (
				select e.payload from game.entity e where e.release_id = p_release
				union all
				select h.payload from game.shop h where h.release_id = p_release
			) p
			cross join lateral jsonb_path_query(p.payload, '$.**.ref') r (ref)
		) f
		where not exists (
			select from game.entity e
			where e.release_id = p_release and e.entity_type = f.type and e.entity_id = f.id
		)
	) then
		perform ops.refuse('reference_without_target');
	end if;

	-- Every reference repeats one that stands in the record it is from.
	if exists (
		select r.from_type, r.from_id, r.to_type, r.to_id from game.reference r where r.release_id = p_release
		except
		select e.entity_type, e.entity_id, n.ref ->> 'type', n.ref ->> 'id'
		from game.entity e cross join lateral jsonb_path_query(e.payload, '$.**.ref') n (ref)
		where e.release_id = p_release and (e.entity_type, e.entity_id) in (
			select r.from_type, r.from_id from game.reference r where r.release_id = p_release
		)
	) then
		perform ops.refuse('reference_not_in_record');
	end if;

	-- Every label text is of a label that a record uses.
	if exists (
		select l.label from game.label l where l.release_id = p_release
		except
		select (n.label #>> '{}')::integer
		from (
			select e.payload from game.entity e where e.release_id = p_release
			union all
			select h.payload from game.shop h where h.release_id = p_release
		) p
		cross join lateral jsonb_path_query(p.payload, '$.**.label ? (@.type() == "number")') n (label)
	) then
		perform ops.refuse('label_without_use');
	end if;

	-- Every text of a part belongs to a goal, a level or a message that the record has.
	if exists (
		select t.entity_type, t.entity_id, t.part_kind, t.part_position from (
			select release_id, entity_type, entity_id, part_kind, part_position, field, locale, text
			from game.localized_text union all
			select release_id, entity_type, entity_id, part_kind, part_position, field, locale, null
			from game.text_template
		) t
		where t.release_id = p_release and t.part_kind is not null
		except
		select e.entity_type, e.entity_id, 'objective', (o.value ->> 'position')::integer
		from game.entity e cross join lateral jsonb_array_elements(e.payload -> 'objectives') o
		where e.release_id = p_release and e.entity_type = 'quest'
		except
		select e.entity_type, e.entity_id, 'level', (l.value ->> 'level')::integer
		from game.entity e cross join lateral jsonb_array_elements(e.payload -> 'levels') l
		where e.release_id = p_release and e.entity_type = 'progression'
		except
		select e.entity_type, e.entity_id, 'message', (g.position #>> '{}')::integer
		from game.entity e cross join lateral jsonb_path_query(e.payload, '$.texts.value[*].messages[*].position') g (position)
		where e.release_id = p_release and e.entity_type = 'tutorial'
	) then
		perform ops.refuse('text_without_part');
	end if;

	-- What is hidden has no text, and no text is there twice.
	if exists (
		select from (
			select release_id, entity_type, entity_id, part_kind, part_position, field, locale from ops.text_state
			union all
			select release_id, entity_type, entity_id, part_kind, part_position, field, locale from game.localized_text
			union all
			select release_id, entity_type, entity_id, part_kind, part_position, field, locale from game.text_template
		) t
		where t.release_id = p_release
		group by t.entity_type, t.entity_id, t.part_kind, t.part_position, t.field, t.locale
		having count(*) > 1
	) then
		perform ops.refuse('text_has_two_states');
	end if;

	-- Search shows the names of the texts and nothing else, and misses none.
	if exists (
		select s.entity_type, s.entity_id, s.written_in, s.name
		from game.search_entry s where s.release_id = p_release
		except
		select t.entity_type, t.entity_id, t.locale, t.text
		from game.localized_text t
		where t.release_id = p_release and t.field = 'name' and t.part_kind is null
	) or exists (
		select t.entity_type, t.entity_id, t.locale
		from game.localized_text t
		where t.release_id = p_release and t.field = 'name' and t.part_kind is null
		except
		select s.entity_type, s.entity_id, s.locale
		from game.search_entry s where s.release_id = p_release and s.written_in = s.locale
	) then
		perform ops.refuse('search_differs_from_texts');
	end if;

	delete from staging.row s where s.release_id = p_release;
	update ops.release r set state = 'ready' where r.id = p_release;
	perform ops.log(p_release, 'ready');
end
$$;

-- Whether the whole record is withdrawn.
create function ops.is_withdrawn(p_type text, p_id text) returns boolean
	language sql stable set search_path = ''
	return exists (
		select from ops.withdrawal w
		where w.entity_type = p_type and w.entity_id = p_id and w.field is null and w.lifted_at is null
	);
create function ops.is_text_withdrawn(p_type text, p_id text, p_field text, p_part_kind text, p_part_position integer)
	returns boolean
	language sql stable set search_path = ''
	return exists (
		select from ops.withdrawal w
		where w.entity_type = p_type and w.entity_id = p_id and w.lifted_at is null
			and (w.field is null or (w.field = p_field
				and (w.part_kind is null or (w.part_kind = p_part_kind and w.part_position = p_part_position))))
	);

-- Brings the rows of one record in line with the list: in one release, or in all that there are.
create function ops.mark_withdrawn(p_type text, p_id text, p_release bigint default null) returns void
	language plpgsql set search_path = '' as $$
declare
	-- Asked for by number, because every index begins with it.
	one bigint;
	whole boolean := ops.is_withdrawn(p_type, p_id);
	no_name boolean := ops.is_text_withdrawn(p_type, p_id, 'name', null, null);
begin
	for one in select r.release_id from game.release r where p_release is null or r.release_id = p_release loop
		update game.entity t set withdrawn = whole
		where t.release_id = one and t.entity_type = p_type and t.entity_id = p_id and t.withdrawn <> whole;
		update game.localized_text t set withdrawn = not t.withdrawn
		where t.release_id = one and t.entity_type = p_type and t.entity_id = p_id
			and t.withdrawn <> ops.is_text_withdrawn(p_type, p_id, t.field, t.part_kind, t.part_position);
		update game.text_template t set withdrawn = not t.withdrawn
		where t.release_id = one and t.entity_type = p_type and t.entity_id = p_id
			and t.withdrawn <> ops.is_text_withdrawn(p_type, p_id, t.field, t.part_kind, t.part_position);
		update game.search_entry t set withdrawn = no_name
		where t.release_id = one and t.entity_type = p_type and t.entity_id = p_id and t.withdrawn <> no_name;
		update game.reference t set withdrawn = not t.withdrawn
		where t.release_id = one and t.from_type = p_type and t.from_id = p_id
			and t.withdrawn <> (whole or ops.is_withdrawn(t.to_type, t.to_id));
		update game.reference t set withdrawn = not t.withdrawn
		where t.release_id = one and t.to_type = p_type and t.to_id = p_id
			and t.withdrawn <> (whole or ops.is_withdrawn(t.from_type, t.from_id));
	end loop;
end
$$;

-- A new release is ready only with everything withdrawn that is in the list. The lock lets a load and a
-- withdrawal at the same moment happen one after the other, so that neither misses the other.
create function ops.mark_ready_release() returns trigger
	language plpgsql set search_path = '' as $$
begin
	lock table ops.withdrawal in share mode;
	perform ops.mark_withdrawn(w.entity_type, w.entity_id, new.id)
	from (select distinct o.entity_type, o.entity_id from ops.withdrawal o where o.lifted_at is null) w;
	return null;
end
$$;
create trigger mark_withdrawn_records after update of state on ops.release
	for each row when (new.state = 'ready' and old.state <> 'ready') execute function ops.mark_ready_release();

-- Returns the number under which it is lifted again.
create function ops.withdraw_record(
	p_type text, p_id text, p_field text, p_part_kind text, p_part_position integer, p_reason text
) returns bigint
	language plpgsql security definer set search_path = '' as $$
declare
	number bigint;
begin
	lock table ops.withdrawal in share row exclusive mode;
	-- In no release that is there: more likely a wrong number than a precaution.
	if not exists (
		select from game.release r
		join game.entity e on e.release_id = r.release_id and e.entity_type = p_type and e.entity_id = p_id
	) then
		perform ops.refuse('unknown_record');
	end if;
	if p_field is not null and not exists (
		select from game.release r
		cross join lateral (
			select t.field, t.part_kind, t.part_position from game.localized_text t
			where t.release_id = r.release_id and t.entity_type = p_type and t.entity_id = p_id
			union all
			select t.field, t.part_kind, t.part_position from game.text_template t
			where t.release_id = r.release_id and t.entity_type = p_type and t.entity_id = p_id
		) t
		where t.field = p_field and (p_part_kind is null or (t.part_kind = p_part_kind and t.part_position = p_part_position))
	) then
		perform ops.refuse('unknown_text');
	end if;
	if p_reason is null or p_reason !~ '^\S.{0,198}\S$' then
		perform ops.refuse('reason_missing');
	end if;
	insert into ops.withdrawal (entity_type, entity_id, field, part_kind, part_position, reason)
	values (p_type, p_id, p_field, p_part_kind, p_part_position, p_reason)
	on conflict do nothing returning id into number;
	if number is null then
		perform ops.refuse('already_withdrawn');
	end if;
	perform ops.mark_withdrawn(p_type, p_id);
	return number;
end
$$;

create function ops.lift_withdrawal(p_withdrawal bigint, p_reason text) returns void
	language plpgsql security definer set search_path = '' as $$
declare
	lifted ops.withdrawal;
begin
	lock table ops.withdrawal in share row exclusive mode;
	if p_reason is null or p_reason !~ '^\S.{0,198}\S$' then
		perform ops.refuse('reason_missing');
	end if;
	update ops.withdrawal w set lifted_at = now(), lifted_by = session_user, lifted_reason = p_reason
	where w.id = p_withdrawal and w.lifted_at is null returning * into lifted;
	if not found then
		perform ops.refuse('not_withdrawn');
	end if;
	perform ops.mark_withdrawn(lifted.entity_type, lifted.entity_id);
end
$$;

-- Goes up with every withdrawal and every lifting. A page asks with each of its statements whether it is still the
-- same, as it does for the release.
create function game.rights_generation() returns bigint
	language sql stable security definer set search_path = ''
	return (select count(*) + count(w.lifted_at) from ops.withdrawal w);
-- Whether anything at all is withdrawn. Only then a page looks for what it may not name.
create function game.has_withdrawals() returns boolean
	language sql stable security definer set search_path = ''
	return exists (select from ops.withdrawal w where w.lifted_at is null);
-- These answer only for records that the caller names, and say what the page of the record says to everybody.
create function game.is_not_shown(p_type text, p_id text) returns boolean
	language sql stable security definer set search_path = ''
	return exists (
		select from game.entity e
		where e.release_id = game.visible_release() and e.entity_type = p_type and e.entity_id = p_id and e.withdrawn
	);
-- Which of the records that an answer names are withdrawn. It looks these up in the list, which is short, and not in the
-- records: there are thousands of names in a long answer.
create function game.not_shown_in(p_answer jsonb) returns jsonb
	language sql stable security definer set search_path = ''
	return (
		with named as materialized (
			select distinct w.entity_type, w.entity_id
			from (
				select jsonb_path_query(p_answer, '$.**.ref') as ref
				union all
				select jsonb_path_query(p_answer, '$.**.output ? (exists (@.id))')
			) r
			join ops.withdrawal w on w.entity_type = r.ref ->> 'type' and w.entity_id = r.ref ->> 'id'
				and w.field is null and w.lifted_at is null
		)
		select coalesce(jsonb_agg(jsonb_build_object('type', n.entity_type, 'id', n.entity_id)), '[]')
		from named n
		where game.is_not_shown(n.entity_type, n.entity_id)
	);
-- Fields with a text that is withdrawn; `part` for one of a part. Empty for a record that is withdrawn itself.
create function game.texts_not_shown(p_type text, p_id text) returns text[]
	language sql stable security definer set search_path = ''
	return (
		select coalesce(array_agg(distinct case when t.part_kind is null then t.field else 'part' end), '{}')
		from game.entity e
		cross join lateral (
			select x.field::text, x.part_kind from game.localized_text x
			where x.release_id = e.release_id and x.entity_type = p_type and x.entity_id = p_id and x.withdrawn
			union all
			select x.field::text, x.part_kind from game.text_template x
			where x.release_id = e.release_id and x.entity_type = p_type and x.entity_id = p_id and x.withdrawn
		) t
		where e.release_id = game.visible_release() and e.entity_type = p_type and e.entity_id = p_id and not e.withdrawn
	);

-- As before, and another one after every withdrawal and lifting: no page that was kept before is asked for again.
create or replace function game.release_mark() returns text
	language sql stable security definer set search_path = ''
	return (
		select encode(sha256(convert_to(
			concat_ws(' ', r.id, r.fingerprint, r.content_digest, nullif(game.rights_generation(), 0)), 'UTF8')), 'hex')
		from ops.release r
		where r.id = game.visible_release()
	);

revoke all on function
	ops.is_withdrawn(text, text), ops.is_text_withdrawn(text, text, text, text, integer),
	ops.mark_withdrawn(text, text, bigint), ops.mark_ready_release(),
	ops.withdraw_record(text, text, text, text, integer, text), ops.lift_withdrawal(bigint, text),
	game.rights_generation(), game.has_withdrawals(), game.is_not_shown(text, text), game.not_shown_in(jsonb),
	game.texts_not_shown(text, text)
	from public;
grant execute on function ops.withdraw_record(text, text, text, text, integer, text), ops.lift_withdrawal(bigint, text)
	to space_operator;
grant execute on function
	game.rights_generation(), game.has_withdrawals(), game.is_not_shown(text, text), game.not_shown_in(jsonb),
	game.texts_not_shown(text, text)
	to anon;

-- Of a store that has releases already nothing is known about the new column yet. The first load makes its own statistics.
do $$
begin
	if exists (select from game.release) then
		analyze game.entity, game.localized_text, game.text_template, game.search_entry, game.reference;
	end if;
end
$$;
