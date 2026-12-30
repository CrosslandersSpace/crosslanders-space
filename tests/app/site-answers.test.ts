import { describe, expect, it } from 'vitest';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { MESSAGES, messagesFor } from '../../src/lib/messages.ts';
import { PLAYER_WORDS } from '../../src/lib/player-words.ts';
import { readConditions } from '../../src/lib/search-address.ts';
import { ArticlesUnavailable, noArticles, type ArticleSource } from '../../src/lib/server/editorial/source.ts';
import { LISTS, MOST_ANSWERS } from '../../src/lib/server/site-answers.ts';
import { linksOf } from '../../src/lib/talk/guide-links.ts';
import { TALK } from '../../src/lib/waystation/talk.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const search = async (q: string, locale = 'en', ...more: Parameters<typeof openPage> extends [string, ...infer R] ? R : never) => {
	const { body, title } = await openPage(`/${locale}/search?q=${encodeURIComponent(q)}`, ...more);
	const list = elements(body, 'ul').find((u) => u.attributes['data-site-answers'] !== undefined);
	return { body, title, text: textOf(body), said: list ? textOf(list) : '', paths: list ? elements(list, 'a').map((a) => a.attributes.href!) : [] };
};

describe('the search of the whole site', () => {
	it.each([
		['ja', 'リセット', 'renewal'], ['ja', '親密度の上げ方', 'friendship'], ['ja', 'スタミナがへる 荒野', 'wilds'], ['en', 'weekly reset', 'renewal'], ['de', 'Geld verdienen', 'money'], ['ko', '리셋 시간', 'renewal'], ['es-ES', 'dinero', 'money'], ['zh-Hant', '好感度', 'friendship']
	] as const)('in %s answers "%s" at once, though no thing has such a name', async (locale, q, ask) => {
		const { said, paths, text } = await search(q, locale);
		expect(paths[0]).toBe(`/${locale}/guide/start?ask=${ask}`);
		expect(text).not.toContain(messagesFor(locale).messages.search.nothing);
		if (locale === 'ja' || locale === 'en') expect(said).toContain(TALK.start.asks!.find((a) => a.id === ask)!.answer[locale].slice(0, 12));
	});
	it.each([['ja', '家を広げる', 'guide/living?list=houses'], ['ja', '光る染料', 'items/studio?for=outfit'], ['ja', '染料', 'items?kind=dye'], ['en', 'glowing dyes', 'items/studio?for=outfit'], ['ja', '通貨', 'guide/economy?list=currencies'], ['en', 'Emotes', 'guide/social?list=emotes'], ['fr', 'agrandir ma maison', 'guide/living?list=houses']])('in %s leads "%s" to its list', async (locale, q, path) => {
		expect((await search(q, locale)).paths[0]).toBe(`/${locale}/${path}`);
	});
	it('finds the questions that this site answers, by their words and by those of the answer, and names the things in them', async () => {
		const asked = await search('invented question');
		expect(asked.paths[0]).toMatch(/^\/en\/community\/questions\?ask=/);
		expect(asked.said).toContain('Yes, a sample of a question');
		expect(asked.said).not.toContain('[object');
	});
	it('counts what it shows, and gives no more than a few', async () => {
		const { title, paths } = await search('weekly reset');
		expect(title).toContain(MESSAGES.en.search.count(paths.length));
		for (const q of ['a', 'e', 'friend', 'what', 'ギフト']) expect((await search(q)).paths.length, q).toBeLessThanOrEqual(MOST_ANSWERS);
	});
	it('does not take a part of a name for a question while there are things of that name', async () => {
		const named = changed((copy) => {
			for (const t of copy.texts) if (t.ref.type === 'item' && t.ref.id === '1' && t.field === 'name' && t.locale === 'en') t.text = 'Weekly Sample Reset';
		});
		const { paths, text } = await search('Weekly Sample Reset', 'en', named);
		expect(paths).toEqual([]);
		expect(text).toContain('Weekly Sample Reset');
	});
	it('takes one sign for the whole word that it is, and does not send to a resident who only mentions the name', async () => {
		expect((await search('家', 'ja')).paths).toContain('/ja/guide/living?list=houses');
		const named = changed((copy) => {
			for (const t of copy.texts) if (t.ref.type === 'item' && t.ref.id === '1' && t.field === 'name' && t.locale === 'en') t.text = 'Forge';
		});
		expect((await search('forge')).paths).toContain('/en/guide/start?ask=gathering');
		expect((await search('forge', 'en', named)).paths).not.toContain('/en/guide/start?ask=gathering');
	});
	it('names them only, below the thing that is meant', async () => {
		const named = changed((copy) => {
			for (const t of copy.texts) if (t.ref.type === 'item' && t.ref.id === '2' && t.field === 'name' && t.locale === 'en') t.text = 'Money';
		});
		const { body, paths, said } = await search('money', 'en', named);
		expect(elements(body, 'div').some((d) => d.attributes['data-answer'] === 'item')).toBe(true);
		expect(paths).toContain('/en/guide/start?ask=money');
		expect(said).not.toContain(TALK.start.asks!.find((a) => a.id === 'money')!.answer.en.slice(0, 12));
	});
	it('says of a festival what the quest of its name does not', async () => {
		const festival = changed((copy) => {
			const { id } = copy.entities.find((e) => e.type === 'progression' && e.progressionKind === 'festival')!;
			copy.texts = copy.texts.filter((t) => !(t.field === 'name' && ((t.ref.type === 'progression' && t.ref.id === id) || (t.ref.type === 'quest' && t.ref.id === '81'))));
			for (const ref of [{ type: 'progression' as const, id }, { type: 'quest' as const, id: '81' }]) copy.texts.push({ ref, part: null, field: 'name', locale: 'en', text: 'Invented Feast' });
		});
		expect((await search('invented feast', 'en', festival)).paths[0]).toMatch(/^\/en\/guide\/activities#/);
	});
	it('leaves it at the names where a kind is chosen, and works without the articles', async () => {
		expect((await search('reset&type=item')).paths.length).toBeGreaterThanOrEqual(0);
		const { body } = await openPage('/en/search?q=reset&type=item');
		expect(elements(body, 'ul').some((u) => u.attributes['data-site-answers'] !== undefined)).toBe(false);
		const broken: ArticleSource = { ...noArticles, articles: async () => { throw new ArticlesUnavailable(); } };
		expect((await search('reset', 'en', undefined, broken)).paths[0]).toBe('/en/guide/start?ask=renewal');
	});
	it('shows where to ask if it has nothing at all', async () => {
		const { body, text } = await search('zzzz');
		expect(text).toContain(MESSAGES.en.search.nothing);
		const hrefs = elements(body, 'a').map((a) => a.attributes.href);
		expect(hrefs).toEqual(expect.arrayContaining(['/en/guide/start', '/en/community/questions']));
	});
});

describe('the ways on', () => {
	const m = MESSAGES.en;
	it('lead to what they name, and not to the whole list', async () => {
		const links = TALK.start.asks!.flatMap(({ id }) => linksOf(id, 'en', 'en', m).map((l) => l.href));
		for (const href of links.filter((h) => h.startsWith('/en/items?'))) {
			const { ignored, kind } = readConditions(new URL(href, 'http://localhost').searchParams);
			expect([href, ignored, kind === undefined]).toEqual([href, false, false]);
		}
		for (const href of new Set(links)) expect((await openPage(href)).status, href).toBe(200);
	});
	it('of the search are all there, and each word of the players is asked for', () => {
		const used = new Set<string>([...LISTS.flatMap((l) => l.words ?? []), ...TALK.start.asks!.map((a) => a.id)]);
		expect(Object.keys(PLAYER_WORDS).filter((w) => !used.has(w))).toEqual([]);
		for (const [name, words] of Object.entries(PLAYER_WORDS)) for (const locale of LOCALES.filter((l) => l !== 'es-ES')) expect(words[locale]?.split(', ').every((w) => w.trim() !== ''), `${name} ${locale}`).toBe(true);
	});
});
