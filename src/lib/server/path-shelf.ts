import type { Locale } from '../contracts/locales.ts';
import type { ArticleOnShelf, StepOnShelf } from '../contracts/path-shelf.ts';
import type { ShelfWord } from '../contracts/shelves.ts';
import type { Target } from '../contracts/web.ts';
import { groupDigits, quantityText } from '../display.ts';
import type { Hint, Word } from '../hints.ts';
import { messagesFor } from '../messages.ts';
import { pageContext, type PageContext } from '../page-context.ts';
import { namedBy, neededFor, peopleOf } from '../path-needs.ts';
import { readFirstSteps, stepsOf, type PathEntry, type PathGoal } from './editorial/first-steps.ts';
import { showArticles } from './editorial/show.ts';
import type { ArticleSource } from './editorial/source.ts';
import { textsOf } from './read-model/read.ts';
import type { PageSource } from './read-model/source.ts';

const said = (word: Word | null, m: PageContext['m']): ShelfWord => (word ? { text: word.text, ...(word.fallback && { lang: word.fallback }) } : { text: m.unknown });
const wordOfTarget = (target: Target, page: PageContext) => said(target.state === 'resolved' ? page.wordOf(target.ref) : null, page.m);

/** A text with a gap that nobody can fill is left to the full page, which says that it is one. */
const whole = (hint: Hint | null): ShelfWord[] | null =>
	hint?.complete ? hint.parts.flatMap((p) => ('text' in p ? [{ text: p.text, ...(p.fallback && { lang: p.fallback }) }] : [])) : null;

/** A thing by its name, or what the game calls the condition that it must meet. null: neither has a name. */
function needOf({ target, targetTags, quantity }: PathGoal, page: PageContext): ShelfWord[] | null {
	const { m } = page;
	const amount = quantity.state === 'given' ? [{ text: ` ${groupDigits(quantityText(quantity, m), page.locale).map((p) => p.grouped ?? p.text).join('')}` }] : [];
	if (target.state === 'resolved') return [wordOfTarget(target, page), ...amount];
	const names = (targetTags ?? []).flatMap((t) => namedBy(page, t) ?? []);
	return names.length > 0 ? [{ text: `${m.condition}: ${names.join(m.search.between)}` }, ...amount] : null;
}

function told({ step, line, together }: PathEntry, page: PageContext) {
	const description = step && page.textOf(step.ref, 'description');
	const people = step ? peopleOf({ giver: step.giver, goals: [] }) : [];
	return {
		name: step && said(page.wordOf(step.ref), page.m),
		todo:
			whole(line && page.hintOf(line.quest, line.goal)) ??
			(description ? [{ text: description.text, ...(description.fallback && { lang: description.fallback }) }] : null),
		giver: people[0] ? wordOfTarget(people[0], page) : null,
		needs: step ? neededFor(step).flatMap((n) => { const need = needOf(n, page); return need ? [need] : []; }) : [],
		together
	};
}

/** The path of the first quests in its order: `readFirstSteps` says where that comes from. None: the release has no guidance. */
export async function readStepShelf(source: PageSource, locale: Locale): Promise<StepOnShelf[]> {
	const path = await readFirstSteps(source, null);
	if (!path) return [];
	const { messages } = messagesFor(locale);
	const page = pageContext(locale, messages, await textsOf(source, path, [path.guide, ...stepsOf(path).map((s) => s.ref)], locale));
	const guide = `/${locale}/guide/start`;
	let after: string | null = null;
	return path.parts.flatMap(({ wait, entries }) =>
		entries.map((entry, i) => {
			const address = after === null ? guide : `${guide}?after=${after}#next`;
			after = entry.step?.ref.id ?? after;
			return { ...told(entry, page), waits: wait !== null && i === 0, page: address };
		})
	);
}

/** Only what is said before a reader chooses to know more of the story. */
export async function readWorldShelf(source: PageSource, articles: ArticleSource, locale: Locale): Promise<ArticleOnShelf[]> {
	const all = await articles.articles('G14');
	const shown = await showArticles(source, all.map((article) => ({ article, sections: null })), locale);
	const page = pageContext(locale, messagesFor(locale).messages, await textsOf(source, shown, [], locale));
	return shown.flatMap(({ id, lang, title, summary }) => {
		// What is in review says nothing here. The page says that it is.
		if (summary.kind !== 'text' || !summary.confirmed) return [];
		const own = lang === locale ? {} : { lang };
		return [{ title: { text: title, ...own }, text: summary.parts.map((p) => (typeof p === 'string' ? { text: p, ...own } : wordOfTarget(p.target, page))), page: `/${locale}/guide/world?article=${id}` }];
	});
}
