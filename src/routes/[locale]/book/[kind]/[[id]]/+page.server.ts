import { error, redirect } from '@sveltejs/kit';
import { BOOK_KINDS } from '../../../../../lib/contracts/book.ts';
import { isLocale } from '../../../../../lib/contracts/locales.ts';
import { readPictures } from '../../../../../lib/server/assets/shown.ts';
import { readBookList, theBook, type BookList } from '../../../../../lib/server/book.ts';
import { NUMBER, readWholeThing, thingPath } from '../../../../../lib/server/book-whole.ts';
import { readRelease } from '../../../../../lib/server/load.ts';
import type { PageServerLoad } from './$types';

/** With a number the list has this one thing open, with all there is about it: it is the page of the thing. */
export const load: PageServerLoad = async ({ params: { locale, kind, id }, locals }) => {
	if (!isLocale(locale) || !(kind === 'all' || (BOOK_KINDS as readonly string[]).includes(kind))) error(404);
	const book = await theBook(locals);
	const own = id !== undefined && NUMBER.test(id) ? book.rows.find((r) => r.id === id) : undefined;
	if (id !== undefined && !own) error(404);
	const list = await readBookList(book, locals.assets, kind as BookList);
	if (own && !list.rows.some((r) => r.id === own.id)) redirect(308, thingPath(locale, own));
	const whole = own ? await readWholeThing(locals, own.id, locale) : null;
	if (own && !whole) error(404);
	return {
		...(await readRelease(locals.data)),
		locale,
		list,
		opened: own && whole ? { ...whole, address: thingPath(locale, own), where: own.where ?? [], stars: own.stars ?? 0, isGesture: own.kind === 'emotes', picture: (await readPictures(locals.assets, [own.id], 1024))[own.id] ?? null } : null
	};
};
