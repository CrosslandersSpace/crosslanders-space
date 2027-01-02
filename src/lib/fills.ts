type PageData = Partial<Record<'beside' | 'around' | 'people' | 'view' | 'content' | 'fashion', unknown>>;
const SCREENS = ['search', 'songs', 'world', 'guide', 'questions', 'merchants', 'quests', 'openings', 'section', 'errands', 'records', 'links'];

/** Whether a page is one window: the front page as the place itself, or a screen of the game in it. null: it is a page that one reads down. */
export function fillsWindow(route: string | null, data: PageData): 'island' | 'room' | null {
	if (route === '/[locale]') return 'island';
	const { content, view } = data as { content?: { kind?: string; entity?: { type?: string } } | null; view?: { id: string } };
	const isScreen =
		route === '/[locale]/search' || route === '/[locale]/dialogue/[quest]' || Boolean(data.beside) || Boolean(data.around) || Boolean(data.people) || Boolean(data.fashion) || view?.id === 'I03V' || view?.id === 'A01' || SCREENS.includes(content?.kind ?? '') || content?.entity?.type === 'quest';
	return isScreen ? 'room' : null;
}
