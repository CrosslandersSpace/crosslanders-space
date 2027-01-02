import { error } from '@sveltejs/kit';
import { slotsOf } from '../../../lib/book/make.ts';
import { COLLECTED } from '../../../lib/contracts/book.ts';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { rowsFor, theBook } from '../../../lib/server/book.ts';
import { readRelease } from '../../../lib/server/load.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params: { locale }, locals }) => {
	if (!isLocale(locale)) error(404);
	const book = await theBook(locals);
	const gifts = new Set(book.rows.flatMap((r) => (r.kind === 'gifts' ? [r.id] : [])));
	/** Of the finds every place in the library counts. */
	const places = slotsOf(book.library).map(([id, grade]) => (grade !== undefined ? `${id}.${grade}` : gifts.has(id) ? `${id}.g` : id));
	return {
		...(await readRelease(locals.data)),
		locale,
		tiles: book.tiles,
		/** What is marked of them: the script counts it. */
		counted: Object.fromEntries(COLLECTED.map((kind) => [kind, kind === 'finds' && places.length > 0 ? places : rowsFor(book.rows, kind).map(({ id, recipe, emote }) => (kind === 'recipes' ? recipe! : emote ? `${id}e` : id))]))
	};
};
