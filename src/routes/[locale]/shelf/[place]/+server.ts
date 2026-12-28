import { error, json } from '@sveltejs/kit';
import { isLocale } from '../../../../lib/contracts/locales.ts';
import type { ItemCard, ItemLeaf } from '../../../../lib/contracts/shelves.ts';
import { readConditions, readPlace } from '../../../../lib/search-address.ts';
import { readItemCard, readItemLeaf } from '../../../../lib/server/item-shelf.ts';
import { readContent } from '../../../../lib/server/load.ts';
import { readStepShelf, readWorldShelf } from '../../../../lib/server/path-shelf.ts';
import { readQuestionShelf, readSongShelf } from '../../../../lib/server/shelves.ts';
import type { RequestHandler } from './$types';

/** For the script of the front page, when a reader opens a place that has something to show at once. `item`: only the card of this one. */
export const GET: RequestHandler = async ({ params: { locale, place }, url, locals }) => {
	if (!isLocale(locale)) error(404);
	if (place === 'songs') return json(await readContent(locals.data, (source) => readSongShelf(source, locals.assets, locale)));
	if (place === 'questions') return json(await readContent(locals.data, (source) => readQuestionShelf(source, locals.articles, locale)));
	if (place === 'start') return json(await readContent(locals.data, (source) => readStepShelf(source, locale)));
	if (place === 'world') return json(await readContent(locals.data, (source) => readWorldShelf(source, locals.articles, locale)));
	if (place === 'items') {
		const asked = url.searchParams;
		const id = asked.get('item');
		const leaf = readPlace(asked);
		if (!leaf || (id !== null && !/^\d{1,18}$/.test(id))) error(404);
		const found = await readContent<ItemLeaf | ItemCard | null>(locals.data, (source) => (id === null ? readItemLeaf(source, locals.assets, readConditions(asked), leaf, locale) : readItemCard(source, locals.assets, id, locale)));
		return found ? json(found) : error(404);
	}
	error(404);
};
