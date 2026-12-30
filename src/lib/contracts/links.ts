import type { Locale } from './locales.ts';
import { viewById, type ViewId } from './views.ts';
import type { Word } from '../hints.ts';
import type { EntityRef, EntityType, LabelGap, Target } from './web.ts';

/** Types with a page of their own. The others are shown inside a related page. Errands: see `errand`. */
const DETAIL_VIEW: Partial<Record<EntityType, ViewId>> = {
	item: 'I02V',
	quest: 'G03',
	character: 'G05',
	recipe: 'G07',
	tournament: 'G10',
	shared_goal: 'G10',
	bounty: 'G10',
	landmark: 'G11',
	tutorial: 'G13',
	announcement: 'G15'
};

/** `errand`: a quest of an errand list. Its one page belongs to the errands, not to the quests. */
export function entityPath(ref: EntityRef, locale: Locale, errand = false): string | null {
	const view = errand ? 'G04' : DETAIL_VIEW[ref.type];
	return view ? `/${locale}/${viewById(view).path}/${ref.id}` : null;
}

/** The dialogue of a quest has an address of its own, whichever page the quest has. */
export const dialoguePath = (quest: string, locale: Locale) => `/${locale}/dialogue/${quest}`;

/** The heading of a progression on the page that shows it. */
export const progressionAnchor = (id: string) => `progression-${id}`;

/** The headings of records that have no page of their own, on the page of their list. */
export const collectionAnchor = (id: string) => `collection-${id}`;
export const shopAnchor = (position: number) => `shop-${position}`;
/** The merchant, open beside the list of all. */
/** `list`: the currency whose merchants stand beside it. */
export const shopPath = (position: number, locale: Locale, list: string | null = null) => `/${locale}/${viewById('G06').path}?shop=${position}${list === null ? '' : `&list=${list}`}`;
/** `page`: of the list of the roles. */
export const roleAnchor = (id: string) => `role-${id}`;
export const rolePath = (page: number, id: string, locale: Locale) =>
	`/${locale}/${viewById('G09').path}?list=roles${page > 1 ? `&page=${page}` : ''}#${roleAnchor(id)}`;
/** `list`: what has to be open on that page. */
export const listedPath = (view: ViewId, page: number, anchor: string, locale: Locale, list: string | null = null) => {
	const query = [...(list ? [`list=${list}`] : []), ...(page > 1 ? [`page=${page}`] : [])].join('&');
	return `/${locale}/${viewById(view).path}${query && `?${query}`}#${anchor}`;
};
export const collectionPath = ({ page, part = null }: { page: number; part?: string | null }, id: string, locale: Locale) =>
	listedPath('I03V', page, collectionAnchor(id), locale, part && collectionAnchor(part));

export function placePath(
	place: { progression: string; view: ViewId; entityId: string | null; page: number },
	locale: Locale
): string {
	const id = place.entityId === null ? '' : `/${place.entityId}`;
	const page = place.page > 1 ? `?page=${place.page}` : '';
	return `/${locale}/${viewById(place.view).path}${id}${page}#${progressionAnchor(place.progression)}`;
}

/** A link exists only for a resolved target, unless its name is not for readers. Otherwise the reason is kept. */
export function targetDisplay(
	target: Target | LabelGap,
	wordOf: (ref: EntityRef) => Word | null,
	pathOf: (ref: EntityRef) => string | null
): { known: true; word: Word; href: string | null } | { known: false; state: LabelGap['state'] } {
	if (target.state !== 'resolved') return { known: false, state: target.state };
	const word = wordOf(target.ref);
	return word ? { known: true, word, href: pathOf(target.ref) } : { known: false, state: 'no_text' };
}
