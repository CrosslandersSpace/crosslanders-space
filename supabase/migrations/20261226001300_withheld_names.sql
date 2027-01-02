-- Whether a name exists that readers do not get, because it is unfinished or internal in every language. The lists
-- of names and the search leave such a thing out, and keep one that has no name at all. Neither the name nor the
-- reason is here: see `nameWithheld` in src/lib/contracts/web.ts.
alter table game.entity
	add column name_withheld boolean generated always as (payload ? 'nameWithheld') stored;

-- Every page asks which of the things it mentions are such. There are only a few in a release, so these are looked
-- up here: without it a page with many names reads the entities of all releases.
create index entity_withheld on game.entity (release_id, entity_type, entity_id) where name_withheld;
