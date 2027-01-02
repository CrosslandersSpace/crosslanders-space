import { error } from '@sveltejs/kit';
import { isLocale } from '../../../../../lib/contracts/locales.ts';
import { readPlace } from '../../../../../lib/search-address.ts';
import { theBook } from '../../../../../lib/server/book.ts';
import { NUMBER, readWholeThing, thingPath } from '../../../../../lib/server/book-whole.ts';
import type { PageServerLoad } from './$types';

/** What the script lays beside a thing when a reader widens it. `address`: of the page that the thing has in the book. */
export const load: PageServerLoad = async ({ params: { locale, id }, url, locals }) => {
	const place = readPlace(url.searchParams);
	if (!isLocale(locale) || !NUMBER.test(id) || !place) error(404);
	const whole = await readWholeThing(locals, id, locale, place.page, url.searchParams.get('list'));
	if (!whole) error(404);
	const row = (await theBook(locals)).rows.find((r) => r.id === id);
	return { locale, whole, address: row ? thingPath(locale, row) : null, where: row?.where ?? [], stars: row?.stars ?? 0, isGesture: row?.kind === 'emotes' };
};
