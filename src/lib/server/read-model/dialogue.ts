import type { ShownDialogueText, WebDialogue } from '../../contracts/dialogue.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { EntityRef, Objective } from '../../contracts/web.ts';
import { textsOf, type PageContent, type PageTexts } from './read.ts';
import type { PageSource } from './source.ts';

export type DialogueContent = {
	quest: EntityRef;
	/** What the conversations belong to. */
	objectives: Pick<Objective, 'position' | 'stage' | 'kind' | 'hintArgs'>[];
	dialogue: WebDialogue;
	/** By their numbers. */
	said: (ShownDialogueText | null)[];
	texts: PageTexts;
};

/** The dialogue of one quest. `not_shown`: an operator has withdrawn it, or its quest. null: there is none. */
export async function readDialogue(source: PageSource, id: string, locale: Locale): Promise<DialogueContent | 'not_shown' | null> {
	const found = await source.dialogue(id, locale);
	if (!found || found === 'not_shown') return found;
	const quest: EntityRef = { type: 'quest', id };
	const detail = await source.detail(quest, { list: null, page: 1, size: 1 });
	if (detail?.type !== 'quest') return null;
	const objectives = detail.objectives.map(({ goal: { position, stage, kind, hintArgs } }) => ({ position, stage, kind, hintArgs }));
	const texts = await textsOf(source, [objectives, found.dialogue.speakers], [quest], locale);
	// What the dialogue calls somebody would tell the name that is withdrawn.
	const speakers = found.dialogue.speakers.map((s) => ('ref' in s && texts.notShown.names.includes(s.ref.id) ? { ...s, label: null } : s));
	return { quest, objectives, dialogue: { ...found.dialogue, speakers }, said: found.texts, texts };
}

/** Quests that a page names in a place that leads to their dialogue too, as far as they have one. */
export async function dialoguesFor(source: PageSource, content: PageContent | { kind: string } | null): Promise<string[]> {
	if (!content) return [];
	const quests = new Set<string>();
	if (content.kind === 'entity' && 'entity' in content) {
		const { entity } = content;
		if (entity.type === 'quest') quests.add(entity.id);
		if (entity.type === 'character') for (const group of entity.backlinks) if (group.kind === 'speaker') for (const { ref } of group.rows) if (ref.type === 'quest') quests.add(ref.id);
	}
	if (content.kind === 'world' && 'article' in content) {
		const visit = (value: unknown): void => {
			if (typeof value !== 'object' || value === null) return;
			if ('type' in value && 'id' in value && value.type === 'quest') quests.add(String(value.id));
			for (const inner of Object.values(value)) visit(inner);
		};
		visit(content.article);
	}
	return quests.size > 0 ? source.withDialogue([...quests]) : [];
}
