-- Game systems: the guild roles with their permissions, and what an item is in systems of the game.

alter domain game.entity_type drop constraint entity_type_check;
alter domain game.entity_type add constraint entity_type_check
	check (value in ('item', 'character', 'quest', 'recipe', 'progression', 'collection', 'guild_role'));
alter domain game.text_field drop constraint text_field_check;
alter domain game.text_field add constraint text_field_check
	check (value in ('name', 'description', 'bio', 'gift_hint', 'hint', 'title', 'permissions'));

-- The names of the systems, so that counting a list does not read every record.
alter table game.entity
	add column systems jsonb generated always as (
		nullif(jsonb_path_query_array(payload, 'strict $.systems.keyvalue().key', '{}', true), '[]')
	) stored;
create index entity_systems on game.entity (release_id, position) where systems is not null;
