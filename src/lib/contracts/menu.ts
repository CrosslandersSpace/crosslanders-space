import type { Section } from '../server/read-model/systems.ts';
import type { View, ViewId } from './views.ts';

type Off = { view: ViewId; /** A list of the view, whose other lists stay in the menu. */ list?: Section; why: string };

/**
 * What the menu does not offer, and why. Nothing here is gone: every address and all data stay, the pages that use the data lead there,
 * and the menu has them at its end under a heading of their own.
 */
export const OFF_MENU: readonly Off[] = [
	{ view: 'G13', list: 'tutorials', why: 'Short texts without a title that the game shows by itself at the right moment.' },
	{ view: 'G13', list: 'settings', why: 'The game shows its settings itself, and nothing can be set here.' },
	{ view: 'G11', list: 'signs', why: 'Texts of signs, without a place where they stand.' },
	{ view: 'G12', list: 'chat_expressions', why: 'Quick phrases of the chat, which have no names and which the game lists itself.' },
	{ view: 'G15', why: 'Texts stored in the game without a date. In a menu they would pass for news. The festivals use them.' },
	{ view: 'C02', why: 'No content yet.' },
	{ view: 'C03', why: 'No content yet.' }
];
export const isInMenu = (view: View): boolean => !OFF_MENU.some((o) => o.view === view.id && o.list === undefined);
export const isListInMenu = (view: ViewId, list: Section | null): boolean => !OFF_MENU.some((o) => o.view === view && o.list !== undefined && o.list === list);
