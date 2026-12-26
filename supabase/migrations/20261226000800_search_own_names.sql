-- A search reads every name in its own language and keeps the best one of each entity. A common letter is in
-- more than half of all names, and putting them in order by entity took most of the time. Here they are in
-- that order already, with all that the search compares.
create index search_entry_own on game.search_entry (release_id, entity_type, entity_id, locale)
	include (written_in, search_key) where locale = written_in;
