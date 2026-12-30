import { readBack } from '../../back.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { View } from '../../contracts/views.ts';
import type { EntityType } from '../../contracts/web.ts';
import { readFilter } from '../../filters.ts';
import { readPlace } from '../../search-address.ts';
import type { PageContent } from './read.ts';
import type { PageSource } from './source.ts';
import { readWithSections, type SectionContent, type SectionLink } from './systems.ts';

type Listed = Extract<PageContent, { kind: 'records' }> | SectionContent;
/** The list that a record of the guide is from, which stays beside it. `query`: of its address. */
export type Around = { query: string; content: Listed; sections: SectionLink[] };

/** The list of each type, for a reader who came from elsewhere. Empty: the one that its page begins with. */
const LIST_OF: Partial<Record<EntityType, string>> = {
	recipe: '',
	tournament: '?list=tournaments',
	shared_goal: '?list=shared_goals',
	bounty: '?list=bounties',
	landmark: '?list=landmarks',
	tutorial: '?list=tutorials',
	announcement: '?list=announcements'
};

/** null: a type that has another screen. */
export async function readAround(source: PageSource, view: View, type: EntityType, params: URLSearchParams, locale: Locale): Promise<Around | null> {
	const own = LIST_OF[type];
	if (own === undefined) return null;
	const read = async (query: string): Promise<Around | null> => {
		const asked = new URLSearchParams(query);
		const place = readPlace(asked);
		if (!place) return null;
		const { content, sections } = await readWithSections(source, view, locale, place.page, asked.get('list'), undefined, readFilter(asked));
		return content?.kind === 'section' || content?.kind === 'records' ? { query, content, sections } : null;
	};
	const from = readBack(params);
	return (from?.path === view.path ? await read(from.query) : null) ?? (await read(own));
}
