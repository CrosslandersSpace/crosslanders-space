-- Two more ways in which an item is named: as what an objective is done with, and as what it may hand out. Only the list of the allowed
-- words changes, and every stored row keeps its word. See src/lib/contracts/references.ts.

alter table game.reference drop constraint reference_kind_check;
alter table game.reference add constraint reference_kind_check check (
	kind in (
		'quest', 'speaker', 'completion', 'guide_step', 'narrative_transition', 'unknown_relation', 'recipe', 'building', 'default_dye',
		'recipe_unlock', 'offering', 'harvest', 'tournament', 'collection', 'collection_reward', 'guild_role', 'sale', 'festival_quest',
		'quest_counterpart', 'quest_handed_out'
	)
);
