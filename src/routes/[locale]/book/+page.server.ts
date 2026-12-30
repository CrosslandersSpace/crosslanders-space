import { error } from '@sveltejs/kit';
import { COLLECTED } from '../../../lib/contracts/book.ts';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { rowsFor, theBook } from '../../../lib/server/book.ts';
import { readRelease } from '../../../lib/server/load.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params: { locale }, locals }) => {
	if (!isLocale(locale)) error(404);
	const book = await theBook(locals);
	return {
		...(await readRelease(locals.data)),
		locale,
		tiles: book.tiles,
		/** What is marked of them: the script counts it. */
		counted: Object.fromEntries(COLLECTED.map((kind) => [kind, rowsFor(book.rows, kind).map(({ id, recipe, emote }) => (kind === 'recipes' ? recipe! : emote ? `${id}e` : id))]))
	};
};
