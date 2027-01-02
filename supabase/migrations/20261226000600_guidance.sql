-- Landmarks, tournaments, tutorials and announcements. No new table.

alter domain game.entity_type drop constraint entity_type_check;
alter domain game.entity_type add constraint entity_type_check
	check (value in (
		'item', 'character', 'quest', 'recipe', 'progression', 'collection', 'guild_role',
		'landmark', 'tournament', 'tutorial', 'announcement'
	));
alter domain game.text_field drop constraint text_field_check;
alter domain game.text_field add constraint text_field_check
	check (value in (
		'name', 'description', 'bio', 'gift_hint', 'hint', 'title', 'permissions',
		'button', 'message_default', 'message_gamepad', 'message_keyboard', 'message_touch'
	));
alter table game.localized_text
	drop constraint localized_text_part_kind_check,
	add constraint localized_text_part_kind_check check (part_kind in ('objective', 'level', 'message'));
alter table game.text_template
	drop constraint text_template_part_kind_check,
	add constraint text_template_part_kind_check check (part_kind in ('objective', 'level', 'message'));

-- Replaces ops.promote_release(bigint, integer) of 20261226000450. The only difference is that a text can
-- belong to a message of a tutorial. Keep the statement `analyze game...` if the function is replaced again.
-- Owner and rights of the function stay as they are.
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

	-- A release can be published right away. Without statistics the plan of a search takes minutes.
	-- Only for tables that the owner of this function owns or may maintain: PostgreSQL skips others
	-- with a warning, and the load goes on.
	analyze game.entity, game.shop, game.localized_text, game.text_template, game.label, game.quest_kind,
		game.search_entry;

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
			select * from game.localized_text union all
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
