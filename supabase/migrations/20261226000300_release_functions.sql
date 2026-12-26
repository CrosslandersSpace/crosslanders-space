-- The only ways to change the store. Each call is one transaction: it happens completely or not at all.
-- Refusals have SQLSTATE CS001 and a code as message.
-- Locks are always taken on the release first and on the pointer second.

create function ops.refuse(code text) returns void
	language plpgsql set search_path = '' as $$
begin
	raise exception using errcode = 'CS001', message = code;
end
$$;

create function ops.log(p_release bigint, p_event text, p_detail text default null) returns void
	language sql set search_path = '' as $$
	insert into ops.import_event (release_id, event, detail) values (p_release, p_event, p_detail);
$$;

-- Starts writing a release, or says that it is there already; then nothing is written.
create function ops.begin_release(
	p_fingerprint text,
	p_content_digest text,
	p_release_key text,
	p_manifest_sha256 text,
	p_projection_version integer,
	p_game_version text,
	p_counts jsonb,
	out release_id bigint,
	out attempt integer,
	out state text,
	out previewed boolean
)
	language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
	known ops.release;
begin
	select * into known from ops.release r where r.fingerprint = p_fingerprint;
	if not found then
		insert into ops.release
			(fingerprint, content_digest, release_key, manifest_sha256, projection_version, game_version, counts)
		values
			(p_fingerprint, p_content_digest, p_release_key, p_manifest_sha256, p_projection_version, p_game_version, p_counts)
		on conflict (fingerprint) do nothing
		returning * into known;
		if found then
			perform ops.log(known.id, 'begun');
			release_id := known.id; attempt := known.attempt; state := known.state; previewed := false;
			return;
		end if;
	end if;
	if known.state is null or known.state in ('staging', 'failed') then
		select * into known from ops.release r where r.fingerprint = p_fingerprint for update;
	end if;
	if known.state = 'withdrawn' then
		perform ops.refuse('release_withdrawn');
	end if;
	if known.state = 'ready' then
		if known.content_digest <> p_content_digest then
			perform ops.refuse('fingerprint_has_other_content');
		end if;
	else
		delete from staging.row s where s.release_id = known.id;
		update ops.release r
		set state = 'staging', attempt = r.attempt + 1, failure = null,
			content_digest = p_content_digest, counts = p_counts
		where r.id = known.id
		returning * into known;
		perform ops.log(known.id, 'begun_again');
	end if;
	release_id := known.id; attempt := known.attempt; state := known.state;
	previewed := known.previewed_at is not null;
end
$$;

-- Only the current attempt of a release that is being written may go on.
create function ops.lock_attempt(p_release bigint, p_attempt integer) returns void
	language plpgsql set search_path = '' as $$
begin
	perform from ops.release r
	where r.id = p_release and r.state = 'staging' and r.attempt = p_attempt
	for update;
	if not found then
		perform ops.refuse('attempt_is_over');
	end if;
end
$$;

create function ops.stage_rows(p_release bigint, p_attempt integer, p_kind text, p_first integer, p_rows jsonb)
	returns void
	language plpgsql security definer set search_path = '' as $$
begin
	perform ops.lock_attempt(p_release, p_attempt);
	insert into staging.row (release_id, kind, position, payload)
	select p_release, p_kind, p_first + e.n - 1, e.value
	from jsonb_array_elements(p_rows) with ordinality e (value, n);
end
$$;

create function ops.fail_release(p_release bigint, p_attempt integer, p_code text) returns void
	language plpgsql security definer set search_path = '' as $$
begin
	perform ops.lock_attempt(p_release, p_attempt);
	delete from staging.row s where s.release_id = p_release;
	update ops.release r set state = 'failed', failure = p_code where r.id = p_release;
	perform ops.log(p_release, 'failed', p_code);
end
$$;

-- Moves the staged rows to the read models and checks them there. Any error undoes all of it.
create function ops.promote_release(p_release bigint, p_attempt integer) returns void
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

	-- Every text of a part belongs to a goal or a level that the record has.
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

-- Moves a pointer if it still has the generation the caller saw. Returns the new generation.
create function ops.switch_channel(
	p_channel text, p_release bigint, p_expected bigint, p_rollback boolean
) returns bigint
	language plpgsql set search_path = '' as $$
