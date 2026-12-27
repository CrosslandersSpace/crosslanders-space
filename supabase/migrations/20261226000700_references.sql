-- Which record names which other one, for the page of the named one. Without it a page would have to look
-- through all records. Rows are written only by ops.promote_release and never changed. They repeat a part
-- of the payloads, so they show nothing new. See src/lib/contracts/references.ts.

create table game.reference (
	release_id bigint not null references game.release,
	kind text not null check (
		kind in ('quest', 'completion', 'recipe', 'offering', 'harvest', 'tournament', 'collection', 'collection_reward', 'sale')
	),
	from_type game.entity_type not null,
	from_id game.entity_id not null,
	to_type game.entity_type not null,
	to_id game.entity_id not null,
	-- Order of the export: lists and their pages depend on it.
	position integer not null,
	-- Of the claim that names it. Null: it is no claim.
	state text check (
		state in ('confirmed_source', 'confirmed_observation', 'candidate', 'conflict', 'unknown', 'not_observed', 'not_applicable')
	),
	-- Null: named without a condition.
	condition jsonb check (game.is_concealed(condition)),
	-- Place of the record in the list of its type, for a type without pages of its own.
	list_position integer check (list_position >= 0),
	primary key (release_id, from_type, from_id, kind, to_type, to_id),
	foreign key (release_id, from_type, from_id) references game.entity,
	foreign key (release_id, to_type, to_id) references game.entity
);
create unique index reference_target on game.reference (release_id, to_type, to_id, kind, position);

alter table game.reference enable row level security;
grant select on game.reference to anon, space_importer, space_operator;
create policy visitors_read_the_published_release on game.reference for select to anon
	using (release_id = (select game.visible_release()));
create policy staff_reads_ready_releases on game.reference for select to space_importer, space_operator
	using (release_id in (select id from ops.release where state = 'ready'));

-- So that the shops of a person are found without reading what they all sell.
alter table game.shop
	add column merchant_ref jsonb generated always as (
		case when payload #>> '{merchant,state}' = 'resolved' then payload #> '{merchant,ref}' end
	) stored;

alter table staging.row drop constraint row_kind_check;
alter table staging.row add constraint row_kind_check check (
	kind in ('entity', 'shop', 'text', 'template', 'label', 'kind', 'text_state', 'search', 'reference')
);

-- Replaces ops.promote_release(bigint, integer) of 20261226000600. The only difference are the references:
-- written, analyzed and checked. Keep the statement `analyze game...` if the function is replaced again.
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
