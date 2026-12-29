/** The questions and answers: what this site answers itself, and that the part of the players is not open. */
import { describe, expect, it } from 'vitest';
import { problemsOf, QUESTION_TOPICS, type QuestionArticle } from '../../src/lib/contracts/articles.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { sampleArticles } from '../../src/lib/server/editorial/sample.ts';
import { createArticleSource, noArticles } from '../../src/lib/server/editorial/source.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { sampleReader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import type { PageSource } from '../../src/lib/server/read-model/source.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const question = sampleArticles.find((a): a is QuestionArticle => a.view === 'C01')!;
const change = (over: (a: QuestionArticle) => void) => {
	const copy = structuredClone(question);
	over(copy);
	return copy;
};
const open = async (query = '', locale = 'en', articles = createArticleSource([question], true)) => {
	const { body, status } = await openPage(`/${locale}/community/questions${query}`, sampleReader, articles);
	return { status, screen: elements(body, 'div').find((d) => 'data-screen' in d.attributes)! };
};
const pathsIn = (e: Parameters<typeof textOf>[0]) => elements(e, 'a').map((a) => a.attributes.href);

describe.each(['en', 'ja'] as const)('the questions in %s', (locale) => {
	const m = MESSAGES[locale].questions;
	const words = question.words.find((w) => w.locale === locale)!;
	it('are answered by this site with where that comes from, and the players stand apart', async () => {
		const { screen } = await open(`?ask=${question.id}`, locale);
		const text = textOf(screen);
		for (const said of [MESSAGES[locale].talk.own, m.source, words.title, words.texts['sample-question-answer']![0] as string, MESSAGES[locale].articles.sample]) expect(text).toContain(said);
		expect(pathsIn(screen)).toContain(`/${locale}/guide/quests/81`);
		// A source that is not in this release is said to be missing.
		expect(text).toContain(MESSAGES[locale].gap.unresolved);
		const players = textOf((await open('?show=players', locale)).screen);
		const { playersHi } = MESSAGES[locale].talk.questions;
		for (const part of playersHi.split(/(?<=[。.])\s*/u)) if (part) expect(players).toContain(part);
		expect(players).not.toContain(words.title);
		expect(text).not.toContain(playersHi.slice(0, 20));
	});
	it('have nothing to send: the only thing to fill in is the search', async () => {
		for (const query of ['', '?show=topics', '?show=players', `?ask=${question.id}`]) {
			const { screen } = await open(query, locale);
			expect(elements(screen, 'textarea')).toEqual([]);
			for (const form of elements(screen, 'form')) expect([form.attributes.method ?? 'get', form.attributes.role]).toEqual(['get', 'search']);
			for (const input of elements(screen, 'input')) expect(input.attributes.name).toBe('q');
		}
	});
	it('are found by words in them, and what is not found is said', async () => {
		const found = await open(`?q=${encodeURIComponent(words.title.slice(0, 6).toUpperCase())}`, locale);
		expect(pathsIn(found.screen)).toContain(`/${locale}/community/questions?ask=${question.id}`);
		const none = await open('?q=zzzz', locale);
		expect(pathsIn(none.screen)).not.toContain(`/${locale}/community/questions?ask=${question.id}`);
		expect(textOf(none.screen)).toContain(MESSAGES[locale].talk.questions.nothing.split(/[。.]/u)[0]);
	});
	it('say so when there is no answer yet', async () => {
		const { status, screen } = await open('', locale, noArticles);
		expect([status, textOf(screen).includes(m.none), elements(screen, 'form').length]).toEqual([200, true, 0]);
	});
});

