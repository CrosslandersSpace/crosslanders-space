type PageData = Partial<Record<'beside' | 'people' | 'view' | 'content', unknown>>;
const SCREENS = ['search', 'songs', 'world', 'guide', 'questions'];

/** Whether a page is one window: the front page as the place itself, or a screen of the game in it. null: it is a page that one reads down. */
export function fillsWindow(route: string | null, data: PageData): 'island' | 'room' | null {
	if (route === '/[locale]') return 'island';
	const { content, view } = data as { content?: { kind?: string; entity?: { type?: string } } | null; view?: { id: string } };
	const isScreen =
		route === '/[locale]/search' || route === '/[locale]/dialogue/[quest]' || Boolean(data.beside) || Boolean(data.people) || view?.id === 'I03V' || SCREENS.includes(content?.kind ?? '') || content?.entity?.type === 'quest';
	return isScreen ? 'room' : null;
}
