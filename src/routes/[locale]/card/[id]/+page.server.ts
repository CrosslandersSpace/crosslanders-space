import { error } from '@sveltejs/kit';
import { isLocale } from '../../../../lib/contracts/locales.ts';
import { readContent } from '../../../../lib/server/load.ts';
import { readCard } from '../../../../lib/server/small-card.ts';
import type { PageServerLoad } from './$types';

/** What the small card shows of an item that is mentioned beside another thing: read only when a reader presses it. */
export const load: PageServerLoad = async ({ params: { locale, id }, locals: { data, assets } }) => {
	if (!isLocale(locale) || !/^[1-9]\d{0,17}$/.test(id)) error(404);
	const card = await readContent(data, (source) => readCard(source, assets, id, locale));
	if (!card) error(404);
	return card;
};
