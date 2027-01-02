import { error, json } from '@sveltejs/kit';
import { isLocale } from '../../../../lib/contracts/locales.ts';
import { readForPlayer } from '../../../../lib/server/assets/songs.ts';
import { readContent } from '../../../../lib/server/load.ts';
import type { RequestHandler } from './$types';

/** What the player needs to know of a song, when a reader asks to hear it. */
export const GET: RequestHandler = async ({ params: { locale, id }, locals }) => {
	if (!isLocale(locale) || !/^\d{1,18}$/.test(id)) error(404);
	const song = await readContent(locals.data, (source) => readForPlayer(source, locals.assets, id, locale));
	return song ? json(song) : error(404);
};
