import type { Locale } from '../../contracts/locales.ts';
import type { Acquisition, Target, WebRecipe } from '../../contracts/web.ts';
import { countSame } from '../../display.ts';
import { RELATIONS_PER_PAGE } from './lists.ts';
import { textsOf, type PageTexts } from './read.ts';
import type { PageSource } from './source.ts';

/** How a player gets a recipe. All empty: the release says nothing of it. */
export type Learn = {
	/** What the recipe itself costs. The thing that it makes can have another price. */
	prices: Acquisition[];
	/** A level that opens it, and whose. `sure`: false if the files only suggest that it is this recipe. */
	levels: { of: Target; level: number; sure: boolean }[];
	quests: Target[];
	texts: PageTexts;
};

export async function readLearn(source: PageSource, { id, output }: Pick<WebRecipe, 'id' | 'output'>, locale: Locale): Promise<Learn> {
	const made = output.state === 'resolved' && output.ref.type === 'item' ? (await source.items([output.ref.id], { list: null, page: 1, size: RELATIONS_PER_PAGE }))[0] : undefined;
	const prices = countSame((made?.acquisition.buy?.rows ?? []).filter((a) => a.gives === 'recipe')).map(({ one }) => one);
	const outline = await source.progressions();
	const levels = (await source.progressionRecords(outline.map((p) => p.id))).flatMap(({ record }) =>
		record.levels.flatMap(({ level, unlocks }) =>
			unlocks.flatMap((u) =>
				(u.feature?.opens ?? []).flatMap(({ recipes }) =>
					recipes?.refs.some((r) => r.state === 'resolved' && r.ref.id === id)
						? [{ of: record.character.state === 'resolved' ? record.character : ({ state: 'resolved', ref: { type: 'progression', id: record.id } } as const), level, sure: recipes.state === 'confirmed_source' }]
						: []
				)
			)
		)
	);
	const quests = (made?.backlinks?.recipe_unlock?.rows ?? []).map(({ ref }): Target => ({ state: 'resolved', ref }));
	return { prices, levels, quests, texts: await textsOf(source, [prices, levels, quests], [], locale) };
}
