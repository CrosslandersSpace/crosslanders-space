import { error } from '@sveltejs/kit';
import { isLocale } from '../../../../lib/contracts/locales.ts';
import { readText } from '../../../../lib/search-address.ts';
import { readContent } from '../../../../lib/server/load.ts';
import { readDialogue } from '../../../../lib/server/read-model/dialogue.ts';
import { withFills } from '../../../../lib/server/fills.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url, locals, route, parent }) => {
	const { data } = locals;
	const { locale, quest } = params;
	const open = url.searchParams.get('open');
	if (!isLocale(locale) || !/^[1-9]\d{0,17}$/.test(quest) || (open !== null && open !== 'all')) error(404);
	const { release, content } = await readContent(data, async (source) => ({
		release: source.release,
		content: await readDialogue(source, quest, locale)
	}));
	if (content === 'not_shown') error(404, { message: 'not shown', notShown: true });
	if (!content) error(404);
	return withFills({ locals, route, parent }, { content, sought: readText(url.searchParams), all: open === 'all', release, outage: null });
};
