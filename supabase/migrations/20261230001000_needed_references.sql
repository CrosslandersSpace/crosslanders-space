-- Two more ways in which an item is named: as a material for repairing a thing after a storm, and for what else keeps
-- a thing up, such as the medicine of a tree. Only the list of the allowed words changes, and every stored row keeps
-- its word. See src/lib/contracts/references.ts.

alter table game.reference drop constraint reference_kind_check;
alter table game.reference add constraint reference_kind_check check (
	kind in (
		'quest', 'speaker', 'completion', 'guide_step', 'narrative_transition', 'unknown_relation', 'recipe', 'building', 'repair', 'care',
		'default_dye', 'unlock', 'recipe_unlock', 'offering', 'harvest', 'tournament', 'goal_contribution', 'goal_reward', 'collection',
		'collection_reward', 'guild_role', 'sale', 'festival_quest', 'quest_counterpart', 'quest_handed_out'
	)
);
