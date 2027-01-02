import { error } from '@sveltejs/kit';
import { isLocale } from '../../../../../lib/contracts/locales.ts';
import { viewById } from '../../../../../lib/contracts/views.ts';
import { readLooks, readModelFacts, readMotionFacts, readPictures } from '../../../../../lib/server/assets/shown.ts';
import { theBook } from '../../../../../lib/server/book.ts';
import { readContent } from '../../../../../lib/server/load.ts';
import { readPage } from '../../../../../lib/server/read-model/read.ts';
import type { PageServerLoad } from './$types';

/** The thing itself, large: what the script lays into the list when a reader opens one. */
export const load: PageServerLoad = async ({ params: { locale, id }, locals }) => {
	if (!isLocale(locale) || !/^[1-9]\d{0,17}$/.test(id)) error(404);
	const book = await theBook(locals);
	const content = await readContent(locals.data, (source) => readPage(source, viewById('I02V'), id, locale));
	if (content?.kind !== 'entity' || content.entity.type !== 'item') error(404);
	/** Only what one places, wears or colours with is worth turning. */
	const kind = book.rows.find((r) => r.id === id)?.kind ?? '';
	const turns = ['decor', 'fashion', 'dyes'].includes(kind);
	return {
		locale,
		item: content.entity,
		texts: content.texts,
		picture: (await readPictures(locals.assets, [id], 1024))[id] ?? null,
		looks: await readLooks(locals.assets, id),
		model: turns ? await readModelFacts(locals.assets, id) : kind === 'emotes' ? await readMotionFacts(locals.assets, id) : null
	};
};
