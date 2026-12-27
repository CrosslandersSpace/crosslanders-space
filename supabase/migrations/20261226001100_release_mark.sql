-- What a kept page is filed under, besides its address. The number of a release is only good within one
-- store, and a new store begins at 1 again; the mark also covers what was loaded. It says nothing about
-- the package: it is a digest of digests. Null when nothing is published.
create function game.release_mark() returns text
	language sql stable security definer set search_path = ''
	return (
		select encode(sha256(convert_to(concat_ws(' ', r.id, r.fingerprint, r.content_digest), 'UTF8')), 'hex')
		from ops.release r
		where r.id = game.visible_release()
	);
revoke all on function game.release_mark() from public;
grant execute on function game.release_mark() to anon;
