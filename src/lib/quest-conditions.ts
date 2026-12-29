import type { Connection } from './contracts/quest-relations.ts';
import type { QuestPage } from './server/read-model/read.ts';

/** What the page of a quest says about coming to it. All else that connects quests explains no reward and nothing that opens. */
const KINDS = ['listed_at_level', 'completion_requires'] as const;
export const givesSomething = ({ rewards, opens, recipeUnlocks }: Pick<QuestPage, 'rewards' | 'opens' | 'recipeUnlocks'>) => rewards.length > 0 || !!opens?.value || !!recipeUnlocks;
export const conditionsOf = (quest: Pick<QuestPage, 'connections' | 'rewards' | 'opens' | 'recipeUnlocks'>): { kind: (typeof KINDS)[number]; rows: Connection[] }[] =>
	KINDS.flatMap((kind) => {
		const rows = quest.connections.filter((c) => c.kind === kind && c.direction === 'to').flatMap((c) => c.rows);
		return rows.length > 0 && (kind === 'listed_at_level' || givesSomething(quest)) ? [{ kind, rows }] : [];
	});
