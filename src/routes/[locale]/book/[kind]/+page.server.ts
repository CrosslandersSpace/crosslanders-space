import { error } from '@sveltejs/kit';
import { BOOK_KINDS } from '../../../../lib/contracts/book.ts';
import { isLocale } from '../../../../lib/contracts/locales.ts';
import { readBookList, theBook, type BookList } from '../../../../lib/server/book.ts';
import { readRelease } from '../../../../lib/server/load.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params: { locale, kind }, locals }) => {
	if (!isLocale(locale) || !(kind === 'all' || (BOOK_KINDS as readonly string[]).includes(kind))) error(404);
	return { ...(await readRelease(locals.data)), locale, list: await readBookList(await theBook(locals), locals.assets, kind as BookList) };
};
