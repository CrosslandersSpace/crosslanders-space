-- Whether a name exists that readers do not get, because it is unfinished or internal in every language. The lists
-- of names and the search leave such a thing out, and keep one that has no name at all. Neither the name nor the
-- reason is here: see `nameWithheld` in src/lib/contracts/web.ts.
alter table game.entity
	add column name_withheld boolean generated always as (payload ? 'nameWithheld') stored;
