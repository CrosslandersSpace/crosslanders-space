import { error } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { readPlace, readSiteConditions } from '../../../lib/search-address.ts';
import type { EntityType } from '../../../lib/contracts/web.ts';
import { readSmallPictures } from '../../../lib/server/assets/shown.ts';
import { readContent } from '../../../lib/server/load.ts';
import { readSiteSearch } from '../../../lib/server/read-model/site-search.ts';
import { readAnswer } from '../../../lib/server/search-answer.ts';
import { facesOf } from '../../../lib/server/small-card.ts';
import { readSiteAnswers } from '../../../lib/server/site-answers.ts';
import { messagesFor } from '../../../lib/messages.ts';
import { withFills } from '../../../lib/server/fills.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url, locals, route, parent }) => {
	const { data, assets, articles } = locals;
	const place = readPlace(url.searchParams);
	const { locale } = params;
	if (!isLocale(locale) || !place) error(404);
	const conditions = readSiteConditions(url.searchParams);
	const { release, content, answer, site } = await readContent(data, async (source) => {
		// This site's own answers are searched too: asked for beside the names, not after them. Who needs them asks again.
		if (conditions.text !== '' && conditions.type === null) articles.articles('C01').catch(() => {});
		const content = await readSiteSearch(source, conditions, locale, place);
		const [answer, site] = content ? await Promise.all([readAnswer(source, assets, content, locale), readSiteAnswers(source, articles, content, locale, messagesFor(locale).messages)]) : [null, null];
		return { release: source.release, content, answer, site };
	});
	if (!content) error(404);
	const idsOf = (type: EntityType) => content.results.flatMap(({ ref }) => (ref.type === type ? [ref.id] : []));
	return withFills({ locals, route, parent }, { content, answer, site, pictures: await readSmallPictures(assets, idsOf('item')), faces: await facesOf(assets, idsOf('character')), release, outage: null });
};
