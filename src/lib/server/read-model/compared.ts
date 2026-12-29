import type { Locale } from '../../contracts/locales.ts';
import { viewById } from '../../contracts/views.ts';
import { readPage, type ItemPage, type PageContent } from './read.ts';
import type { PageSource } from './source.ts';
import { tilesFrom, type Tile } from './tiles.ts';

/** One of the things that stand beside each other, with all that its own page has. */
export type Compared = Extract<PageContent, { kind: 'entity' }> & { entity: ItemPage; tile: Tile | null };

/** Those of them that can be shown, in this order. With one alone there is nothing to compare. */
export async function readComparedItems(source: PageSource, ids: string[], locale: Locale): Promise<Compared[]> {
	const things: Compared[] = [];
	if (ids.length < 2) return things;
	const { of } = tilesFrom(await source.tiles());
	for (const id of ids) {
		const content = await readPage(source, viewById('I02V'), id, locale);
		if (content?.kind === 'entity' && content.entity.type === 'item') things.push({ ...content, entity: content.entity as ItemPage, tile: of.get(id) ?? null });
	}
	return things.length > 1 ? things : [];
}
