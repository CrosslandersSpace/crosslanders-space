-- Three more ways in which a quest names another one: as a step of its guidance, as where the story goes on, and
-- in a way that the site has no words for. Only the list of the allowed words changes, and every stored row
-- keeps its word. See src/lib/contracts/references.ts.

alter table game.reference drop constraint reference_kind_check;
alter table game.reference add constraint reference_kind_check check (
	kind in (
		'quest', 'completion', 'guide_step', 'narrative_transition', 'unknown_relation', 'recipe', 'offering', 'harvest',
		'tournament', 'collection', 'collection_reward', 'sale'
	)
);
