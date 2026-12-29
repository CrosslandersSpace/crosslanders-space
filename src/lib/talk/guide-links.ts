import { viewById, type ViewId } from '../contracts/views.ts';
import type { Messages } from '../messages.ts';
import { ALL_QUESTS, OPENINGS, questQuery } from '../quest-address.ts';
import type { Section } from '../server/read-model/systems.ts';
import type { Choice } from './choices.ts';

type Page = { view: ViewId; section?: Section; query?: string; words?: (m: Messages) => string };
/** Behind an answer of the guide: only lists and pages that are about exactly this. */
const PAGES: Record<string, Page[]> = {
	gathering: [{ view: 'G07', section: 'resources' }, { view: 'G07', section: 'harvest' }, { view: 'G13', section: 'controls' }],
	friendship: [{ view: 'G05' }],
	crafting: [{ view: 'G07' }, { view: 'G02', query: questQuery({ ...ALL_QUESTS, unlock: 'recipe' }), words: (m) => m.articles.ways.recipe }],
	home: [{ view: 'I01V', query: '?type=furniture', words: (m) => m.item.kinds.furniture }, { view: 'G08', section: 'houses' }],
	fashion: [{ view: 'I04V', query: '?for=outfit', words: (m) => m.fashion.enter }, { view: 'I01V', query: '?type=clothes', words: (m) => m.item.kinds.clothes }, { view: 'I01V', query: '?type=dye', words: (m) => m.item.kinds.dye }],
	money: [{ view: 'G06', section: 'currencies' }, { view: 'G06', section: 'sales' }, { view: 'G06' }],
	wilds: [{ view: 'G11', section: 'landmarks' }, { view: 'G10', section: 'tournaments' }, { view: 'G13', section: 'controls' }],
	together: [{ view: 'G12', section: 'chat_expressions' }, { view: 'G12', section: 'emotes' }, { view: 'G10', section: 'bounties' }],
	renewal: [{ view: 'G04' }],
	stuck: [{ view: 'C01' }, { view: 'G02' }, { view: 'G02', query: OPENINGS, words: (m) => m.openings.find }]
};
export const linksOf = (ask: string, locale: string, language: 'ja' | 'en', m: Messages): Choice[] =>
	(PAGES[ask] ?? []).map(({ view, section, query, words }) => ({
		href: `/${locale}/${viewById(view).path}${query ?? (section ? `?list=${section}` : '')}`,
		words: words?.(m) ?? (section ? m.systems.sections[section] : viewById(view).title[language])
	}));
