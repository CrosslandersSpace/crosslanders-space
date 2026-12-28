import type { ArticleOnShelf, StepOnShelf } from '../lib/contracts/path-shelf.ts';
import type { ShelfWord } from '../lib/contracts/shelves.ts';

type Words = (all: ShelfWord[]) => HTMLElement[];
const part = <E extends HTMLElement>(name: string, within: ParentNode) => within.querySelector<E>(`[data-part="${name}"]`)!;
/** Its line is there only if there is something to say. */
const fillLine = (name: string, card: HTMLElement, all: HTMLElement[]) => {
	part(name, card).replaceChildren(...all);
	part(name, card).closest<HTMLElement>('[data-line]')!.hidden = all.length === 0;
};

/** The first quests, one at a time: what comes later is not shown before somebody goes on to it. */
export function stepCard(shelf: HTMLElement, steps: StepOnShelf[], words: Words): { leave?: () => void } {
	const card = part('card', shelf);
	const [before, next] = [part<HTMLButtonElement>('before', shelf), part<HTMLButtonElement>('next', shelf)];
	let now = 0;
	const show = () => {
		const { name, todo, giver, needs, waits, page } = steps[now]!;
		part('at', shelf).textContent = shelf.dataset.at!.replace('{at}', String(now + 1)).replace('{all}', String(steps.length));
		fillLine('name', card, name ? words([name]) : []);
		fillLine('todo', card, todo ? words(todo) : []);
		fillLine('giver', card, giver ? words([giver]) : []);
		fillLine(
			'needs',
			card,
			needs.map((need) => {
				const row = document.createElement('li');
				row.replaceChildren(...words(need));
				return row;
			})
		);
		part('waits', card).hidden = !waits;
		part<HTMLAnchorElement>('page', shelf).href = page;
		// A button that goes away while it has the focus would lose the place of the keyboard.
		before.setAttribute('aria-disabled', String(now === 0));
		next.setAttribute('aria-disabled', String(now === steps.length - 1));
		card.scrollTop = 0;
	};
	for (const [button, by] of [[before, -1], [next, 1]] as const)
		button.addEventListener('click', () => {
			if (!steps[now + by]) return;
			now += by;
			show();
		});
	if (steps.length > 0) show();
	// Who comes back goes on at the same step.
	return {};
}

/** Every article with its first words. Each title is the link to all of it. */
export function articleRows(shelf: HTMLElement, articles: ArticleOnShelf[], words: Words): { leave?: () => void } {
	part('rows', shelf).replaceChildren(
		...articles.map(({ title, text, page }) => {
			const row = part<HTMLTemplateElement>('row', shelf).content.firstElementChild!.cloneNode(true) as HTMLElement;
			part<HTMLAnchorElement>('title', row).href = page;
			part('title', row).replaceChildren(...words([title]));
			part('text', row).replaceChildren(...words(text));
			return row;
		})
	);
	return {};
}