declare
	target ops.release;
	pointer ops.active_release;
	seen timestamptz;
begin
	select * into target from ops.release r where r.id = p_release for update;
	if not found then
		perform ops.refuse('unknown_release');
	end if;
	if target.state <> 'ready' then
		perform ops.refuse(case target.state when 'withdrawn' then 'release_withdrawn' else 'release_not_ready' end);
	end if;
	if p_channel = 'public' and target.approved_at is null then
		perform ops.refuse('release_not_approved');
	end if;
	select * into pointer from ops.active_release a where a.channel = p_channel for update;
	if not found then
		perform ops.refuse('unknown_channel');
	end if;
	if pointer.generation <> p_expected then
		perform ops.refuse('generation_conflict');
	end if;
	if pointer.release_id = p_release then
		return pointer.generation;
	end if;
	-- Going back is never a side effect of loading or publishing.
	seen := case p_channel when 'public' then target.published_at else target.previewed_at end;
	if p_rollback and seen is null then
		perform ops.refuse('release_was_never_active');
	elsif not p_rollback and seen is not null then
		perform ops.refuse('release_was_replaced');
	end if;

	update ops.active_release a
	set release_id = p_release, generation = a.generation + 1, switched_at = now()
	where a.channel = p_channel;
	if p_channel = 'public' then
		update ops.release r set published_at = coalesce(r.published_at, now()) where r.id = p_release;
	else
		update ops.release r set previewed_at = coalesce(r.previewed_at, now()) where r.id = p_release;
	end if;
	perform ops.log(p_release, case when p_rollback then 'rolled_back' else 'activated' end, p_channel);
	return pointer.generation + 1;
end
$$;

create function ops.activate_preview(p_release bigint, p_expected bigint) returns bigint
	language sql security definer set search_path = '' as $$
	select ops.switch_channel('preview', p_release, p_expected, false);
$$;

create function ops.approve_release(p_release bigint) returns void
	language plpgsql security definer set search_path = '' as $$
begin
	update ops.release r set approved_at = now()
	where r.id = p_release and r.state = 'ready' and r.approved_at is null;
	if found then
		perform ops.log(p_release, 'approved');
	elsif not exists (select from ops.release r where r.id = p_release and r.state = 'ready') then
		perform ops.refuse('release_not_ready');
	end if;
end
$$;

create function ops.publish_release(p_release bigint, p_expected bigint) returns bigint
	language sql security definer set search_path = '' as $$
	select ops.switch_channel('public', p_release, p_expected, false);
$$;

create function ops.rollback_release(p_channel text, p_release bigint, p_expected bigint) returns bigint
	language sql security definer set search_path = '' as $$
	select ops.switch_channel(p_channel, p_release, p_expected, true);
$$;

-- Final. A channel that showed the release shows nothing until somebody chooses another one.
create function ops.withdraw_release(p_release bigint, p_reason text) returns void
	language plpgsql security definer set search_path = '' as $$
declare
	was text;
begin
	select r.state into was from ops.release r where r.id = p_release for update;
	if not found then
		perform ops.refuse('unknown_release');
	end if;
	if was = 'withdrawn' then
		return;
	end if;
	update ops.release r set state = 'withdrawn' where r.id = p_release;
	delete from staging.row s where s.release_id = p_release;
	update ops.active_release a
	set release_id = null, generation = a.generation + 1, switched_at = now()
	where a.release_id = p_release;
	perform ops.log(p_release, 'withdrawn', p_reason);
end
$$;

-- PostgreSQL lets everybody execute a new function unless told otherwise.
revoke all on all functions in schema ops from public;
grant execute on function
	ops.begin_release(text, text, text, text, integer, text, jsonb),
	ops.stage_rows(bigint, integer, text, integer, jsonb),
	ops.fail_release(bigint, integer, text),
	ops.promote_release(bigint, integer),
	ops.activate_preview(bigint, bigint)
	to space_importer;
grant execute on function
	ops.approve_release(bigint),
	ops.publish_release(bigint, bigint),
	ops.rollback_release(text, bigint, bigint),
	ops.withdraw_release(bigint, text)
	to space_operator;
