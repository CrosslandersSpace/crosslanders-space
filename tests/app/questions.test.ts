/** The questions and answers: what this site answers itself, and that the part of the players is not open. */
import { describe, expect, it } from 'vitest';
import { problemsOf, QUESTION_TOPICS, type QuestionArticle } from '../../src/lib/contracts/articles.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { sampleArticles } from '../../src/lib/server/editorial/sample.ts';
import { createArticleSource, noArticles } from '../../src/lib/server/editorial/source.ts';
import { sampleReader } from '../../src/lib/server/read-model/reader.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const question = sampleArticles.find((a): a is QuestionArticle => a.view === 'C01')!;
const change = (over: (a: QuestionArticle) => void) => {
	const copy = structuredClone(question);
	over(copy);
	return copy;
};
const open = async (locale = 'en', articles = createArticleSource([question], true)) => {
	const { body, status } = await openPage(`/${locale}/community/questions`, sampleReader, articles);
	const part = (id: string) => elements(body, 'section').find((s) => s.attributes['aria-labelledby'] === id)!;
	return { body, status, ours: part('ours'), players: part('players') };
};

describe.each(['en', 'ja'] as const)('the questions in %s', (locale) => {
	const m = MESSAGES[locale].questions;
	const words = question.words.find((w) => w.locale === locale)!;
	it('are answered by this site with where that comes from, and the players stand apart', async () => {
		const { ours, players } = await open(locale);
		const text = textOf(ours);
		for (const said of [m.ours, m.oursNote, m.source, m.topic.people, words.title, words.texts['sample-question-answer']![0] as string, MESSAGES[locale].articles.sample]) expect(text).toContain(said);
		expect(elements(ours, 'a').map((a) => a.attributes.href)).toContain(`/${locale}/guide/quests/81`);
		// A source that is not in this release is said to be missing.
		expect(text).toContain(MESSAGES[locale].gap.unresolved);
		expect(textOf(players)).not.toContain(words.title);
		for (const said of [m.players, m.playersClosed, m.playersWhy]) expect([textOf(players).includes(said), text.includes(said)]).toEqual([true, false]);
	});
	it('have nothing to press or to fill in where nothing can be sent', async () => {
		const { ours, players } = await open(locale);
		for (const part of [ours, players]) for (const tag of ['button', 'form', 'input', 'textarea']) expect(elements(part, tag)).toEqual([]);
	});
	it('say so when there is no answer yet', async () => {
		const { status, ours, players } = await open(locale, noArticles);
		expect([status, textOf(ours).includes(m.none), textOf(players).includes(m.playersClosed)]).toEqual([200, true, true]);
	});
});

it('questions stand below their topic, in the decided order, each with an address', async () => {
	const all = [...QUESTION_TOPICS].reverse().map((topic) =>
		change((a) => {
			a.topic = topic;
			a.id = `about-${topic}`;
			a.summary.id = `answer-${topic}`;
			for (const w of a.words) w.texts = { [a.summary.id]: ['An answer.'] };
		})
	);
	const { body, ours } = await open('en', createArticleSource(all));
	const ids = elements(ours, 'div').flatMap((d) => d.attributes.id ?? []);
	expect(ids).toEqual(QUESTION_TOPICS.map((t) => `about-${t}`));
	const inside = elements(body, 'a').flatMap((a) => (a.attributes.href?.startsWith('#') ? [a.attributes.href.slice(1)] : []));
	for (const t of QUESTION_TOPICS) expect(inside).toContain(`topic-${t}`);
});
it('a missing translation is said, with the language of the words', async () => {
	const { ours } = await open('fr');
	expect(textOf(ours)).toContain('English');
	expect(elements(ours, 'h4')[0]!.attributes.lang).toBe('en');
});
it('there is one page of them', async () => {
	expect((await openPage('/en/community/questions?page=2')).status).toBe(404);
});
it.each<[string, (a: QuestionArticle) => void]>([
	['no_source', (a) => (a.sources = [])],
	['no_source', (a) => delete (a as Partial<QuestionArticle>).sources],
	['invalid_source', (a) => (a.sources = [{ type: 'quest', id: 'x' }])],
	['unknown_place', (a) => (a.topic = 'other' as never)]
])('a question with a mistake is not shown (%s)', async (code, over) => {
	const article = change(over);
	expect(problemsOf(article)).toContain(code);
	expect(await createArticleSource([article]).articles('C01')).toEqual([]);
});
