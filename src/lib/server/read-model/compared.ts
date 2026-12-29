import type { Locale } from '../../contracts/locales.ts';
import { readItemsTogether, type ItemsTogether } from './read.ts';
import type { PageSource } from './source.ts';
import { tilesFrom, type Tile } from './tiles.ts';

/** Things that stand beside each other, each with all that its own page has, and the words for all of them. */
export type Compared = Omit<ItemsTogether, 'entities'> & { things: { entity: ItemsTogether['entities'][number]; tile: Tile | null }[] };

/** Those of them that can be shown, in this order. null: with one alone there is nothing to compare. */
export async function readComparedItems(source: PageSource, ids: string[], locale: Locale): Promise<Compared | null> {
	if (ids.length < 2) return null;
	const { entities, ...all } = await readItemsTogether(source, ids, locale);
	if (entities.length < 2) return null;
	const { of } = tilesFrom(await source.tiles());
	return { ...all, things: entities.map((entity) => ({ entity, tile: of.get(entity.id) ?? null })) };
}
