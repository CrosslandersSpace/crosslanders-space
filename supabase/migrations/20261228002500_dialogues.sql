-- The dialogues of quests. They are apart from the records, because they are large and only one page needs them: that of
-- the dialogue of one quest, which reads one row here and those of one or two languages.

create table game.dialogue (
	release_id bigint not null references game.release,
	quest_id game.entity_id not null,
	payload jsonb not null check (game.is_concealed(payload)),
	withdrawn boolean not null default false,
	primary key (release_id, quest_id),
	check (payload ->> 'quest' = quest_id)
);
-- All texts of one dialogue in one language, by their number. A null is a text that this language does not have.
create table game.dialogue_text (
	release_id bigint not null,
	quest_id game.entity_id not null,
	locale game.locale not null,
	-- No named gap, whose name would be internal.
	texts jsonb not null check (
		jsonb_typeof(texts) = 'array' and not jsonb_path_exists(texts, '$.** ? (@ like_regex "\\{[^{}]*\\}")')
	),
	withdrawn boolean not null default false,
	primary key (release_id, quest_id, locale),
	foreign key (release_id, quest_id) references game.dialogue
);
do $$
declare
	name text;
begin
	foreach name in array array['dialogue', 'dialogue_text'] loop
		execute format('alter table game.%I enable row level security', name);
		execute format('grant select on game.%I to anon, space_importer, space_operator', name);
		execute format(
			'create policy visitors_read_the_published_release on game.%I for select to anon
				using (release_id = (select game.visible_release()) and not withdrawn)', name);
		execute format(
			'create policy staff_reads_ready_releases on game.%I for select to space_importer, space_operator
				using (release_id in (select id from ops.release where state = ''ready''))', name);
	end loop;
end
$$;

alter table staging.row drop constraint row_kind_check;
alter table staging.row add constraint row_kind_check check (
	kind in ('entity', 'shop', 'text', 'template', 'label', 'kind', 'text_state', 'search', 'reference', 'dialogue', 'dialogue_text')
);

-- A dialogue is withdrawn like a text of its quest, or together with the quest. No text of a record has this field.
alter domain game.text_field drop constraint text_field_check;
alter domain game.text_field add constraint text_field_check
	check (value in (
		'name', 'description', 'bio', 'gift_hint', 'hint', 'title', 'permissions',
		'button', 'message_default', 'message_gamepad', 'message_keyboard', 'message_touch', 'dialogue'
	));

-- Whether the release has a dialogue of this quest that an operator has withdrawn. Like game.is_not_shown.
create function game.is_dialogue_not_shown(p_quest text) returns boolean
	language sql stable security definer set search_path = ''
	return exists (
		select from game.dialogue d
		where d.release_id = game.visible_release() and d.quest_id = p_quest and d.withdrawn
	);
revoke all on function game.is_dialogue_not_shown(text) from public;
grant execute on function game.is_dialogue_not_shown(text) to anon;

-- The functions below replace those of 20261226001200 and 20261226001900. They differ only in what they do with the two
-- tables. Owners and rights stay as they are.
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

	insert into game.dialogue (release_id, quest_id, payload)
	select p_release, s.payload ->> 'quest', s.payload
	from staging.row s where s.release_id = p_release and s.kind = 'dialogue';

	insert into game.dialogue_text (release_id, quest_id, locale, texts)
	select p_release, s.payload ->> 'quest', s.payload ->> 'locale', s.payload -> 'texts'
	from staging.row s where s.release_id = p_release and s.kind = 'dialogue_text';

	-- A release can be published right away. Without statistics the plan of a search takes minutes.
	-- Only for tables that the owner of this function owns or may maintain: PostgreSQL skips others
	-- with a warning, and the load goes on.
	analyze game.entity, game.shop, game.localized_text, game.text_template, game.label, game.quest_kind,
		game.search_entry, game.reference, game.dialogue, game.dialogue_text;

	-- Every link leads to a record of this release.
	if exists (
		select from (
			select distinct r.ref ->> 'type' as type, r.ref ->> 'id' as id
			from (
				select e.payload from game.entity e where e.release_id = p_release
				union all
				select h.payload from game.shop h where h.release_id = p_release
				union all
				select d.payload from game.dialogue d where d.release_id = p_release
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
			union all
			select d.payload from game.dialogue d where d.release_id = p_release
		) p
		cross join lateral jsonb_path_query(p.payload, '$.**.label ? (@.type() == "number")') n (label)
	) then
		perform ops.refuse('label_without_use');
	end if;

	-- Every dialogue is of a quest, and has a text or a gap in each language for each of its numbers.
	if exists (
		select from game.dialogue d where d.release_id = p_release and not exists (
			select from game.entity e where e.release_id = p_release and e.entity_type = 'quest' and e.entity_id = d.quest_id
		)
	) then
		perform ops.refuse('dialogue_without_quest');
	end if;
	if exists (
		select from game.dialogue_text t join game.dialogue d on d.release_id = t.release_id and d.quest_id = t.quest_id
		where t.release_id = p_release and jsonb_array_length(t.texts) <> (d.payload ->> 'texts')::integer
	) then
		perform ops.refuse('dialogue_texts_do_not_fit');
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

create or replace function ops.mark_withdrawn(p_type text, p_id text, p_release bigint default null) returns void
	language plpgsql set search_path = '' as $$
declare
	-- Asked for by number, because every index begins with it.
	one bigint;
	whole boolean := ops.is_withdrawn(p_type, p_id);
	no_name boolean := ops.is_text_withdrawn(p_type, p_id, 'name', null, null);
	no_dialogue boolean := p_type = 'quest' and ops.is_text_withdrawn(p_type, p_id, 'dialogue', null, null);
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
		if p_type = 'quest' then
			update game.dialogue t set withdrawn = no_dialogue
			where t.release_id = one and t.quest_id = p_id and t.withdrawn <> no_dialogue;
			update game.dialogue_text t set withdrawn = no_dialogue
			where t.release_id = one and t.quest_id = p_id and t.withdrawn <> no_dialogue;
		end if;
	end loop;
end
$$;

create or replace function ops.withdraw_record(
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
			union all
			select 'dialogue', null, null from game.dialogue d
			where p_type = 'quest' and d.release_id = r.release_id and d.quest_id = p_id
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

create or replace function ops.held_rows() returns table (release_id bigint, staged bigint, stored bigint)
	language sql stable security definer set search_path = '' as $$
	select r.id,
		(select count(*) from staging.row s where s.release_id = r.id),
		(select count(*) from game.entity t where t.release_id = r.id)
			+ (select count(*) from game.shop t where t.release_id = r.id)
			+ (select count(*) from game.localized_text t where t.release_id = r.id)
			+ (select count(*) from game.text_template t where t.release_id = r.id)
			+ (select count(*) from game.label t where t.release_id = r.id)
			+ (select count(*) from game.quest_kind t where t.release_id = r.id)
			+ (select count(*) from game.search_entry t where t.release_id = r.id)
			+ (select count(*) from game.reference t where t.release_id = r.id)
			+ (select count(*) from game.dialogue t where t.release_id = r.id)
			+ (select count(*) from game.dialogue_text t where t.release_id = r.id)
			+ (select count(*) from ops.text_state t where t.release_id = r.id)
	from ops.release r
$$;

create or replace function ops.remove_release(p_release bigint, p_attempt integer) returns void
	language plpgsql security definer set search_path = '' as $$
declare
	was ops.release;
begin
	select * into was from ops.release r where r.id = p_release for update;
	if not found then
		perform ops.refuse('unknown_release');
	end if;
	if was.attempt <> p_attempt then
		perform ops.refuse('attempt_is_over');
	end if;
	-- No channel is switched until this is done.
	perform from ops.active_release a order by a.channel for update;
	if exists (select from ops.active_release a where a.release_id = p_release) then
		perform ops.refuse('release_is_active');
	end if;
	if ops.release_to_return_to() = p_release then
		perform ops.refuse('release_is_to_return_to');
	end if;
	if not exists (select from game.release g where g.release_id = p_release)
		and not exists (select from staging.row s where s.release_id = p_release)
		and was.state in ('failed', 'withdrawn') then
		perform ops.refuse('nothing_to_remove');
	end if;

	delete from staging.row t where t.release_id = p_release;
	delete from game.dialogue_text t where t.release_id = p_release;
	delete from game.dialogue t where t.release_id = p_release;
	delete from game.reference t where t.release_id = p_release;
	delete from game.search_entry t where t.release_id = p_release;
	delete from game.localized_text t where t.release_id = p_release;
	delete from game.text_template t where t.release_id = p_release;
	delete from game.label t where t.release_id = p_release;
	delete from game.quest_kind t where t.release_id = p_release;
	delete from game.shop t where t.release_id = p_release;
	delete from game.entity t where t.release_id = p_release;
	delete from game.release t where t.release_id = p_release;
	delete from ops.text_state t where t.release_id = p_release;
	if was.state <> 'withdrawn' then
		update ops.release r
		set state = 'failed', failure = 'removed', approved_at = null, previewed_at = null, published_at = null
		where r.id = p_release;
	end if;
	perform ops.log(p_release, 'removed', was.state);
end
$$;
