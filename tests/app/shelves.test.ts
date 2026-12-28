/** What the places of the songs and of the questions on the front page show at once. */
import { describe, expect, it } from 'vitest';
import type { Acquisition, Slot, WebItem } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import { noAssets } from '../../src/lib/server/assets/source.ts';
import { sampleArticles } from '../../src/lib/server/editorial/sample.ts';
import { createArticleSource, noArticles } from '../../src/lib/server/editorial/source.ts';
import { sampleReader, type Reader } from '../../src/lib/server/read-model/reader.ts';
import { readQuestionShelf, readSongShelf } from '../../src/lib/server/shelves.ts';
import { GET } from '../../src/routes/[locale]/shelf/[place]/+server.ts';
import { changed } from '../fixtures/pages.ts';
import type { QuestionArticle } from '../../src/lib/contracts/articles.ts';

const text = (words: { text: string }[]) => words.map((w) => w.text).join('');
const songs = (locale: 'en' | 'ja', reader: Reader = sampleReader, assets = sampleAssets) => reader.read((source) => readSongShelf(source, assets, locale));
const ways = (change: (all: Acquisition[]) => Acquisition[]) =>
	changed((copy) => {
		for (const e of copy.entities) if (e.type === 'item' && e.id === '2') (e as WebItem).acquisition = change((e as WebItem).acquisition);
	});

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	it('a song has its name, its page, and in brief what it costs', async () => {
		const [song, ...more] = await songs(locale);
		expect(more).toEqual([]);
		expect(song).toMatchObject({ id: '2', page: `/${locale}/items/2` });
		expect(song!.name.text).not.toBe('');
		expect(song!.keys.length).toBeGreaterThan(1);
		// It costs one of several things, which is too much for a few words.
		expect(text(song!.get)).toBe(m.songs.priceThere);
		const isPlain = (c: Slot) => c.kind === 'target' && !c.conditional && c.target.state === 'resolved';
		const plain = ways((all) => all.map((a) => ({ ...a, costs: [all.flatMap((o) => o.costs ?? []).find(isPlain)!] })));
		expect(text((await songs(locale, plain))[0]!.get)).toMatch(/×\d/);
		const dear = ways((all) => all.map((a) => ({ ...a, costs: [{ ...all.flatMap((o) => o.costs ?? []).find(isPlain)!, quantity: { state: 'given', value: 25000 } }] })));
		expect(text((await songs(locale, dear))[0]!.get)).toMatch(/×25,000$/);
	});
	it('what is not known about the way to a song is said', async () => {
		const get = async (change: Parameters<typeof ways>[0]) => text((await songs(locale, ways(change)))[0]!.get);
		expect(await get(() => [])).toBe(m.songs.wayUnknown);
		expect(await get((all) => all.map((a) => ({ ...a, costs: null })))).toBe(m.songs.priceUnknown);
		const other = await get((all) => all.map((a) => ({ ...a, method: 'quest_reward', costs: null })));
		expect(other).toBe(m.method.quest_reward);
	});
	it('a question has the short answer and leads to the whole one', async () => {
		const [first] = await sampleReader.read((source) => readQuestionShelf(source, createArticleSource(sampleArticles, true), locale));
		const question = sampleArticles.find((a): a is QuestionArticle => a.view === 'C01')!;
		const words = question.words.find((w) => w.locale === locale)!;
		expect(first).toMatchObject({ page: `/${locale}/community/questions#${question.id}`, question: { text: words.title } });
		expect(text(first!.answer)).toContain(words.texts['sample-question-answer']![0]);
	});
});

it('without files or answers a shelf is empty', async () => {
	expect(await songs('ja', sampleReader, noAssets)).toEqual([]);
	expect(await sampleReader.read((source) => readQuestionShelf(source, noArticles, 'ja'))).toEqual([]);
});

it('there are two shelves, in the languages of the site', async () => {
	const ask = async (locale: string, place: string) => {
		try {
			return (await GET({ params: { locale, place }, locals: { data: sampleReader, assets: sampleAssets, articles: createArticleSource(sampleArticles, true) } } as never)).status;
		} catch (problem) {
			return (problem as { status: number }).status;
		}
	};
	expect([await ask('ja', 'songs'), await ask('en', 'questions'), await ask('ja', 'start'), await ask('en', 'world'), await ask('ja', 'photos'), await ask('xx', 'songs')]).toEqual([200, 200, 200, 200, 404, 404]);
});
