-- Removing the data of a release that is not needed any more. Nothing is ever removed by itself.
-- The line of the release in ops.release and its log stay, so it can be seen later what there was.

-- The release that visitors would get back to: the last public one before the present one that can still be
-- shown. Without a public release it is the last one that was. Null when there is none.
create function ops.release_to_return_to() returns bigint
	language sql stable set search_path = '' as $$
	select e.release_id
	from ops.import_event e
	join ops.release r on r.id = e.release_id
	where e.event in ('activated', 'rolled_back') and e.detail = 'public'
		-- After it was removed and loaded again it has not been public yet.
		and r.state = 'ready' and r.published_at is not null
		and not exists (select from ops.active_release a where a.channel = 'public' and a.release_id = r.id)
	order by e.id desc
	limit 1
$$;

-- Rows that each release has in the store. Staff cannot count those of a withdrawn or incomplete one.
create function ops.held_rows() returns table (release_id bigint, staged bigint, stored bigint)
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
			+ (select count(*) from ops.text_state t where t.release_id = r.id)
	from ops.release r
$$;

-- A withdrawn release stays withdrawn. Every other one becomes a failed load with the code `removed`: the
-- same package can be loaded again, and then has to be approved again.
-- `p_attempt` is the one that was looked at: a load that has begun again since is left alone.
create function ops.remove_release(p_release bigint, p_attempt integer) returns void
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

revoke all on function ops.release_to_return_to(), ops.held_rows(), ops.remove_release(bigint, integer) from public;
grant execute on function ops.release_to_return_to(), ops.held_rows() to space_importer, space_operator;
grant execute on function ops.remove_release(bigint, integer) to space_operator;