describe('the questions about a thing', () => {
	const m = MESSAGES.en.talk.questions;
	const ASK = `/en/community/questions?ask=${question.id}`;
	it('are found by its address, with the way back to it, and stand as answers of this site', async () => {
		const { status, screen } = await open('?about=item:1');
		expect(status).toBe(200);
		expect(pathsIn(screen)).toEqual(expect.arrayContaining([ASK, '/en/items/1']));
		expect(textOf(screen)).toContain(m.aboutFound(1));
		expect(textOf((await open(`?ask=${question.id}`)).screen)).toContain(m.ours);
	});
	it('begin with the hint of the game if it is a quest', async () => {
		const text = textOf((await open('?about=quest:81')).screen);
		expect(text).toContain('Quest Hint');
		expect(text.indexOf('Quest Hint')).toBeLessThan(text.indexOf(m.aboutFound(1)));
		expect(textOf((await open('?about=item:1')).screen)).not.toContain('Quest Hint');
	});
	it('are found by its name in any language', async () => {
		const named = sample.texts.filter((t) => t.ref.type === 'item' && t.ref.id === '1' && t.field === 'name' && t.part === null);
		expect(named.length).toBeGreaterThan(1);
		for (const { text } of named) expect(pathsIn((await open(`?q=${encodeURIComponent(text)}`)).screen), text).toContain(ASK);
		// It is the name that finds it, and not a word of the question.
		const without = createArticleSource([change((a) => (a.about = []))], true);
		const other = named.find((t) => t.locale !== 'en')!.text;
		expect(pathsIn((await open(`?q=${encodeURIComponent(other)}`, 'en', without)).screen)).not.toContain(ASK);
	});
	it.each(['quest:82', 'recipe:7', 'landmark:1', 'item:999999', 'tutorial:4'])('are none for %s, and that is no error', async (about) => {
		const { status, screen } = await open(`?about=${about}`);
		expect(status).toBe(200);
		expect(textOf(screen)).toContain('There is no answer about it yet.');
		expect(pathsIn(screen)).not.toContain(ASK);
	});
	it('tell nothing of a thing that is withdrawn, not even that it is', async () => {
		const articles = createArticleSource([question], true);
		const there = await openPage('/en/community/questions?about=item:999999', sampleReader, articles);
		const without = createMemorySource({ ...sample, entities: sample.entities.filter((e) => e.type !== 'item' || e.id !== '1') });
		const withdrawn: PageSource = { ...without, notShown: async () => true };
		const gone = await openPage('/en/community/questions?about=item:1', { read: (use) => use(withdrawn), close: async () => {} }, articles);
		expect(textOf(gone.body)).toBe(textOf(there.body));
	});
	it('have a way from the quest, with no word that promises an answer of players', async () => {
		const { body } = await openPage('/en/guide/quests/81');
		const [part] = elements(body, 'section').filter((s) => 'data-questions-about' in s.attributes);
		expect(pathsIn(part!)).toEqual(['/en/community/questions?about=quest:81']);
		expect(textOf(part!)).toContain('Quest Hint');
		expect(elements(part!, 'form', 'button', 'textarea')).toEqual([]);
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
	const topics = pathsIn((await open('?show=topics', 'en', createArticleSource(all))).screen).filter((h) => h?.includes('topic='));
	expect(topics).toEqual(QUESTION_TOPICS.map((t) => `/en/community/questions?topic=${t}`));
	for (const t of QUESTION_TOPICS) {
		const asked = pathsIn((await open(`?topic=${t}`, 'en', createArticleSource(all))).screen).filter((h) => h?.includes('ask='));
		expect(asked).toEqual([`/en/community/questions?ask=about-${t}`]);
	}
});
it('a missing translation is said, with the language of the words', async () => {
	const { screen } = await open(`?ask=${question.id}`, 'fr');
	expect(textOf(screen)).toContain('English');
	// The question stands in the list, where it is marked, and not a second time above its answer.
	expect(elements(screen, 'a').find((a) => a.attributes['aria-current'])!.attributes.lang).toBe('en');
});
it.each(['?page=2', '?ask=nothing', '?topic=other', '?show=all', '?ask=', '?topic=moving&show=topics', '?about=', '?about=item', '?about=item:x', '?about=thing:1', '?about=item:1:2', '?about=item:1&q=a'])('there is no page for %s', async (query) => {
	expect((await openPage(`/en/community/questions${query}`)).status).toBe(404);
});
it.each<[string, (a: QuestionArticle) => void]>([
	['no_source', (a) => (a.sources = [])],
	['no_source', (a) => delete (a as Partial<QuestionArticle>).sources],
	['invalid_source', (a) => (a.sources = [{ type: 'quest', id: 'x' }])],
	['invalid_about', (a) => (a.about = [{ type: 'quest', id: 'x' }])],
	['invalid_about', (a) => (a.about = [{ type: 'quest', id: '1' }, { type: 'quest', id: '1' }])],
	['invalid_about', (a) => (a.about = ['1', '2', '3', '4', '5', '6'].map((id) => ({ type: 'quest', id })))],
	['unknown_place', (a) => (a.topic = 'other' as never)]
])('a question with a mistake is not shown (%s)', async (code, over) => {
	const article = change(over);
	expect(problemsOf(article)).toContain(code);
	expect(await createArticleSource([article]).articles('C01')).toEqual([]);
});
