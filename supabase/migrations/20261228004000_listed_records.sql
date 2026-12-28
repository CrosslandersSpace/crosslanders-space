-- Shared goals, bounties, controls, settings, signs and phrases of the chat, and two more ways in which an item is
-- named: as what counts for a shared goal, and as a reward of a goal or a bounty. No new table and no new function:
-- only the lists of the allowed words change, and every stored row keeps its word. See src/lib/contracts/web.ts and
-- src/lib/contracts/references.ts.

alter domain game.entity_type drop constraint entity_type_check;
alter domain game.entity_type add constraint entity_type_check
	check (value in (
		'item', 'character', 'quest', 'recipe', 'progression', 'collection', 'guild_role',
		'landmark', 'tournament', 'tutorial', 'announcement',
		'shared_goal', 'bounty', 'control', 'setting', 'sign', 'chat_expression'
	));

alter table game.reference drop constraint reference_kind_check;
alter table game.reference add constraint reference_kind_check check (
	kind in (
		'quest', 'speaker', 'completion', 'guide_step', 'narrative_transition', 'unknown_relation', 'recipe', 'building', 'default_dye', 'unlock',
		'recipe_unlock', 'offering', 'harvest', 'tournament', 'goal_contribution', 'goal_reward', 'collection', 'collection_reward',
		'guild_role', 'sale', 'festival_quest', 'quest_counterpart', 'quest_handed_out'
	)
);
